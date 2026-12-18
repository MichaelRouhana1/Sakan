import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { exposeCurrentRuntimeView } from "./current-runtime-view.mjs";
import { exposeSearchRuntime } from "./search-runtime.mjs";

test("a user provisioned before sync is claimed exactly once", async () => {
  const url = new URL(process.env.DATABASE_URL);
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname));
  const name = "studently_signup_test_" + randomUUID().replaceAll("-", "");
  const admin = postgres(url.toString(), { max: 1, onnotice: () => {} });
  let client;
  let runtime;
  try {
    await admin.unsafe(`CREATE DATABASE "${name}"`);
    url.pathname = "/" + name;
    process.env.DATABASE_URL = url.toString();
    process.env.ADMIN_CLERK_IDS = "user_signupfixture";
    client = postgres(url.toString(), { max: 2, onnotice: () => {} });
    await client.unsafe("CREATE SCHEMA drizzle; CREATE TABLE drizzle.__drizzle_migrations(id serial primary key,hash text not null,created_at bigint)");
    const journal = JSON.parse(await readFile(new URL("../drizzle/meta/_journal.json", import.meta.url), "utf8"));
    async function apply(entry) {
      const body = await readFile(new URL(`../drizzle/${entry.tag}.sql`, import.meta.url), "utf8");
      for (const part of body.split("--> statement-breakpoint")) if (part.trim()) await client.unsafe(part);
      await client`INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES (${createHash("sha256").update(body).digest("hex")},${entry.when})`;
    }
    for (const entry of journal.entries.filter(e => e.idx < 38)) await apply(entry);
    await exposeCurrentRuntimeView(client);
    await exposeSearchRuntime(client);
    for (const entry of journal.entries.filter(e => e.idx >= 40)) {
      const [done] = await client`SELECT 1 FROM drizzle.__drizzle_migrations WHERE created_at=${entry.when}`;
      if (!done) await apply(entry);
    }
    const { resolveProvisionedUser } = await import("../dist/middleware/auth.js");
    const { usersController } = await import("../dist/modules/users/users.controller.js");
    runtime = (await import("../dist/db/index.js")).sqlClient;
    const profile = async () => ({ email: null, firstName: null, lastName: null });
    const first = await resolveProvisionedUser("user_signupfixture", profile);
    assert.equal(first.created, true);
    const later = await resolveProvisionedUser("user_signupfixture", profile);
    assert.equal(later.created, false);
    async function sync() {
      let result;
      await usersController.sync({ user: later }, { json: value => { result = value; } }, error => { throw error; });
      return result;
    }
    const results = await Promise.all([sync(), sync()]);
    assert.deepEqual(results.map(r => r.created).sort(), [false, true]);
    assert.equal((await sync()).created, false);
    assert.equal("analyticsSignupPending" in results[0].data, false);
  } finally {
    if (runtime) await runtime.end();
    if (client) await client.end();
    await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await admin.end();
  }
});
