import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { safeNotificationPath } from "../features/notifications/notificationRoutes.ts";
import {
  EMPTY_SOFT_ASK_RECORD,
  SOFT_ASK_FIRST_COOLDOWN_MS,
  SOFT_ASK_SECOND_COOLDOWN_MS,
  derivePermissionState,
  parseSoftAskRecord,
  recordSoftAskDismissal,
  shouldShowSoftAsk,
} from "../features/notifications/notificationCooldown.ts";

const FRONTEND_ROOT = path.resolve(import.meta.dirname, "..");
const VALID_UUID = "caf91596-0ef9-434f-a788-6070a031340f";
const CAMPUS_UUID = "10000000-0000-4000-8000-000000000001";

test("safeNotificationPath allows only exact allowlisted routes", () => {
  // Landlord expiry outcome + action buttons
  assert.equal(
    safeNotificationPath(`/hosting/listing/${VALID_UUID}/outcome`),
    `/hosting/listing/${VALID_UUID}/outcome`,
  );
  assert.equal(
    safeNotificationPath(`/hosting/listing/${VALID_UUID}/outcome`, {
      actionIdentifier: "still_available",
      cycleExpiresAt: "2026-12-20T12:00:00.000Z",
    }),
    `/hosting/listing/${VALID_UUID}/outcome?choice=still_available&cycle=2026-12-20T12%3A00%3A00.000Z`,
  );
  assert.equal(
    safeNotificationPath(`/hosting/listing/${VALID_UUID}/outcome`, {
      actionIdentifier: "rented",
      cycleExpiresAt: "2026-12-20T12:00:00Z",
    }),
    `/hosting/listing/${VALID_UUID}/outcome?choice=rented&cycle=2026-12-20T12%3A00%3A00Z`,
  );
  // Invalid action or non-ISO cycle falls back to bare outcome path
  assert.equal(
    safeNotificationPath(`/hosting/listing/${VALID_UUID}/outcome`, {
      actionIdentifier: "evil_action",
      cycleExpiresAt: "2026-12-20T12:00:00Z",
    }),
    `/hosting/listing/${VALID_UUID}/outcome`,
  );
  assert.equal(
    safeNotificationPath(`/hosting/listing/${VALID_UUID}/outcome`, {
      actionIdentifier: "rented",
      cycleExpiresAt: "javascript:alert(1)",
    }),
    `/hosting/listing/${VALID_UUID}/outcome`,
  );

  // Student listing detail
  assert.equal(
    safeNotificationPath(`/(renter)/listing/${VALID_UUID}`),
    `/(renter)/listing/${VALID_UUID}`,
  );
  // Student saved shortlist
  assert.equal(
    safeNotificationPath("/(renter)/(tabs)/saved"),
    "/(renter)/(tabs)/saved",
  );
  // Student campus digest search (with and without radiusKm=2.5)
  assert.equal(
    safeNotificationPath(
      `/(renter)/(tabs)/(explore)/search?campusId=${CAMPUS_UUID}&radiusKm=2.5&sort=newest`,
    ),
    `/(renter)/(tabs)/(explore)/search?campusId=${CAMPUS_UUID}&radiusKm=2.5&sort=newest`,
  );
  assert.equal(
    safeNotificationPath(
      `/(renter)/(tabs)/(explore)/search?campusId=${CAMPUS_UUID}&sort=newest`,
    ),
    `/(renter)/(tabs)/(explore)/search?campusId=${CAMPUS_UUID}&sort=newest`,
  );
  // Student area alerts search (single canonical area + sort=newest)
  assert.equal(
    safeNotificationPath(
      "/(renter)/(tabs)/(explore)/search?areas=Hamra&sort=newest",
    ),
    "/(renter)/(tabs)/(explore)/search?areas=Hamra&sort=newest",
  );
  assert.equal(
    safeNotificationPath(
      "/(renter)/(tabs)/(explore)/search?areas=Sin%20el%20Fil&sort=newest",
    ),
    "/(renter)/(tabs)/(explore)/search?areas=Sin%20el%20Fil&sort=newest",
  );
  assert.equal(
    safeNotificationPath("/(renter)/(tabs)/(explore)/search?areas=Rawda"),
    "/(renter)/(tabs)/(explore)/search?areas=Rawda&sort=newest",
  );
});

