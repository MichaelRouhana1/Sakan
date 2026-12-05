import "dotenv/config";
import postgres from "postgres";

const USAGE = "Usage: npm --prefix backend run dev:feature -- <listingId> [--off]";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to run dev:feature when NODE_ENV=production.");
  process.exit(1);
}

const rawArgs = process.argv.slice(2);
let off = false;
const positional = [];

for (const arg of rawArgs) {
  if (arg === "--off") {
    off = true;
  } else if (arg === "--help" || arg === "-h") {
    console.log(USAGE);
    process.exit(0);
  } else if (arg.startsWith("-")) {
    console.error(`Unknown option: ${arg}\n${USAGE}`);
    process.exit(1);
  } else {
    positional.push(arg);
  }
}

const listingId = positional[0];
if (!listingId || positional.length > 1) {
  console.error(USAGE);
  process.exit(1);
}
if (!UUID_RE.test(listingId)) {
  console.error(`Invalid listing UUID: ${listingId}\n${USAGE}`);
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

let parsedUrl;
try {
  parsedUrl = new URL(databaseUrl);
} catch {
  console.error("DATABASE_URL is not a valid URL.");
  process.exit(1);
}

const dbName = parsedUrl.pathname.replace(/^\//, "");
const isLocalHost = LOCAL_HOSTS.has(parsedUrl.hostname.toLowerCase());
const isDevDbName = /(?:_dev|_local|_test)$/i.test(dbName);
if (!isLocalHost && !isDevDbName) {
  console.error(
    `Refusing to run dev:feature against non-local database "${dbName}" on host "${parsedUrl.hostname}".`,
  );
  process.exit(1);
}

const nextFeatured = !off;
const sql = postgres(databaseUrl, { max: 1 });

try {
  const [updated] = await sql`
    UPDATE listings
    SET is_featured = ${nextFeatured}, updated_at = now()
    WHERE id = ${listingId}::uuid
    RETURNING id, title, monthly_rent_usd AS "monthlyRentUsd", status, is_featured AS "isFeatured"
  `;

  if (!updated) {
    console.error(`Listing not found: ${listingId}`);
    process.exitCode = 1;
  } else {
    console.log(
      `${nextFeatured ? "Featured" : "Unfeatured"} listing ${updated.id} ($${updated.monthlyRentUsd}, status=${updated.status}, isFeatured=${updated.isFeatured}): ${updated.title}`,
    );
  }
} finally {
  await sql.end();
}
