import "dotenv/config";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import { isOpenDevAdminRequest } from "../src/middleware/auth.js";
import { isMaintenanceExemptPath } from "../src/middleware/maintenance-guard.js";
import { detectImageFormatFromFile } from "../src/modules/listings/photos.storage.js";
import { institutionCreateSchema } from "../src/modules/admin/admin.schemas.js";
import {
  notificationPreferencesSchema,
  setGenderSchema,
  syncIdentityBodySchema,
  updateRoleSchema,
} from "../src/modules/users/users.schemas.js";

test("detectImageFormatFromFile accepts valid JPEG, PNG, WebP, and iPhone HEIC magic bytes", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "studently-sec-"));
  try {
    const jpgPath = path.join(dir, "sample.jpg");
    await fs.writeFile(
      jpgPath,
      Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]),
    );
    assert.equal(await detectImageFormatFromFile(jpgPath), "jpeg");

    const pngPath = path.join(dir, "sample.png");
    await fs.writeFile(
      pngPath,
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]),
    );
    assert.equal(await detectImageFormatFromFile(pngPath), "png");

    const webpPath = path.join(dir, "sample.webp");
    await fs.writeFile(
      webpPath,
      Buffer.from([0x52, 0x49, 0x46, 0x46, 0x1a, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50]),
    );
    assert.equal(await detectImageFormatFromFile(webpPath), "webp");

    // iPhone HEIC: 24-byte ISO BMFF ftyp box (major=heic, compat=mif1, heic)
    const heicPath = path.join(dir, "iphone.heic");
    const heicHeader = Buffer.alloc(24);
    heicHeader.writeUInt32BE(24, 0);
    heicHeader.write("ftypheic", 4, "ascii");
    heicHeader.writeUInt32BE(0, 12);
    heicHeader.write("mif1heic", 16, "ascii");
    await fs.writeFile(heicPath, heicHeader);
    assert.equal(await detectImageFormatFromFile(heicPath), "heic");
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("detectImageFormatFromFile rejects non-image content disguised as .jpg", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "studently-sec-bad-"));
  try {
    const cases: Array<[string, Buffer]> = [
      ["binary-header.jpg", Buffer.concat([Buffer.from([0x4d, 0x5a, 0x90, 0x00]), Buffer.alloc(32)])],
      ["html-doc.jpg", Buffer.from("<!doctype html><html><body>hello</body></html>")],
      ["svg-doc.jpg", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')],
      ["pdf-doc.jpg", Buffer.from("%PDF-1.4\n1 0 obj\nendobj\n")],
      ["tiny.jpg", Buffer.from("short")],
    ];
    for (const [name, content] of cases) {
      const p = path.join(dir, name);
      await fs.writeFile(p, content);
      assert.equal(await detectImageFormatFromFile(p), null, `${name} should be rejected`);
    }
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("user profile schemas strictly reject unexpected privileged fields", () => {
  assert.equal(updateRoleSchema.safeParse({ role: "admin" }).success, false);
  assert.equal(
    updateRoleSchema.safeParse({ role: "renter", isAdmin: true, postCredits: 999 }).success,
    false,
  );
  assert.equal(
    setGenderSchema.safeParse({ gender: "male", role: "admin" }).success,
    false,
  );
  assert.equal(
    notificationPreferencesSchema.safeParse({ expiryEmailEnabled: true, isAdmin: true }).success,
    false,
  );
  assert.equal(syncIdentityBodySchema.safeParse({ isAdmin: true }).success, false);
  assert.equal(syncIdentityBodySchema.safeParse({}).success, true);
  assert.equal(syncIdentityBodySchema.safeParse(undefined).success, true);
});

test("admin institution URL schema enforces http/https schemes only", () => {
  const base = { name: "Test University", shortName: "TU", slug: "test-uni" };
  assert.equal(
    institutionCreateSchema.safeParse({ ...base, website: "https://example.edu" }).success,
    true,
  );
  assert.equal(
    institutionCreateSchema.safeParse({ ...base, website: "javascript:void(0)" }).success,
    false,
  );
  assert.equal(
    institutionCreateSchema.safeParse({ ...base, logoUrl: "data:text/html,test" }).success,
    false,
  );
});

test("maintenanceGuard path exemption blocks traversal bypasses", () => {
  assert.equal(isMaintenanceExemptPath("/auth/dev-set-password"), true);
  assert.equal(isMaintenanceExemptPath("/webhooks/clerk"), true);
  assert.equal(isMaintenanceExemptPath("/credits/whish/callback/success"), true);
  assert.equal(isMaintenanceExemptPath("/auth/../schedules"), false);
  assert.equal(isMaintenanceExemptPath("/auth/%2e%2e/listings"), false);
  assert.equal(isMaintenanceExemptPath("/webhooks/..//users/me/role"), false);
  assert.equal(isMaintenanceExemptPath("/schedules"), false);
});

test("loadEnv refuses to start when NODE_ENV=production and ADMIN_OPEN_IN_DEV=true", () => {
  assert.throws(
    () =>
      loadEnv({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/studently_dev",
        CLERK_SECRET_KEY: "sk_live_example_valid_key_1234567890",
        ADMIN_OPEN_IN_DEV: "true",
      }),
    /ADMIN_OPEN_IN_DEV=true is forbidden in production/,
  );
});

test("isOpenDevAdminRequest enforces NODE_ENV=development, ADMIN_OPEN_IN_DEV=true, and loopback IP", () => {
  const loopbackReq = { ip: "127.0.0.1", socket: { remoteAddress: "::ffff:127.0.0.1" } } as never;
  const ipv6LoopbackReq = { ip: "::1", socket: { remoteAddress: "::1" } } as never;
  const forwardedExternalReq = { ip: "203.0.113.50", socket: { remoteAddress: "127.0.0.1" } } as never;
  const spoofedFromExternalPeerReq = { ip: "127.0.0.1", socket: { remoteAddress: "198.51.100.12" } } as never;

  assert.equal(
    isOpenDevAdminRequest(loopbackReq, { NODE_ENV: "development", ADMIN_OPEN_IN_DEV: "true" }),
    true,
  );
  assert.equal(
    isOpenDevAdminRequest(ipv6LoopbackReq, { NODE_ENV: "development", ADMIN_OPEN_IN_DEV: "true" }),
    true,
  );
  assert.equal(
    isOpenDevAdminRequest(loopbackReq, { NODE_ENV: "development", ADMIN_OPEN_IN_DEV: "false" }),
    false,
  );
  assert.equal(
    isOpenDevAdminRequest(loopbackReq, { NODE_ENV: "development" }),
    false,
  );
  assert.equal(
    isOpenDevAdminRequest(loopbackReq, { NODE_ENV: "production", ADMIN_OPEN_IN_DEV: "true" }),
    false,
  );
  assert.equal(
    isOpenDevAdminRequest(forwardedExternalReq, { NODE_ENV: "development", ADMIN_OPEN_IN_DEV: "true" }),
    false,
  );
  assert.equal(
    isOpenDevAdminRequest(spoofedFromExternalPeerReq, { NODE_ENV: "development", ADMIN_OPEN_IN_DEV: "true" }),
    false,
  );
});

test("HTTP admin routes enforce loopback IP with TRUST_PROXY and ignore ADMIN_OPEN_IN_DEV in production", async () => {
  const prevEnv = {
    NODE_ENV: process.env.NODE_ENV,
    ADMIN_OPEN_IN_DEV: process.env.ADMIN_OPEN_IN_DEV,
    TRUST_PROXY: process.env.TRUST_PROXY,
  };

  process.env.NODE_ENV = "development";
  process.env.ADMIN_OPEN_IN_DEV = "true";
  process.env.TRUST_PROXY = "1";

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Dev-open from localhost -> access open=true
    const localAccess = await fetch(`${base}/api/admin/access`);
    assert.equal(localAccess.status, 200);
    assert.deepEqual(await localAccess.json(), { open: true });

    // 2. Non-loopback IP via X-Forwarded-For (with TRUST_PROXY=1) -> access open=false and admin route 401
    const extAccess = await fetch(`${base}/api/admin/access`, {
      headers: { "X-Forwarded-For": "203.0.113.50" },
    });
    assert.equal(extAccess.status, 200);
    assert.deepEqual(await extAccess.json(), { open: false });

    const extOverview = await fetch(`${base}/api/admin/overview`, {
      headers: { "X-Forwarded-For": "203.0.113.50" },
    });
    assert.equal(extOverview.status, 401);

    // 3. Production mode ignores ADMIN_OPEN_IN_DEV=true even from 127.0.0.1
    process.env.NODE_ENV = "production";
    const prodAccess = await fetch(`${base}/api/admin/access`);
    assert.equal(prodAccess.status, 200);
    assert.deepEqual(await prodAccess.json(), { open: false });

    const prodOverview = await fetch(`${base}/api/admin/overview`);
    assert.equal(prodOverview.status, 401);
  } finally {
    server.close();
    if (prevEnv.NODE_ENV === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv.NODE_ENV;
    if (prevEnv.ADMIN_OPEN_IN_DEV === undefined) delete process.env.ADMIN_OPEN_IN_DEV;
    else process.env.ADMIN_OPEN_IN_DEV = prevEnv.ADMIN_OPEN_IN_DEV;
    if (prevEnv.TRUST_PROXY === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = prevEnv.TRUST_PROXY;
  }
});
