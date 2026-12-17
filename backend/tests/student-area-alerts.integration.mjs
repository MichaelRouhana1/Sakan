// Isolated loopback DB integration test for Part 2 student area alerts.
// Uses a strictly mocked Expo push transport — NEVER sends real push notifications.
import "dotenv/config";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { exposeCurrentRuntimeView } from "./current-runtime-view.mjs";
import { exposeSearchRuntime } from "./search-runtime.mjs";

const url = new URL(process.env.DATABASE_URL);
if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
  throw new Error("Loopback DATABASE_URL required for integration tests");
}

const dbName = "studently_area_alerts_test_" + randomUUID().replaceAll("-", "");
const admin = postgres(url.toString(), { max: 1, onnotice: () => {} });
let client;
let passed = 0;

const check = async (name, fn) => {
  await fn();
  passed += 1;
  console.log("PASS " + name);
};

function createMockExpo() {
  const sent = [];
  let seq = 0;
  return {
    sent,
    clear() {
      sent.length = 0;
    },
    isExpoPushToken(token) {
      return typeof token === "string" && /^Expo(nent)?PushToken\[[^\]]+\]$/.test(token);
    },
    async sendPushNotificationsAsync(messages) {
      return messages.map((msg) => {
        sent.push(msg);
        seq += 1;
        return { status: "ok", id: `mock-area-ticket-${seq}` };
      });
    },
    async getPushNotificationReceiptsAsync(ids) {
      return Object.fromEntries(ids.map((id) => [id, { status: "ok" }]));
    },
  };
}