test("safeNotificationPath rejects external URLs, traversal, and unexpected params", () => {
  const rejected = [
    null,
    undefined,
    "",
    "https://evil.example/phish",
    "javascript:alert(1)",
    "/admin",
    "/admin/users",
    `/(renter)/listing/not-a-uuid`,
    `/(renter)/listing/${VALID_UUID}?extra=1`,
    `/(renter)/listing/${VALID_UUID}/../admin`,
    "/(renter)/(tabs)/saved?foo=bar",
    `/(renter)/(tabs)/(explore)/search?campusId=${CAMPUS_UUID}&q=evil&sort=newest`,
    `/(renter)/(tabs)/(explore)/search?campusId=${CAMPUS_UUID}&radiusKm=500&sort=newest`,
    `/(renter)/(tabs)/(explore)/search?campusId=${CAMPUS_UUID}&sort=rent_asc`,
    `/(renter)/(tabs)/(explore)/search?campusId=bad-id&sort=newest`,
    "/(renter)/(tabs)/(explore)/search?areas=Hamra,Rawda&sort=newest",
    "/(renter)/(tabs)/(explore)/search?areas=Hamra&sort=rent_asc",
    "/(renter)/(tabs)/(explore)/search?areas=Hamra&q=evil&sort=newest",
    "/(renter)/(tabs)/(explore)/search?areas=javascript:alert(1)&sort=newest",
    "/(renter)/(tabs)/(explore)/search?areas=&sort=newest",
    `/campus/schedule`, // Not in v1 (class reminders excluded)
  ];
  for (const input of rejected) {
    assert.equal(
      safeNotificationPath(input),
      null,
      `Expected null for ${String(input)}`,
    );
  }
});

test("derivePermissionState classifies granted, off, and blocked accurately", () => {
  assert.equal(derivePermissionState({ status: "granted", granted: true }), "granted");
  assert.equal(derivePermissionState({ status: "undetermined", canAskAgain: true }), "off");
  assert.equal(derivePermissionState({ status: "denied", canAskAgain: true }), "off");
  assert.equal(derivePermissionState({ status: "denied", canAskAgain: false }), "blocked");
});

test("soft-ask cooldown enforces 7d -> 30d -> stop after 3 and max 1 per launch", () => {
  const t0 = Date.UTC(2026, 11, 17, 12, 0, 0);

  // Fresh user with OS permission off -> allowed
  assert.equal(
    shouldShowSoftAsk({
      permissionState: "off",
      record: EMPTY_SOFT_ASK_RECORD,
      promptedThisLaunch: false,
      now: t0,
    }),
    true,
  );

  // Max 1 per app launch
  assert.equal(
    shouldShowSoftAsk({
      permissionState: "off",
      record: EMPTY_SOFT_ASK_RECORD,
      promptedThisLaunch: true,
      now: t0,
    }),
    false,
  );

  // Never show when granted, blocked, or unsupported
  for (const state of ["granted", "blocked", "unsupported"]) {
    assert.equal(
      shouldShowSoftAsk({
        permissionState: state,
        record: EMPTY_SOFT_ASK_RECORD,
        promptedThisLaunch: false,
        now: t0,
      }),
      false,
    );
  }

  // 1st dismissal -> 7-day cooldown
  const d1 = recordSoftAskDismissal(EMPTY_SOFT_ASK_RECORD, t0);
  assert.equal(d1.dismissals, 1);
  assert.equal(
    shouldShowSoftAsk({
      permissionState: "off",
      record: d1,
      promptedThisLaunch: false,
      now: t0 + SOFT_ASK_FIRST_COOLDOWN_MS - 1000,
    }),
    false,
  );
  assert.equal(
    shouldShowSoftAsk({
      permissionState: "off",
      record: d1,
      promptedThisLaunch: false,
      now: t0 + SOFT_ASK_FIRST_COOLDOWN_MS,
    }),
    true,
  );

  // 2nd dismissal -> 30-day cooldown
  const t1 = t0 + SOFT_ASK_FIRST_COOLDOWN_MS;
  const d2 = recordSoftAskDismissal(d1, t1);
  assert.equal(d2.dismissals, 2);
  assert.equal(
    shouldShowSoftAsk({
      permissionState: "off",
      record: d2,
      promptedThisLaunch: false,
      now: t1 + SOFT_ASK_SECOND_COOLDOWN_MS - 1000,
    }),
    false,
  );
  assert.equal(
    shouldShowSoftAsk({
      permissionState: "off",
      record: d2,
      promptedThisLaunch: false,
      now: t1 + SOFT_ASK_SECOND_COOLDOWN_MS,
    }),
    true,
  );

  // 3rd dismissal -> permanently stop auto-asking
  const t2 = t1 + SOFT_ASK_SECOND_COOLDOWN_MS;
  const d3 = recordSoftAskDismissal(d2, t2);
  assert.equal(d3.dismissals, 3);
  assert.equal(
    shouldShowSoftAsk({
      permissionState: "off",
      record: d3,
      promptedThisLaunch: false,
      now: t2 + 365 * 24 * 60 * 60 * 1000,
    }),
    false,
  );

  // Storage round-trip and malformed input safety
  assert.deepEqual(parseSoftAskRecord(JSON.stringify(d2)), d2);
  assert.deepEqual(parseSoftAskRecord("not-json"), EMPTY_SOFT_ASK_RECORD);
  assert.deepEqual(parseSoftAskRecord(null), EMPTY_SOFT_ASK_RECORD);
});

