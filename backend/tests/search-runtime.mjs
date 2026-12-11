import { seedSearchLocationImages } from '../dist/db/seeds/search-location-images.js';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { drizzle } from 'drizzle-orm/postgres-js';
import { seedSearchCatalog } from '../dist/db/seeds/seed-search-catalog.js';

/** Apply all journal migrations after 0038/0039 (idx >= 40) to a disposable test DB. */
export async function applyRemainingMigrations(client) {
  const journal = JSON.parse(await readFile(new URL('../drizzle/meta/_journal.json', import.meta.url), 'utf8'));
  for (const entry of journal.entries.filter(item => item.idx >= 40)) {
    const [done] = await client`select 1 from drizzle.__drizzle_migrations where created_at=${entry.when}`;
    if (done) continue;
    const body = await readFile(new URL(`../drizzle/${entry.tag}.sql`, import.meta.url), 'utf8');
    for (const statement of body.split('--> statement-breakpoint')) await client.unsafe(statement);
    await client`insert into drizzle.__drizzle_migrations(hash,created_at)
      values(${createHash('sha256').update(body).digest('hex')},${entry.when})`;
  }
}

/** Add all post-slice-5 migrations and canonical catalog to disposable runtime fixtures. */
export async function exposeSearchRuntime(client) {
  await applyRemainingMigrations(client);
  await drizzle(client).transaction(async tx=>{await seedSearchCatalog(tx);await seedSearchLocationImages(tx);});
}
