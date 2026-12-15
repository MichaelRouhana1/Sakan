/**
 * One-time rewrite of our upload URLs to host-less `/uploads/...` paths.
 *
 * Converts `http(s)://<any-host>/uploads/...` in listing_photos.url and
 * place_photos.url. Relative paths and external URLs (including
 * `/wp-content/uploads/`) are left unchanged. Safe to run more than once.
 *
 *   npx tsx scripts/relativize-upload-urls.ts
 *   npx tsx scripts/relativize-upload-urls.ts --apply
 */
import "dotenv/config";
import postgres from "postgres";
import { storedUploadPath } from "../src/lib/stored-upload-path.js";

const apply = process.argv.includes("--apply");
const EXAMPLE_LIMIT = 5;

const tables = ["listing_photos", "place_photos"] as const;

type Change = { id: string; from: string; to: string };

function classify(url: string): { kind: "convert" | "relative" | "unchanged"; to?: string } {
  const next = storedUploadPath(url);
  if (next !== url && next.startsWith("/uploads/")) return { kind: "convert", to: next };
  if (url.startsWith("/uploads/") && next === url) return { kind: "relative" };
  return { kind: "unchanged" };
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required");
  const sql = postgres(databaseUrl, { max: 1 });
  try {
    console.log(apply ? "mode: apply" : "mode: dry-run");
    for (const table of tables) {
      const rows = await sql.unsafe<{ id: string; url: string }[]>(
        `SELECT id::text AS id, url FROM ${table}`,
      );
      const changes: Change[] = [];
      let relative = 0;
      let unchanged = 0;
      const unchangedExamples: string[] = [];
      for (const row of rows) {
        const result = classify(row.url);
        if (result.kind === "convert" && result.to) {
          changes.push({ id: row.id, from: row.url, to: result.to });
        } else if (result.kind === "relative") {
          relative += 1;
        } else {
          unchanged += 1;
          if (unchangedExamples.length < EXAMPLE_LIMIT && /^https?:\/\//.test(row.url)) {
            unchangedExamples.push(row.url);
          }
        }
      }
      console.log(
        `${table}: scanned ${rows.length}, would convert ${changes.length}, already relative ${relative}, unchanged ${unchanged}`,
      );
      for (const example of changes.slice(0, EXAMPLE_LIMIT)) {
        console.log(`  ${example.from} -> ${example.to}`);
      }
      if (changes.length > EXAMPLE_LIMIT) {
        console.log(`  ... ${changes.length - EXAMPLE_LIMIT} more`);
      }
      for (const example of unchangedExamples) {
        console.log(`  unchanged: ${example}`);
      }
      if (apply && changes.length > 0) {
        await sql.begin(async (tx) => {
          for (const change of changes) {
            await tx.unsafe(
              `UPDATE ${table} SET url = $1 WHERE id = $2::uuid AND url = $3`,
              [change.to, change.id, change.from],
            );
          }
        });
        console.log(`${table}: updated ${changes.length}`);
      }
    }
    if (!apply) console.log("No rows written. Re-run with --apply to update.");
  } finally {
    await sql.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