test("Phase A bug-fix invariants hold in native notification modules", async () => {
  const bootstrapSrc = await readFile(
    path.join(FRONTEND_ROOT, "features/notifications/NotificationBootstrap.native.tsx"),
    "utf8",
  );
  const bootstrapCode = bootstrapSrc.replace(/\/\/[^\n]*/g, "");
  assert.doesNotMatch(bootstrapCode, /requestPermissionsAsync/, "Bootstrap must never prompt on sign-in");
  assert.doesNotMatch(bootstrapCode, /all:\s*true/, "Bootstrap must never wipe all devices' tokens");
  assert.doesNotMatch(bootstrapCode, /Constants\.isDevice/, "Must not use deprecated Constants.isDevice");

  const permsSrc = await readFile(
    path.join(FRONTEND_ROOT, "features/notifications/notificationPermissions.native.ts"),
    "utf8",
  );
  const permsCode = permsSrc.replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(permsCode, /import \* as Device from "expo-device"/, "Uses expo-device");
  assert.match(permsCode, /Device\.isDevice/, "Checks Device.isDevice");
  assert.doesNotMatch(permsCode, /all:\s*true/, "Never deletes all tokens across devices");
  // Verify channels are ensured BEFORE requestPermissionsAsync inside requestNotificationPermissionAndRegister
  const reqFnIdx = permsSrc.indexOf("export async function requestNotificationPermissionAndRegister");
  assert.ok(reqFnIdx > 0);
  const reqFnBody = permsSrc.slice(reqFnIdx);
  const chIdx = reqFnBody.indexOf("await ensureAndroidNotificationChannels()");
  const askIdx = reqFnBody.indexOf("Notifications.requestPermissionsAsync()");
  assert.ok(chIdx > 0 && askIdx > 0 && chIdx < askIdx, "Android channels must be created before requestPermissionsAsync");

  const authSrc = await readFile(
    path.join(FRONTEND_ROOT, "features/auth/AuthSessionProvider.tsx"),
    "utf8",
  );
  const deactIdx = authSrc.indexOf("deactivateCurrentDevicePushToken");
  const signOutIdx = authSrc.indexOf("clerkRef.current.signOut()");
  assert.ok(deactIdx > 0 && signOutIdx > 0 && deactIdx < signOutIdx, "Device token must be deactivated before Clerk signOut");

  const appConfigSrc = await readFile(path.join(FRONTEND_ROOT, "app.config.js"), "utf8");
  assert.match(appConfigSrc, /notification-icon\.png/);
  assert.match(appConfigSrc, /#EA3F4A/);
  assert.match(appConfigSrc, /NSAllowsArbitraryLoads:\s*true/, "NSAllowsArbitraryLoads must remain untouched");
});

test("Notification settings use SquishSwitch, optimistic per-key saving, and updated copy", async () => {
  const viewsSrc = await readFile(
    path.join(FRONTEND_ROOT, "components/notifications/NotificationViews.tsx"),
    "utf8",
  );
  const sheetSrc = await readFile(
    path.join(FRONTEND_ROOT, "components/notifications/NotificationSettingsSheet.native.tsx"),
    "utf8",
  );
  const prefsSrc = await readFile(
    path.join(FRONTEND_ROOT, "features/notifications/useNotificationPreferences.ts"),
    "utf8",
  );
  const permsSrc = await readFile(
    path.join(FRONTEND_ROOT, "features/notifications/notificationPermissions.native.ts"),
    "utf8",
  );

  // Uses shared SquishSwitch instead of RN Switch
  assert.match(viewsSrc, /import \{ SquishSwitch \} from "@\/components\/ui\/SquishSwitch"/);
  assert.match(viewsSrc, /<SquishSwitch\b/);
  assert.doesNotMatch(viewsSrc, /<Switch\b/);

  // Never disables all switches while saving (prevents untouched switches fading pale pink)
  assert.doesNotMatch(sheetSrc, /updating=\{updatePrefs\.isPending\}/);
  assert.match(sheetSrc, /onError:\s*\(\) =>/);
  assert.match(prefsSrc, /onMutate:/);
  assert.match(prefsSrc, /onError:/);
  assert.doesNotMatch(prefsSrc, /await refreshUser\(\)/);

  // Exact updated labels & short one-line descriptions; no 6:00 PM or once daily in UI
  assert.match(viewsSrc, /label="Saved listing price drops"/);
  assert.match(viewsSrc, /subtitle="When rent drops on a listing you saved\."/);
  assert.match(viewsSrc, /label="Saved listing availability"/);
  assert.match(
    viewsSrc,
    /subtitle="When a listing you saved gets taken, or becomes available again\."/,
  );
  assert.match(viewsSrc, /label="New listings near my campus"/);
  assert.match(viewsSrc, /New listings near \$\{campusName\.trim\(\)\}\./);
  assert.doesNotMatch(viewsSrc, /6:00 PM/i);
  assert.doesNotMatch(viewsSrc, /once daily/i);
  assert.doesNotMatch(viewsSrc, /New rooms near/);
  assert.doesNotMatch(permsSrc, /New rooms near/);
  assert.doesNotMatch(permsSrc, /Daily summary/i);

  // Part 2 area alerts UI + Android channel invariants
  assert.match(viewsSrc, /label="New listings in my areas"/);
  assert.match(viewsSrc, /export function AreaAlertPickerView/);
  assert.match(viewsSrc, /SELECTABLE_AREA_KINDS = new Set\(\["area", "locality", "neighborhood"\]\)/);
  assert.match(permsSrc, /id: "area-alerts"/);

  // Unified SquishSwitch shared timing & zero-overshoot invariants
  const squishTypes = await readFile(path.join(FRONTEND_ROOT, "components/ui/SquishSwitch.types.ts"), "utf8");
  const squishNative = await readFile(path.join(FRONTEND_ROOT, "components/ui/SquishSwitch.tsx"), "utf8");
  const squishWeb = await readFile(path.join(FRONTEND_ROOT, "components/ui/ReactBitsSquishSwitch.web.tsx"), "utf8");
  assert.match(squishTypes, /export const squishTiming =/);
  assert.match(squishNative, /react-native-reanimated/);
  assert.match(squishNative, /squishTiming/);
  assert.match(squishNative, /if \(targetRef\.current === value\)/);
  assert.doesNotMatch(squishNative, /Animated\.spring/);
  assert.match(squishWeb, /squishTiming/);
  assert.match(squishWeb, /if \(targetRef\.current === on\) return;/);
  assert.doesNotMatch(squishWeb, /type:\s*'spring'/);
});
