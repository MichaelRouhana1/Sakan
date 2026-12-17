// Isolated loopback DB integration test for Phase B student notifications.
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

const dbName = "studently_notif_test_" + randomUUID().replaceAll("-", "");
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
        return { status: "ok", id: `mock-ticket-${seq}` };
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
  // Apply migrations 0040+ including 0052_student_notifications.sql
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
  const { notificationPreferencesSchema } = await import(
    "../dist/modules/users/users.schemas.js"
  );
  const { listingsService } = await import(
    "../dist/modules/listings/listings.service.js"
  );
  const { listListingsQuerySchema } = await import(
    "../dist/modules/listings/listings.schemas.js"
  );
  const { searchUnits } = await import(
    "../dist/modules/search/unit-search.service.js"
  );
  const { updateUnitInventory } = await import(
    "../dist/modules/listings/inventory.service.js"
  );
  const { campusHousingRadiusMeters } = await import(
    "../dist/modules/campus/campus.repository.js"
  );
  const {
    isSignificantPriceDrop,
    STUDENT_EVENT_DEBOUNCE_MS,
  } = await import("../dist/modules/notifications/student-notification-rules.js");
  const { enqueueSavedPriceDropEvent } = await import(
    "../dist/modules/notifications/student-notification-events.repository.js"
  );
  const { studentNotificationsService } = await import(
    "../dist/modules/notifications/student-notifications.service.js"
  );

  // Seed core test fixtures
  const [inst] = await client`
    INSERT INTO institutions(name, short_name, slug, active)
    VALUES ('American University of Beirut', 'AUB', 'aub', true)
    RETURNING id
  `;
  const [campus] = await client`
    INSERT INTO universities(institution_id, name, slug, city, active, is_main, location)
    VALUES (${inst.id}, 'Beirut Campus', 'aub', 'Beirut', true, true, ST_SetSRID(ST_MakePoint(35.4820, 33.9008), 4326)::geography)
    RETURNING id, slug
  `;
  const [host] = await client`
    INSERT INTO users(role, post_credits) VALUES ('poster', 20) RETURNING id
  `;
  const [studentOn] = await client`
    INSERT INTO users(role, campus_id) VALUES ('renter', ${campus.id}) RETURNING id
  `;
  const [studentOff] = await client`
    INSERT INTO users(role, campus_id, saved_price_drop_push_enabled, saved_availability_push_enabled, campus_digest_push_enabled)
    VALUES ('renter', ${campus.id}, false, false, false)
    RETURNING id
  `;
  const [studentNoToken] = await client`
    INSERT INTO users(role, campus_id) VALUES ('renter', ${campus.id}) RETURNING id
  `;

  const tokenOn1 = "ExponentPushToken[student-on-device-11111111]";
  const tokenOn2 = "ExponentPushToken[student-on-device-22222222]";
  const tokenOff = "ExponentPushToken[student-off-device-33333333]";

  await usersService.registerPushToken(studentOn.id, { token: tokenOn1, platform: "ios" });
  await usersService.registerPushToken(studentOff.id, { token: tokenOff, platform: "android" });

  async function createTestListing({
    title,
    rentUsd = 500,
    lng = 35.485,
    lat = 33.898,
    unitType = "private_room",
    spaceType = "private_room",
    bedsTotal = null,
    bedsAvailable = null,
    availability = "available",
    hidden = false,
    publishedAt = new Date(),
  }) {
    const [place] = await client`
      INSERT INTO places(owner_id, area, city, location, electricity, water, wifi_included)
      VALUES (${host.id}, 'Hamra', 'Beirut', ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography, 'solar', 'state_well_24_7', true)
      RETURNING id
    `;
    const [listing] = await client`
      INSERT INTO listings(
        poster_id, place_id, unit_type, gender_rule, space_type, property_type,
        status, availability, hidden, monthly_rent_usd, title,
        beds_total, beds_available, published_at, expires_at
      )
      VALUES (
        ${host.id}, ${place.id}, ${unitType}, 'any', ${spaceType}, 'apartment',
        'active', ${availability}, ${hidden}, ${rentUsd}, ${title},
        ${bedsTotal}, ${bedsAvailable}, ${publishedAt.toISOString()}::timestamptz,
        now() + interval '30 days'
      )
      RETURNING id, inventory_version
    `;
    await client`
      INSERT INTO listing_photos(listing_id, url, sort_order)
      VALUES (${listing.id}, '/uploads/a.jpg', 0), (${listing.id}, '/uploads/b.jpg', 1), (${listing.id}, '/uploads/c.jpg', 2)
    `;
    return listing;
  }

  const expo = createMockExpo();

  // 1. Preferences PATCH saves the 3 new fields and rejects unknown keys
  await check("preferences PATCH saves all 3 new student push fields and enforces strict Zod schema", async () => {
    assert.throws(() => notificationPreferencesSchema.parse({ isAdmin: true }));
    const initial = await usersService.notificationPreferences(studentOn.id);
    assert.equal(initial.savedPriceDropPushEnabled, true);
    assert.equal(initial.savedAvailabilityPushEnabled, true);
    assert.equal(initial.campusDigestPushEnabled, true);

    const updated = await usersService.updateNotificationPreferences(studentOn.id, {
      savedPriceDropPushEnabled: false,
      savedAvailabilityPushEnabled: true,
      campusDigestPushEnabled: false,
    });
    assert.equal(updated.savedPriceDropPushEnabled, false);
    assert.equal(updated.savedAvailabilityPushEnabled, true);
    assert.equal(updated.campusDigestPushEnabled, false);

    const roundTrip = await usersService.notificationPreferences(studentOn.id);
    assert.equal(roundTrip.savedPriceDropPushEnabled, false);
    assert.equal(roundTrip.campusDigestPushEnabled, false);

    // Restore to true for subsequent tests
    await usersService.updateNotificationPreferences(studentOn.id, {
      savedPriceDropPushEnabled: true,
      campusDigestPushEnabled: true,
    });
  });

  // 2. Price drop threshold ($10 or 5%) + preference off + no active token
  await check("price drop threshold enforces >= $10 or >= 5%, respects preference off and no active token", async () => {
    assert.equal(isSignificantPriceDrop(500, 495), false); // $5 and 1%
    assert.equal(isSignificantPriceDrop(500, 490), true);  // $10
    assert.equal(isSignificantPriceDrop(100, 95), true);   // 5%
    assert.equal(isSignificantPriceDrop(400, 400), false);
    assert.equal(isSignificantPriceDrop(400, 450), false);

    const listing = await createTestListing({ title: "Bliss Studio", rentUsd: 500 });
    await client`
      INSERT INTO saved_listings(user_id, listing_id)
      VALUES (${studentOn.id}, ${listing.id}), (${studentOff.id}, ${listing.id}), (${studentNoToken.id}, ${listing.id})
    `;

    // Small drop ($5 / 1%) -> no event queued
    const tiny = await enqueueSavedPriceDropEvent({
      listingId: listing.id,
      oldRentUsd: 500,
      newRentUsd: 495,
      posterId: host.id,
    });
    assert.equal(tiny, null);

    // Real drop ($500 -> $450) at 14:00 Beirut (12:00 UTC in Dec = 14:00 EET)
    const t0 = new Date("2026-12-17T12:00:00.000Z");
    await client`UPDATE listings SET monthly_rent_usd = 450 WHERE id = ${listing.id}`;
    await enqueueSavedPriceDropEvent({
      listingId: listing.id,
      oldRentUsd: 500,
      newRentUsd: 450,
      listingTitle: "Bliss Studio",
      posterId: host.id,
      now: t0,
    });

    // Before 15-min debounce -> 0 pushes
    expo.clear();
    const early = await studentNotificationsService.run({
      now: new Date(t0.getTime() + 10 * 60_000),
      expo,
      skipReceipts: true,
    });
    assert.equal(early.savedSent, 0);
    assert.equal(expo.sent.length, 0);

    // After 15-min debounce -> only studentOn receives push (studentOff has pref=false, studentNoToken has no token)
    const after = await studentNotificationsService.run({
      now: new Date(t0.getTime() + STUDENT_EVENT_DEBOUNCE_MS + 60_000),
      expo,
      skipReceipts: true,
    });
    assert.equal(after.savedSent, 1);
    assert.equal(expo.sent.length, 1);
    assert.equal(expo.sent[0].to, tokenOn1);
    assert.equal(expo.sent[0].channelId, "saved-listings");
    assert.equal(expo.sent[0].data.path, `/(renter)/listing/${listing.id}`);
    assert.match(expo.sent[0].body, /\$500 to \$450/);
  });

  // 3. Debounce ignores quick typo edits & quick availability flaps
  await check("15-minute debounce suppresses quick rent typo edits and accidental rented/available flips", async () => {
    const listing = await createTestListing({ title: "Typo Test Room", rentUsd: 600 });
    await client`INSERT INTO saved_listings(user_id, listing_id) VALUES (${studentOn.id}, ${listing.id})`;

    const t0 = new Date("2026-12-18T12:00:00.000Z"); // Next day (14:00 Beirut)
    // Landlord accidentally types $500 instead of $600, then corrects back to $596 within 5 min
    await client`UPDATE listings SET monthly_rent_usd = 500 WHERE id = ${listing.id}`;
    await enqueueSavedPriceDropEvent({
      listingId: listing.id,
      oldRentUsd: 600,
      newRentUsd: 500,
      listingTitle: "Typo Test Room",
      posterId: host.id,
      now: t0,
    });
    await client`UPDATE listings SET monthly_rent_usd = 596 WHERE id = ${listing.id}`;

    // Landlord also accidentally marks rented then immediately flips back to available
    await listingsService.setAvailability(host.id, listing.id, "rented");
    await listingsService.setAvailability(host.id, listing.id, "available");
    // Move event timestamps to t0 so the whole burst matures by t0 + 20m
    await client`
      UPDATE student_notification_events
      SET eligible_after = ${new Date(t0.getTime() + STUDENT_EVENT_DEBOUNCE_MS).toISOString()}::timestamptz
      WHERE listing_id_snapshot = ${listing.id} AND processed_at IS NULL
    `;

    expo.clear();
    const res = await studentNotificationsService.run({
      now: new Date(t0.getTime() + 20 * 60_000),
      expo,
      skipReceipts: true,
    });
    assert.equal(res.savedSent, 0);
    assert.equal(expo.sent.length, 0);
    assert.ok(res.eventsSuppressed >= 2);
  });

  // 4. Reopen alert & shared-bed inventory hitting 0 and reopening
  await check("availability rented -> reopened and shared-bed 0 -> 1 fire exact alerts and paths", async () => {
    const shared = await createTestListing({
      title: "Cedar Dorm Room",
      rentUsd: 250,
      unitType: "shared_bed",
      spaceType: "shared_room",
      bedsTotal: 2,
      bedsAvailable: 1,
    });
    await client`INSERT INTO saved_listings(user_id, listing_id) VALUES (${studentOn.id}, ${shared.id})`;

    const t0 = new Date("2026-12-19T12:00:00.000Z"); // 14:00 Beirut
    // Rent last bed -> bedsAvailable hits 0
    const inv1 = await updateUnitInventory(
      shared.id,
      { expectedVersion: Number(shared.inventory_version), bedAction: "rent_one" },
      host.id,
    );
    assert.equal(inv1.bedsAvailable, 0);
    await client`
      UPDATE student_notification_events
      SET eligible_after = ${t0.toISOString()}::timestamptz
      WHERE listing_id_snapshot = ${shared.id} AND processed_at IS NULL
    `;

    expo.clear();
    const r1 = await studentNotificationsService.run({
      now: new Date(t0.getTime() + 60_000),
      expo,
      skipReceipts: true,
    });
    assert.equal(r1.savedSent, 1);
    assert.equal(expo.sent.length, 1);
    assert.equal(expo.sent[0].data.path, "/(renter)/(tabs)/saved");
    assert.match(expo.sent[0].body, /no beds left/i);

    // Free one bed -> bedsAvailable 0 -> 1 (reopen alert!)
    await updateUnitInventory(
      shared.id,
      { expectedVersion: Number(inv1.inventoryVersion), bedAction: "free_one" },
      host.id,
    );
    const t1 = new Date("2026-12-19T13:00:00.000Z"); // 15:00 Beirut
    await client`
      UPDATE student_notification_events
      SET eligible_after = ${t1.toISOString()}::timestamptz
      WHERE listing_id_snapshot = ${shared.id} AND processed_at IS NULL
    `;

    expo.clear();
    const r2 = await studentNotificationsService.run({
      now: new Date(t1.getTime() + 60_000),
      expo,
      skipReceipts: true,
    });
    assert.equal(r2.savedSent, 1);
    assert.equal(expo.sent.length, 1);
    assert.equal(expo.sent[0].data.path, `/(renter)/listing/${shared.id}`);
    assert.match(expo.sent[0].body, /bed opened up/i);
  });

  // 5. Dedupe prevents duplicate sends for same (user, listing, kind, day)
  await check("dedupe skips repeat alerts for the same listing and kind on the same Beirut day", async () => {
    const listing = await createTestListing({ title: "Dedupe Room", rentUsd: 400 });
    await client`INSERT INTO saved_listings(user_id, listing_id) VALUES (${studentOn.id}, ${listing.id})`;

    const day = new Date("2026-12-20T12:00:00.000Z");
    await client`UPDATE listings SET monthly_rent_usd = 350 WHERE id = ${listing.id}`;
    await enqueueSavedPriceDropEvent({
      listingId: listing.id,
      oldRentUsd: 400,
      newRentUsd: 350,
      listingTitle: "Dedupe Room",
      posterId: host.id,
      now: day,
    });

    expo.clear();
    const first = await studentNotificationsService.run({
      now: new Date(day.getTime() + STUDENT_EVENT_DEBOUNCE_MS + 60_000),
      expo,
      skipReceipts: true,
    });
    assert.equal(first.savedSent, 1);

    // Enqueue another drop on same listing, same day -> deduped
    await client`UPDATE listings SET monthly_rent_usd = 320 WHERE id = ${listing.id}`;
    await enqueueSavedPriceDropEvent({
      listingId: listing.id,
      oldRentUsd: 350,
      newRentUsd: 320,
      listingTitle: "Dedupe Room",
      posterId: host.id,
      now: new Date(day.getTime() + 30 * 60_000),
    });

    expo.clear();
    const second = await studentNotificationsService.run({
      now: new Date(day.getTime() + 50 * 60_000),
      expo,
      skipReceipts: true,
    });
    assert.equal(second.savedSent, 0);
    assert.equal(second.savedSkippedDedupe, 1);
    assert.equal(expo.sent.length, 0);
  });

  // 6. Daily cap (3 pushes per Beirut calendar day)
  await check("daily cap stops after 3 student pushes on the same Beirut day", async () => {
    const capDay = new Date("2026-12-21T10:00:00.000Z"); // 12:00 Beirut
    const created = [];
    for (let i = 0; i < 4; i++) {
      const l = await createTestListing({ title: `Cap Room ${i + 1}`, rentUsd: 500 });
      await client`INSERT INTO saved_listings(user_id, listing_id) VALUES (${studentOn.id}, ${l.id})`;
      created.push(l);
    }

    // Send 3 separate alerts spaced 25 min apart (each succeeds -> reaches daily cap of 3)
    for (let i = 0; i < 3; i++) {
      const t = new Date(capDay.getTime() + i * 25 * 60_000);
      await client`UPDATE listings SET monthly_rent_usd = 450 WHERE id = ${created[i].id}`;
      await enqueueSavedPriceDropEvent({
        listingId: created[i].id,
        oldRentUsd: 500,
        newRentUsd: 450,
        listingTitle: `Cap Room ${i + 1}`,
        posterId: host.id,
        now: t,
      });
      expo.clear();
      const res = await studentNotificationsService.run({
        now: new Date(t.getTime() + STUDENT_EVENT_DEBOUNCE_MS + 60_000),
        expo,
        skipReceipts: true,
      });
      assert.equal(res.savedSent, 1, `Expected push #${i + 1} to send`);
    }

    // 4th alert same day -> capped!
    const t4 = new Date(capDay.getTime() + 90 * 60_000);
    await client`UPDATE listings SET monthly_rent_usd = 450 WHERE id = ${created[3].id}`;
    await enqueueSavedPriceDropEvent({
      listingId: created[3].id,
      oldRentUsd: 500,
      newRentUsd: 450,
      listingTitle: "Cap Room 4",
      posterId: host.id,
      now: t4,
    });
    expo.clear();
    const capped = await studentNotificationsService.run({
      now: new Date(t4.getTime() + STUDENT_EVENT_DEBOUNCE_MS + 60_000),
      expo,
      skipReceipts: true,
    });
    assert.equal(capped.savedSent, 0);
    assert.equal(capped.savedSkippedCap, 1);
    assert.equal(expo.sent.length, 0);
  });

  // 7. Sign-out deactivates ONLY this device's token
  await check("sign-out deactivates only the signing-out device token and leaves other devices active", async () => {
    await usersService.registerPushToken(studentOn.id, { token: tokenOn2, platform: "android" });
    // Sign out device 1 only
    await usersService.removePushToken(studentOn.id, { token: tokenOn1 });

    const listing = await createTestListing({ title: "Logout Device Check", rentUsd: 500 });
    await client`INSERT INTO saved_listings(user_id, listing_id) VALUES (${studentOn.id}, ${listing.id})`;

    const t0 = new Date("2026-12-22T12:00:00.000Z");
    await client`UPDATE listings SET monthly_rent_usd = 420 WHERE id = ${listing.id}`;
    await enqueueSavedPriceDropEvent({
      listingId: listing.id,
      oldRentUsd: 500,
      newRentUsd: 420,
      listingTitle: "Logout Device Check",
      posterId: host.id,
      now: t0,
    });

    expo.clear();
    const res = await studentNotificationsService.run({
      now: new Date(t0.getTime() + STUDENT_EVENT_DEBOUNCE_MS + 60_000),
      expo,
      skipReceipts: true,
    });
    assert.equal(res.savedSent, 1);
    assert.equal(expo.sent.length, 1);
    assert.equal(expo.sent[0].to, tokenOn2, "Only the still-signed-in device receives push");

    // Sign out device 2 as well -> 0 active tokens -> 0 pushes
    await usersService.removePushToken(studentOn.id, { token: tokenOn2 });
    const listing2 = await createTestListing({ title: "All Signed Out Room", rentUsd: 500 });
    await client`INSERT INTO saved_listings(user_id, listing_id) VALUES (${studentOn.id}, ${listing2.id})`;
    const t1 = new Date("2026-12-22T13:00:00.000Z");
    await client`UPDATE listings SET monthly_rent_usd = 420 WHERE id = ${listing2.id}`;
    await enqueueSavedPriceDropEvent({
      listingId: listing2.id,
      oldRentUsd: 500,
      newRentUsd: 420,
      listingTitle: "All Signed Out Room",
      posterId: host.id,
      now: t1,
    });
    expo.clear();
    const res2 = await studentNotificationsService.run({
      now: new Date(t1.getTime() + STUDENT_EVENT_DEBOUNCE_MS + 60_000),
      expo,
      skipReceipts: true,
    });
    assert.equal(res2.savedSent, 0);
    assert.equal(expo.sent.length, 0);

    // Re-register tokenOn1 for campus digest tests
    await usersService.registerPushToken(studentOn.id, { token: tokenOn1, platform: "ios" });
  });

  // 8. Campus digest matches campus search count (campusHousingRadiusMeters = 2500),
  // skips when nothing new, and ignores listings older than campus_digest_last_sent_at
  await check("campus digest count equals campus search count, skips when empty, and excludes older listings", async () => {
    // Isolate a fresh campus so exact count comparison is crystal-clear
    const [campus2] = await client`
      INSERT INTO universities(institution_id, name, slug, city, active, is_main, location)
      VALUES (${inst.id}, 'Byblos Campus', 'aub-byblos-test', 'Byblos', true, false, ST_SetSRID(ST_MakePoint(35.6510, 34.1230), 4326)::geography)
      RETURNING id, slug
    `;
    const [digestStudent] = await client`
      INSERT INTO users(role, campus_id) VALUES ('renter', ${campus2.id}) RETURNING id
    `;
    const digestToken = "ExponentPushToken[digest-student-token-99999]";
    await usersService.registerPushToken(digestStudent.id, { token: digestToken, platform: "ios" });

    // December in Beirut = UTC+2 (EET). So 16:05 UTC = 18:05 Asia/Beirut.
    const digestDay1 = new Date("2026-12-23T16:05:00.000Z");
    const publishedRecently = new Date("2026-12-23T12:00:00.000Z");

    // 2 valid listings inside 2500m of Byblos campus
    await createTestListing({
      title: "Byblos Near 1",
      rentUsd: 360,
      lng: 35.652,
      lat: 34.1235,
      publishedAt: publishedRecently,
    });
    await createTestListing({
      title: "Byblos Near 2",
      rentUsd: 420,
      lng: 35.655,
      lat: 34.126,
      publishedAt: publishedRecently,
    });
    // 1 listing OUTSIDE 2500m (~6 km away) -> must NOT count
    await createTestListing({
      title: "Too Far From Byblos",
      rentUsd: 300,
      lng: 35.71,
      lat: 34.16,
      publishedAt: publishedRecently,
    });
    // 1 rented listing INSIDE 2500m -> must NOT count
    await createTestListing({
      title: "Rented Near Byblos",
      rentUsd: 290,
      lng: 35.6515,
      lat: 34.1231,
      availability: "rented",
      publishedAt: publishedRecently,
    });
    // 1 hidden listing INSIDE 2500m -> must NOT count
    await createTestListing({
      title: "Hidden Near Byblos",
      rentUsd: 280,
      lng: 35.6515,
      lat: 34.1231,
      hidden: true,
      publishedAt: publishedRecently,
    });

    // Compare against the REAL campus search endpoint (listListingsQuerySchema -> searchUnits)
    // using the exact params from the campus digest deep link (campusId, radiusKm=2.5, sort=newest)
    const parsedQuery = listListingsQuerySchema.parse({
      campusId: campus2.id,
      radiusKm: String(campusHousingRadiusMeters / 1000),
      sort: "newest",
    });
    const searchResult = await searchUnits(parsedQuery);
    assert.equal(searchResult.data.length, 2, "Campus search returns exactly 2 eligible nearby listings");
    assert.equal(searchResult.pagination.totalMatching, 2);

    // Before 18:00 Asia/Beirut (15:55 UTC = 17:55 Beirut) -> no digest sent
    expo.clear();
    const tooEarly = await studentNotificationsService.run({
      now: new Date("2026-12-23T15:55:00.000Z"),
      expo,
      skipReceipts: true,
    });
    assert.equal(tooEarly.digestSent, 0);

    // At 18:05 Asia/Beirut -> sends 1 digest with count === searchResult.data.length (2)
    expo.clear();
    const d1 = await studentNotificationsService.run({
      now: digestDay1,
      expo,
      skipReceipts: true,
    });
    const digestMsgs = expo.sent.filter((m) => m.to === digestToken);
    assert.equal(digestMsgs.length, 1);
    assert.equal(digestMsgs[0].channelId, "campus-digest");
    assert.equal(digestMsgs[0].data.count, searchResult.data.length);
    assert.equal(
      digestMsgs[0].data.path,
      `/(renter)/(tabs)/(explore)/search?campusId=${campus2.id}&radiusKm=2.5&sort=newest`,
    );
    assert.match(digestMsgs[0].title, /^2 new listings near /);
    assert.match(digestMsgs[0].body, /\$360/);
    assert.ok(d1.digestSent >= 1);

    // Next day at 18:05 Asia/Beirut with NO new listings since last digest -> skipped!
    const digestDay2 = new Date("2026-12-24T16:05:00.000Z");
    expo.clear();
    const d2 = await studentNotificationsService.run({
      now: digestDay2,
      expo,
      skipReceipts: true,
    });
    const day2Msgs = expo.sent.filter((m) => m.to === digestToken);
    assert.equal(day2Msgs.length, 0, "Digest skipped when no new listings since last digest");
    assert.ok(d2.digestSkippedEmpty >= 1);

    // Publish 1 new listing AFTER Day 1 digest -> Day 2 sends count=1 (does not recount the 2 older ones)
    await createTestListing({
      title: "Byblos Brand New Day 2",
      rentUsd: 390,
      lng: 35.6525,
      lat: 34.1232,
      publishedAt: new Date("2026-12-24T10:00:00.000Z"),
    });
    expo.clear();
    await studentNotificationsService.run({
      now: new Date("2026-12-24T16:10:00.000Z"),
      expo,
      skipReceipts: true,
    });
    const day2After = expo.sent.filter((m) => m.to === digestToken);
    assert.equal(day2After.length, 1);
    assert.equal(day2After[0].data.count, 1);
    assert.match(day2After[0].title, /^1 new listing near /);
  });

  // 9. Quiet hours (22:00-08:30 Asia/Beirut): price drops are DELAYED until 08:30, NOT dropped
  await check("quiet hours (22:00-08:30 Beirut) defers price drop until 08:30 and delivers after", async () => {
    const listing = await createTestListing({ title: "Quiet Hours Studio", rentUsd: 500 });
    await client`INSERT INTO saved_listings(user_id, listing_id) VALUES (${studentOn.id}, ${listing.id})`;

    // December in Beirut = UTC+2 (EET):
    // 19:55 UTC = 21:55 Asia/Beirut -> 15-min debounce matures at 22:10 Asia/Beirut (inside quiet hours)
    const dropAt = new Date("2026-12-26T19:55:00.000Z");
    await client`UPDATE listings SET monthly_rent_usd = 440 WHERE id = ${listing.id}`;
    const event = await enqueueSavedPriceDropEvent({
      listingId: listing.id,
      oldRentUsd: 500,
      newRentUsd: 440,
      listingTitle: "Quiet Hours Studio",
      posterId: host.id,
      now: dropAt,
    });
    assert.ok(event?.id, "Price drop event should be enqueued");

    // 22:15 Asia/Beirut (20:15 UTC): matured during quiet hours -> deferred to 08:30 Beirut next morning, NOT sent & NOT marked processed
    expo.clear();
    const at2215 = await studentNotificationsService.run({
      now: new Date("2026-12-26T20:15:00.000Z"),
      expo,
      skipReceipts: true,
    });
    assert.equal(at2215.savedSent, 0);
    assert.equal(at2215.eventsDeferredQuietHours, 1);
    assert.equal(expo.sent.length, 0);

    const [deferredRow] = await client`
      SELECT processed_at, eligible_after
      FROM student_notification_events
      WHERE id = ${event.id}::uuid
    `;
    assert.equal(deferredRow.processed_at, null, "Deferred event must stay unprocessed (not dropped)");
    assert.equal(
      new Date(deferredRow.eligible_after).toISOString(),
      "2026-12-27T06:30:00.000Z", // 08:30 Asia/Beirut (UTC+2)
      "eligible_after must move to 08:30 Asia/Beirut",
    );

    // 02:30 Asia/Beirut (00:30 UTC) and 08:25 Asia/Beirut (06:25 UTC): still held, 0 pushes
    expo.clear();
    const at0230 = await studentNotificationsService.run({
      now: new Date("2026-12-27T00:30:00.000Z"),
      expo,
      skipReceipts: true,
    });
    assert.equal(at0230.savedSent, 0);
    assert.equal(expo.sent.length, 0);

    const at0825 = await studentNotificationsService.run({
      now: new Date("2026-12-27T06:25:00.000Z"),
      expo,
      skipReceipts: true,
    });
    assert.equal(at0825.savedSent, 0);
    assert.equal(expo.sent.length, 0);

    // 08:35 Asia/Beirut (06:35 UTC): quiet hours ended -> price drop is delivered!
    expo.clear();
    const at0835 = await studentNotificationsService.run({
      now: new Date("2026-12-27T06:35:00.000Z"),
      expo,
      skipReceipts: true,
    });
    assert.equal(at0835.savedSent, 1);
    assert.equal(expo.sent.length, 1);
    assert.equal(expo.sent[0].to, tokenOn1);
    assert.equal(expo.sent[0].channelId, "saved-listings");
    assert.equal(expo.sent[0].data.path, `/(renter)/listing/${listing.id}`);
    assert.match(expo.sent[0].body, /\$500 to \$440/);

    const [processedRow] = await client`
      SELECT processed_at FROM student_notification_events WHERE id = ${event.id}::uuid
    `;
    assert.notEqual(processedRow.processed_at, null, "Event should be marked processed after 08:35 delivery");
  });

  // 10. Postgres advisory lock prevents overlapping runs
  await check("Postgres advisory lock skips overlapping job run cleanly", async () => {
    const locker = await client.reserve();
    try {
      const [row] = await locker`SELECT pg_try_advisory_lock(hashtext('studently:job:student_notifications')) AS locked`;
      assert.equal(row.locked, true);
      const res = await studentNotificationsService.run({
        now: new Date("2026-12-25T12:00:00.000Z"),
        expo,
        skipReceipts: true,
      });
      assert.equal(res.locked, false);
    } finally {
      await locker`SELECT pg_advisory_unlock(hashtext('studently:job:student_notifications'))`;
      locker.release();
    }
  });

  await sqlClient.end({ timeout: 5 });
  console.log(`\nALL ${passed} STUDENT NOTIFICATIONS INTEGRATION TESTS PASSED`);
} finally {
  if (client) await client.end({ timeout: 5 }).catch(() => {});
  await admin.unsafe(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`).catch(() => {});
  await admin.end({ timeout: 5 }).catch(() => {});
}