try {
  await admin.unsafe(`CREATE DATABASE "${dbName}"`);
  url.pathname = "/" + dbName;
  process.env.DATABASE_URL = url.toString();

  client = postgres(url.toString(), { max: 2, onnotice: () => {} });
  await client.unsafe(
    "CREATE SCHEMA drizzle; CREATE TABLE drizzle.__drizzle_migrations(id serial primary key,hash text not null,created_at bigint)",
  );
  const journal = JSON.parse(
    await readFile(new URL("../drizzle/meta/_journal.json", import.meta.url), "utf8"),
  );
  for (const entry of journal.entries.filter((e) => e.idx < 38)) {
    const body = await readFile(
      new URL(`../drizzle/${entry.tag}.sql`, import.meta.url),
      "utf8",
    );
    for (const part of body.split("--> statement-breakpoint")) {
      if (part.trim()) await client.unsafe(part);
    }
    await client`INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES (${createHash("sha256").update(body).digest("hex")},${entry.when})`;
  }
  await exposeCurrentRuntimeView(client);
  await exposeSearchRuntime(client);
  for (const entry of journal.entries.filter((e) => e.idx >= 40)) {
    const [done] = await client`SELECT 1 FROM drizzle.__drizzle_migrations WHERE created_at=${entry.when}`;
    if (done) continue;
    const body = await readFile(
      new URL(`../drizzle/${entry.tag}.sql`, import.meta.url),
      "utf8",
    );
    for (const part of body.split("--> statement-breakpoint")) {
      if (part.trim()) await client.unsafe(part);
    }
    await client`INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES (${createHash("sha256").update(body).digest("hex")},${entry.when})`;
  }

  const { sqlClient } = await import("../dist/db/index.js");
  const { usersService } = await import("../dist/modules/users/users.service.js");
  const {
    addAreaAlertSchema,
    notificationPreferencesSchema,
  } = await import("../dist/modules/users/users.schemas.js");
  const { studentNotificationsService } = await import(
    "../dist/modules/notifications/student-notifications.service.js"
  );
  const { listListingsQuerySchema } = await import(
    "../dist/modules/listings/listings.schemas.js"
  );
  const { searchUnits } = await import(
    "../dist/modules/search/unit-search.service.js"
  );

  // Seed gazetteer rows (exposeSearchRuntime already seeds baseline areas; ON CONFLICT DO NOTHING preserves existing rows)
  await client`
    INSERT INTO search_locations(id, kind, slug, name_en, name_ar, district_en, district_ar, governorate_en, governorate_ar, selectable, active)
    VALUES
      ('gov:beirut', 'governorate', 'beirut', 'Beirut', 'بيروت', 'Beirut', 'بيروت', 'Beirut', 'بيروت', false, true),
      ('gov:mount-lebanon', 'governorate', 'mount-lebanon', 'Mount Lebanon', 'جبل لبنان', 'Mount Lebanon', 'جبل لبنان', 'Mount Lebanon', 'جبل لبنان', false, true)
    ON CONFLICT DO NOTHING
  `;
  await client`
    INSERT INTO search_locations(id, kind, slug, name_en, name_ar, district_en, district_ar, governorate_en, governorate_ar, parent_id, governorate_id, selectable, active)
    VALUES
      ('dist:beirut', 'district', 'beirut', 'Beirut', 'بيروت', 'Beirut', 'بيروت', 'Beirut', 'بيروت', 'gov:beirut', 'gov:beirut', false, true),
      ('dist:matn', 'district', 'matn', 'Matn', 'المتن', 'Matn', 'المتن', 'Mount Lebanon', 'جبل لبنان', 'gov:mount-lebanon', 'gov:mount-lebanon', false, true)
    ON CONFLICT DO NOTHING
  `;
  await client`
    INSERT INTO search_locations(id, kind, slug, name_en, name_ar, district_en, district_ar, governorate_en, governorate_ar, parent_id, governorate_id, district_id, selectable, active)
    VALUES
      ('city:beirut', 'city', 'beirut', 'Beirut', 'بيروت', 'Beirut', 'بيروت', 'Beirut', 'بيروت', 'dist:beirut', 'gov:beirut', 'dist:beirut', false, true)
    ON CONFLICT DO NOTHING
  `;
  for (const row of [
    ["area:hamra", "area", "hamra", "Hamra", "الحمرا", "Beirut", "بيروت", "Beirut", "بيروت", "city:beirut", "gov:beirut", "dist:beirut", "Hamra", 33.8965, 35.482],
    ["area:ras-beirut", "area", "ras-beirut", "Ras Beirut", "رأس بيروت", "Beirut", "بيروت", "Beirut", "بيروت", "city:beirut", "gov:beirut", "dist:beirut", "Ras Beirut", 33.899, 35.479],
    ["nbhd:rawda", "neighborhood", "rawda", "Rawda", "الروضة", "Matn", "المتن", "Mount Lebanon", "جبل لبنان", null, "gov:mount-lebanon", "dist:matn", "Rawda", 33.8803, 35.5566],
    ["loc:dekwaneh", "locality", "dekwaneh", "Dekwaneh", "الدكوانة", "Matn", "المتن", "Mount Lebanon", "جبل لبنان", null, "gov:mount-lebanon", "dist:matn", "Dekwaneh", 33.8819, 35.5453],
    ["loc:sin-el-fil", "locality", "sin-el-fil", "Sin el Fil", "سن الفيل", "Matn", "المتن", "Mount Lebanon", "جبل لبنان", null, "gov:mount-lebanon", "dist:matn", "Sin el Fil", 33.8775, 35.539],
    ["nbhd:new-rawda", "neighborhood", "new-rawda", "New Rawda", "نيو روضة", "Matn", "المتن", "Mount Lebanon", "جبل لبنان", null, "gov:mount-lebanon", "dist:matn", "New Rawda", 33.8751, 35.5608],
  ]) {
    await client`
      INSERT INTO search_locations(id, kind, slug, name_en, name_ar, district_en, district_ar, governorate_en, governorate_ar, parent_city_id, governorate_id, district_id, canonical_area, selectable, active, lat, lng)
      VALUES (${row[0]}, ${row[1]}, ${row[2]}, ${row[3]}, ${row[4]}, ${row[5]}, ${row[6]}, ${row[7]}, ${row[8]}, ${row[9]}, ${row[10]}, ${row[11]}, ${row[12]}, true, true, ${row[13]}, ${row[14]})
      ON CONFLICT DO NOTHING
    `;
  }
  const locRows = await client`
    SELECT id, canonical_area
    FROM search_locations
    WHERE canonical_area IN ('Hamra', 'Rawda', 'Dekwaneh', 'Sin el Fil', 'New Rawda')
      AND active = true AND selectable = true
  `;
  const locIdByArea = Object.fromEntries(locRows.map((r) => [r.canonical_area, r.id]));
  const hamraLocId = locIdByArea["Hamra"];
  const rawdaLocId = locIdByArea["Rawda"];
  const dekwanehLocId = locIdByArea["Dekwaneh"];
  const sinElFilLocId = locIdByArea["Sin el Fil"];
  const newRawdaLocId = locIdByArea["New Rawda"];
  assert.ok(hamraLocId && rawdaLocId && dekwanehLocId && sinElFilLocId && newRawdaLocId, "All test locations must exist");

  await client`
    INSERT INTO search_locations(id, kind, slug, name_en, name_ar, district_en, district_ar, parent_city_id, parent_area_id, selectable, active, lat, lng, geom)
    VALUES (
      'street:bliss-st', 'street', 'bliss-st', 'Bliss Street', 'شارع بليس', 'Beirut', 'بيروت', 'city:beirut', ${hamraLocId},
      false, true, 33.8980, 35.4825,
      ST_GeogFromText('MULTILINESTRING((35.480 33.898, 35.485 33.898))')
    )
    ON CONFLICT DO NOTHING
  `;
  await client`
    INSERT INTO search_aliases(location_id, alias, normalized, language, source)
    VALUES
      (${hamraLocId}, 'Hamra', 'hamra', 'en', 'canonical'),
      (${rawdaLocId}, 'Rawda', 'rawda', 'en', 'canonical'),
      (${dekwanehLocId}, 'Dekwaneh', 'dekwaneh', 'en', 'canonical'),
      (${sinElFilLocId}, 'Sin el Fil', 'sin el fil', 'en', 'canonical'),
      (${newRawdaLocId}, 'New Rawda', 'new rawda', 'en', 'canonical')
    ON CONFLICT DO NOTHING
  `;

  // Seed campus & users
  const [inst] = await client`
    INSERT INTO institutions(name, short_name, slug, active)
    VALUES ('American University of Beirut', 'AUB', 'aub', true)
    RETURNING id
  `;
  const [aubCampus] = await client`
    INSERT INTO universities(institution_id, name, slug, city, active, is_main, location)
    VALUES (${inst.id}, 'Ras Beirut Campus', 'aub', 'Beirut', true, true, ST_SetSRID(ST_MakePoint(35.4820, 33.9008), 4326)::geography)
    RETURNING id, slug
  `;
  const [host] = await client`INSERT INTO users(role, post_credits) VALUES ('poster', 50) RETURNING id`;
  const [studentA] = await client`INSERT INTO users(role, campus_id) VALUES ('renter', ${aubCampus.id}) RETURNING id`;
  const [studentB] = await client`INSERT INTO users(role) VALUES ('renter') RETURNING id`;
  const [studentOff] = await client`
    INSERT INTO users(role, area_alerts_push_enabled) VALUES ('renter', false) RETURNING id
  `;
  const [studentNoToken] = await client`INSERT INTO users(role) VALUES ('renter') RETURNING id`;

  const tokenA = "ExponentPushToken[area-student-a-11111111]";
  const tokenB = "ExponentPushToken[area-student-b-22222222]";
  const tokenOff = "ExponentPushToken[area-student-off-3333333]";
  await usersService.registerPushToken(studentA.id, { token: tokenA, platform: "ios" });
  await usersService.registerPushToken(studentB.id, { token: tokenB, platform: "android" });
  await usersService.registerPushToken(studentOff.id, { token: tokenOff, platform: "ios" });

  async function createAreaListing({
    posterId = host.id,
    area,
    city = "Beirut",
    title,
    rentUsd = 420,
    lng = 35.482,
    lat = 33.8965,
    availability = "available",
    hidden = false,
    publishedAt,
  }) {
    const [place] = await client`
      INSERT INTO places(owner_id, area, city, location, electricity, water, wifi_included)
      VALUES (${posterId}, ${area}, ${city}, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography, 'solar', 'state_well_24_7', true)
      RETURNING id
    `;
    const [listing] = await client`
      INSERT INTO listings(
        poster_id, place_id, unit_type, gender_rule, space_type, property_type,
        status, availability, hidden, monthly_rent_usd, title,
        published_at, created_at, expires_at
      )
      VALUES (
        ${posterId}, ${place.id}, 'private_room', 'any', 'private_room', 'apartment',
        'active', ${availability}, ${hidden}, ${rentUsd}, ${title},
        ${publishedAt.toISOString()}::timestamptz,
        ${publishedAt.toISOString()}::timestamptz,
        ${new Date(publishedAt.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString()}::timestamptz
      )
      RETURNING id
    `;
    await client`
      INSERT INTO listing_photos(listing_id, url, sort_order)
      VALUES (${listing.id}, '/uploads/a.jpg', 0), (${listing.id}, '/uploads/b.jpg', 1), (${listing.id}, '/uploads/c.jpg', 2)
    `;
    return listing;
  }

  const expo = createMockExpo();

  // 1. CRUD, strict Zod, towns/neighborhoods only, max 3 cap, IDOR
  await check("CRUD enforces towns/neighborhoods only, max 3 areas, strict Zod, and IDOR 404", async () => {
    assert.throws(() => addAreaAlertSchema.parse({ locationId: "area:hamra", isAdmin: true }));
    assert.throws(() => notificationPreferencesSchema.parse({ areaAlertsPushEnabled: true, role: "admin" }));

    const prefs0 = await usersService.notificationPreferences(studentA.id);
    assert.equal(prefs0.areaAlertsPushEnabled, true);
    const prefsOff = await usersService.updateNotificationPreferences(studentA.id, { areaAlertsPushEnabled: false });
    assert.equal(prefsOff.areaAlertsPushEnabled, false);
    await usersService.updateNotificationPreferences(studentA.id, { areaAlertsPushEnabled: true });

    // Reject districts, governorates, cities, streets, unknown IDs
    for (const badId of ["gov:beirut", "dist:matn", "city:beirut", "street:bliss-st", "nbhd:does-not-exist"]) {
      await assert.rejects(
        () => usersService.addAreaAlert(studentA.id, { locationId: badId }),
        (err) => err?.statusCode === 400,
        `Expected 400 for non-selectable ${badId}`,
      );
    }

    const baseTime = new Date("2026-12-17T10:00:00.000Z"); // 12:00 Beirut
    const r1 = await usersService.addAreaAlert(studentA.id, { locationId: hamraLocId }, baseTime);
    const r2 = await usersService.addAreaAlert(studentA.id, { locationId: rawdaLocId }, new Date(baseTime.getTime() + 1000));
    const r3 = await usersService.addAreaAlert(studentA.id, { locationId: dekwanehLocId }, new Date(baseTime.getTime() + 2000));
    assert.equal(r1.created, true);
    assert.equal(r2.created, true);
    assert.equal(r3.created, true);

    // Idempotent duplicate add
    const dup = await usersService.addAreaAlert(studentA.id, { locationId: rawdaLocId }, baseTime);
    assert.equal(dup.created, false);
    assert.equal(dup.alert.id, r2.alert.id);

    // 4th area blocked by max 3 cap
    await assert.rejects(
      () => usersService.addAreaAlert(studentA.id, { locationId: newRawdaLocId }, baseTime),
      (err) => err?.statusCode === 400 && /up to 3/i.test(err.message),
    );

    const listA = await usersService.listAreaAlerts(studentA.id);
    assert.equal(listA.length, 3);
    assert.deepEqual(listA.map((a) => a.canonicalArea), ["Hamra", "Rawda", "Dekwaneh"]);

    // IDOR: studentB cannot delete studentA's area alert (404)
    await assert.rejects(
      () => usersService.deleteAreaAlert(studentB.id, r3.alert.id),
      (err) => err?.statusCode === 404,
    );
    assert.equal((await usersService.listAreaAlerts(studentA.id)).length, 3);

    // Owner deletes Dekwaneh cleanly
    const del = await usersService.deleteAreaAlert(studentA.id, r3.alert.id);
    assert.equal(del.deleted, true);
    assert.equal((await usersService.listAreaAlerts(studentA.id)).length, 2);
  });

  // 2. Watermark = now on creation (historical listings never sent)
  await check("saving an area sets watermark to now so older listings never send", async () => {
    const oldTime = new Date("2026-12-17T08:00:00.000Z"); // 10:00 Beirut (before studentA saved Hamra at 12:00)
    await createAreaListing({
      area: "Hamra",
      title: "Historical Hamra Room",
      rentUsd: 400,
      publishedAt: oldTime,
    });

    expo.clear();
    const res = await studentNotificationsService.run({
      now: new Date("2026-12-17T10:30:00.000Z"), // 12:30 Beirut
      expo,
      skipReceipts: true,
    });
    assert.equal(res.areaSent, 0);
    assert.equal(expo.sent.length, 0);
  });

  // 3. 15-min debounce, live visibility suppression, self-published exclusion, preference off, no token
  await check("area alert enforces 15-min debounce, hides invalid/self listings, and respects prefs & tokens", async () => {
    const savedAt = new Date("2026-12-18T09:00:00.000Z"); // 11:00 Beirut
    await usersService.addAreaAlert(studentB.id, { locationId: dekwanehLocId }, savedAt);
    await usersService.addAreaAlert(studentOff.id, { locationId: dekwanehLocId }, savedAt);
    await usersService.addAreaAlert(studentNoToken.id, { locationId: dekwanehLocId }, savedAt);

    const pub = new Date("2026-12-18T10:00:00.000Z"); // 12:00 Beirut
    const valid = await createAreaListing({ area: "Dekwaneh", city: "Matn", title: "Dekwaneh Sunlit Room", rentUsd: 340, lng: 35.5453, lat: 33.8819, publishedAt: pub });
    await createAreaListing({ area: "Dekwaneh", city: "Matn", title: "Dekwaneh Rented Fast", rentUsd: 300, availability: "rented", publishedAt: pub });
    await createAreaListing({ area: "Dekwaneh", city: "Matn", title: "Dekwaneh Hidden", rentUsd: 290, hidden: true, publishedAt: pub });
    await createAreaListing({ posterId: studentB.id, area: "Dekwaneh", city: "Matn", title: "My Own Room", rentUsd: 310, publishedAt: pub });

    // 10 min after publish -> still inside 15-min debounce -> 0 pushes
    expo.clear();
    const early = await studentNotificationsService.run({
      now: new Date("2026-12-18T10:10:00.000Z"),
      expo,
      skipReceipts: true,
    });
    assert.equal(early.areaSent, 0);
    assert.equal(expo.sent.length, 0);

    // 16 min after publish -> only studentB receives 1 push for the single eligible listing
    expo.clear();
    const after = await studentNotificationsService.run({
      now: new Date("2026-12-18T10:16:00.000Z"),
      expo,
      skipReceipts: true,
    });
    assert.equal(after.areaSent, 1);
    assert.equal(expo.sent.length, 1);
    assert.equal(expo.sent[0].to, tokenB);
    assert.equal(expo.sent[0].channelId, "area-alerts");
    assert.equal(expo.sent[0].title, "1 new listing in Dekwaneh");
    assert.match(expo.sent[0].body, /\$340\/mo/);
    assert.equal(expo.sent[0].data.path, "/(renter)/(tabs)/(explore)/search?areas=Dekwaneh&sort=newest");
    assert.ok(valid.id);

    // Verify the deep link query matches real search results
    const searchRes = await searchUnits(listListingsQuerySchema.parse({ areas: "Dekwaneh", sort: "newest" }));
    assert.ok(searchRes.data.some((l) => l.id === valid.id), "Deep link search must include the alerted listing");

    // Re-running 5 min later sends 0 duplicates
    expo.clear();
    const repeat = await studentNotificationsService.run({
      now: new Date("2026-12-18T10:21:00.000Z"),
      expo,
      skipReceipts: true,
    });
    assert.equal(repeat.areaSent, 0);
    assert.equal(expo.sent.length, 0);
  });

  // 4. Grouping multiple listings + watermark advances to maxPublishedAt (never skips unmatured listings)
  await check("groups multiple matured listings in one area and does not skip newer unmatured listings", async () => {
    const pubBatch1 = new Date("2026-12-19T11:00:00.000Z"); // 13:00 Beirut
    const pubBatch2 = new Date("2026-12-19T11:12:00.000Z"); // 13:12 Beirut

    await createAreaListing({ area: "Rawda", city: "Matn", title: "Rawda Room 1", rentUsd: 380, lng: 35.5566, lat: 33.8803, publishedAt: pubBatch1 });
    await createAreaListing({ area: "Rawda", city: "Matn", title: "Rawda Room 2", rentUsd: 450, lng: 35.5567, lat: 33.8804, publishedAt: pubBatch1 });
    await createAreaListing({ area: "Rawda", city: "Matn", title: "Rawda Room 3", rentUsd: 350, lng: 35.5568, lat: 33.8805, publishedAt: pubBatch2 });

    // At 13:16 Beirut: batch 1 matured, batch 2 still inside 15-min debounce -> 1 grouped push of 2
    expo.clear();
    const run1 = await studentNotificationsService.run({
      now: new Date("2026-12-19T11:16:00.000Z"),
      expo,
      skipReceipts: true,
    });
    assert.equal(run1.areaSent, 1);
    assert.equal(expo.sent.length, 1);
    assert.equal(expo.sent[0].to, tokenA);
    assert.equal(expo.sent[0].title, "2 new listings in Rawda");
    assert.match(expo.sent[0].body, /\$380\/mo/);
    assert.equal(expo.sent[0].data.path, "/(renter)/(tabs)/(explore)/search?areas=Rawda&sort=newest");

    // At 13:28 Beirut: batch 2 now matured -> delivered cleanly (not skipped!)
    expo.clear();
    const run2 = await studentNotificationsService.run({
      now: new Date("2026-12-19T11:28:00.000Z"),
      expo,
      skipReceipts: true,
    });
    assert.equal(run2.areaSent, 1);
    assert.equal(expo.sent.length, 1);
    assert.equal(expo.sent[0].title, "1 new listing in Rawda");
    assert.match(expo.sent[0].body, /\$350\/mo/);
  });

  // 5. Quiet hours (22:00-08:30 Beirut): delayed without dropping, sent after 08:30
  await check("quiet hours (22:00-08:30 Beirut) defers area alerts and delivers after 08:30", async () => {
    await usersService.addAreaAlert(
      studentB.id,
      { locationId: sinElFilLocId },
      new Date("2026-12-20T18:00:00.000Z"), // 20:00 Beirut
    );
    await createAreaListing({
      area: "Sin el Fil",
      city: "Matn",
      title: "Sin el Fil Night Publish",
      rentUsd: 370,
      lng: 35.539,
      lat: 33.8775,
      publishedAt: new Date("2026-12-20T20:05:00.000Z"), // 22:05 Beirut
    });

    // 22:25 Beirut -> matured inside quiet hours -> deferred, 0 pushes
    expo.clear();
    const night = await studentNotificationsService.run({
      now: new Date("2026-12-20T20:25:00.000Z"),
      expo,
      skipReceipts: true,
    });
    assert.equal(night.areaSent, 0);
    assert.ok(night.areaDeferredQuietHours >= 1);
    assert.equal(expo.sent.length, 0);

    // 08:25 Beirut next morning -> still quiet hours -> 0 pushes
    expo.clear();
    const preOpen = await studentNotificationsService.run({
      now: new Date("2026-12-21T06:25:00.000Z"),
      expo,
      skipReceipts: true,
    });
    assert.equal(preOpen.areaSent, 0);
    assert.equal(expo.sent.length, 0);

    // 08:35 Beirut -> delivered!
    expo.clear();
    const morning = await studentNotificationsService.run({
      now: new Date("2026-12-21T06:35:00.000Z"),
      expo,
      skipReceipts: true,
    });
    assert.equal(morning.areaSent, 1);
    assert.equal(expo.sent.length, 1);
    assert.equal(expo.sent[0].to, tokenB);
    assert.equal(expo.sent[0].title, "1 new listing in Sin el Fil");
    assert.equal(
      expo.sent[0].data.path,
      "/(renter)/(tabs)/(explore)/search?areas=Sin%20el%20Fil&sort=newest",
    );
  });

  // 6. Campus + Area dedupe ledger: a listing sent by area alert is NOT double-counted by 18:00 campus digest
  await check("dedupe ledger prevents a listing from firing both an area alert and the 18:00 campus digest", async () => {
    // Set studentA's campus digest watermark to yesterday evening (18:05 Beirut Dec 21)
    // so Dec 22's digest evaluates studentA without counting listings from earlier test days
    const yesterdayDigest = new Date("2026-12-21T16:05:00.000Z");
    await client`
      UPDATE users SET campus_digest_last_sent_at = ${yesterdayDigest.toISOString()}::timestamptz
      WHERE id = ${studentA.id}::uuid
    `;

    // Listing A in Hamra (inside AUB's 2.5km radius AND in studentA's saved area Hamra)
    await createAreaListing({
      area: "Hamra",
      title: "Overlap Hamra Near AUB",
      rentUsd: 460,
      lng: 35.4825,
      lat: 33.8975,
      publishedAt: new Date("2026-12-22T13:00:00.000Z"), // 15:00 Beirut
    });

    // At 15:16 Beirut -> area alert fires for Hamra and records Listing A in student_notified_listings
    expo.clear();
    const areaRun = await studentNotificationsService.run({
      now: new Date("2026-12-22T13:16:00.000Z"),
      expo,
      skipReceipts: true,
    });
    assert.equal(areaRun.areaSent, 1);
    assert.equal(expo.sent.length, 1);
    assert.equal(expo.sent[0].title, "1 new listing in Hamra");

    // At 18:05 Beirut -> campus digest runs for studentA (AUB): Listing A already notified -> skipped!
    expo.clear();
    const digestEmpty = await studentNotificationsService.run({
      now: new Date("2026-12-22T16:05:00.000Z"),
      expo,
      skipReceipts: true,
    });
    assert.equal(digestEmpty.digestSent, 0, "Hamra listing already notified via area alert must NOT trigger duplicate campus digest");
    assert.ok(digestEmpty.digestSkippedEmpty >= 1);
    assert.equal(expo.sent.length, 0);

    // Listing B in Ras Beirut (inside AUB's 2.5km radius, NOT a saved area) -> campus digest sends count = 1 (NOT 2!)
    await createAreaListing({
      area: "Ras Beirut",
      title: "Ras Beirut Near AUB",
      rentUsd: 490,
      lng: 35.4795,
      lat: 33.8995,
      publishedAt: new Date("2026-12-22T15:00:00.000Z"), // 17:00 Beirut
    });

    expo.clear();
    const digestOne = await studentNotificationsService.run({
      now: new Date("2026-12-22T16:10:00.000Z"),
      expo,
      skipReceipts: true,
    });
    assert.equal(digestOne.digestSent, 1);
    assert.equal(expo.sent.length, 1);
    assert.equal(expo.sent[0].to, tokenA);
    assert.equal(expo.sent[0].data.count, 1, "Campus digest counts only the 1 un-notified listing");
    assert.equal(expo.sent[0].title, "1 new listing near AUB");
  });

  // 7. Shared daily cap (3 pushes/day) blocks 4th area push on the same Beirut day
  await check("shared daily cap stops after 3 pushes on the same Beirut day", async () => {
    const capBase = new Date("2026-12-23T08:00:00.000Z"); // 10:00 Beirut
    for (let i = 0; i < 3; i++) {
      const pub = new Date(capBase.getTime() + i * 30 * 60_000);
      await createAreaListing({
        area: "Dekwaneh",
        city: "Matn",
        title: `Cap Area Listing ${i + 1}`,
        rentUsd: 350,
        lng: 35.5453,
        lat: 33.8819,
        publishedAt: pub,
      });
      expo.clear();
      const r = await studentNotificationsService.run({
        now: new Date(pub.getTime() + 16 * 60_000),
        expo,
        skipReceipts: true,
      });
      assert.equal(r.areaSent, 1, `Expected area push #${i + 1} to send`);
    }

    // 4th listing same day -> capped!
    const pub4 = new Date(capBase.getTime() + 120 * 60_000);
    await createAreaListing({
      area: "Dekwaneh",
      city: "Matn",
      title: "Cap Area Listing 4",
      rentUsd: 350,
      lng: 35.5453,
      lat: 33.8819,
      publishedAt: pub4,
    });
    expo.clear();
    const capped = await studentNotificationsService.run({
      now: new Date(pub4.getTime() + 16 * 60_000),
      expo,
      skipReceipts: true,
    });
    assert.equal(capped.areaSent, 0);
    assert.ok(capped.areaSkippedCap >= 1);
    assert.equal(expo.sent.length, 0);
  });

  await sqlClient.end({ timeout: 5 });
  console.log(`\nALL ${passed} STUDENT AREA ALERTS INTEGRATION TESTS PASSED`);
} finally {
  if (client) await client.end({ timeout: 5 }).catch(() => {});
  await admin.unsafe(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`).catch(() => {});
  await admin.end({ timeout: 5 }).catch(() => {});
}
