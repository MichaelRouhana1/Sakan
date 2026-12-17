import type { StudentNotificationEventKind } from "../../db/schema/student-notifications.js";

export const STUDENT_EVENT_DEBOUNCE_MS = 15 * 60 * 1000;
export const STUDENT_DAILY_PUSH_CAP = 3;
export const MAX_AREA_ALERTS = 3;
export const PRICE_DROP_MIN_USD = 10;
export const PRICE_DROP_MIN_RATIO = 0.05;
export const BEIRUT_TIME_ZONE = "Asia/Beirut";
export const CAMPUS_DIGEST_HOUR_BEIRUT = 18;
export const QUIET_HOURS_START_MINUTES_BEIRUT = 22 * 60;
export const QUIET_HOURS_END_MINUTES_BEIRUT = 8 * 60 + 30;

export const ANDROID_CHANNEL_SAVED_LISTINGS = "saved-listings";
export const ANDROID_CHANNEL_CAMPUS_DIGEST = "campus-digest";
export const ANDROID_CHANNEL_AREA_ALERTS = "area-alerts";
export const SAVED_SHORTLIST_PATH = "/(renter)/(tabs)/saved";

export function buildListingDetailPath(listingId: string): string {
  return `/(renter)/listing/${listingId.toLowerCase()}`;
}

export function buildCampusDigestPath(campusId: string, radiusKm: number): string {
  return `/(renter)/(tabs)/(explore)/search?campusId=${campusId.toLowerCase()}&radiusKm=${radiusKm}&sort=newest`;
}

export function buildAreaAlertPath(canonicalArea: string): string {
  return `/(renter)/(tabs)/(explore)/search?areas=${encodeURIComponent(canonicalArea)}&sort=newest`;
}

/**
 * Significant rent drop rule: at least $10 OR at least 5% lower than the prior rent.
 */
export function isSignificantPriceDrop(
  oldRentUsd: number,
  newRentUsd: number,
): boolean {
  if (
    !Number.isFinite(oldRentUsd) ||
    !Number.isFinite(newRentUsd) ||
    oldRentUsd <= 0 ||
    newRentUsd <= 0
  ) {
    return false;
  }
  if (newRentUsd >= oldRentUsd) return false;
  const drop = oldRentUsd - newRentUsd;
  return drop >= PRICE_DROP_MIN_USD || drop / oldRentUsd >= PRICE_DROP_MIN_RATIO;
}

export type ListingAvailabilitySnapshot = {
  status: string;
  availability: string;
  hidden?: boolean | null;
  hiddenReason?: string | null;
  unitType?: string | null;
  bedsAvailable?: number | null;
};

export function isListingOpenForRenters(
  snapshot: ListingAvailabilitySnapshot,
): boolean {
  if (snapshot.status !== "active") return false;
  if (snapshot.availability !== "available") return false;
  if (snapshot.hidden || snapshot.hiddenReason) return false;
  if (snapshot.unitType === "shared_bed" && snapshot.bedsAvailable === 0) {
    return false;
  }
  return true;
}

export function isListingUnavailableForRenters(
  snapshot: ListingAvailabilitySnapshot,
): boolean {
  if (snapshot.status === "archived" || snapshot.status === "removed") {
    return true;
  }
  if (snapshot.availability === "rented" || snapshot.availability === "pending") {
    return true;
  }
  if (snapshot.hidden || snapshot.hiddenReason) {
    return true;
  }
  if (snapshot.unitType === "shared_bed" && snapshot.bedsAvailable === 0) {
    return true;
  }
  return false;
}

export function classifyAvailabilityTransition(
  before: ListingAvailabilitySnapshot,
  after: ListingAvailabilitySnapshot,
): Extract<StudentNotificationEventKind, "saved_unavailable" | "saved_reopened"> | null {
  const wasOpen = isListingOpenForRenters(before);
  const nowOpen = isListingOpenForRenters(after);
  if (wasOpen && isListingUnavailableForRenters(after)) {
    return "saved_unavailable";
  }
  if (!wasOpen && nowOpen) {
    return "saved_reopened";
  }
  return null;
}

const beirutFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: BEIRUT_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export type BeirutDateParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  minutesOfDay: number;
  dateKey: string;
};

export function getBeirutDateParts(date: Date): BeirutDateParts {
  const parts = beirutFormatter.formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? "0");
  const year = pick("year");
  const month = pick("month");
  const day = pick("day");
  const hour = pick("hour") % 24;
  const minute = pick("minute");
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    year,
    month,
    day,
    hour,
    minute,
    minutesOfDay: hour * 60 + minute,
    dateKey: `${year}-${pad(month)}-${pad(day)}`,
  };
}

/**
 * Computes the exact UTC instant of `00:00` in Asia/Beirut for `date`'s Beirut calendar day
 * (DST-safe for both UTC+2 EET and UTC+3 EEST).
 */
export function beirutDayStartUtc(date: Date): Date {
  const p = getBeirutDateParts(date);
  // Start with a UTC midnight estimate and refine via the observed Beirut offset.
  let guess = Date.UTC(p.year, p.month - 1, p.day, 0, 0, 0);
  for (let i = 0; i < 3; i++) {
    const obs = getBeirutDateParts(new Date(guess));
    const dayDiff =
      Date.UTC(obs.year, obs.month - 1, obs.day) -
      Date.UTC(p.year, p.month - 1, p.day);
    const deltaMs = dayDiff + obs.minutesOfDay * 60_000;
    if (deltaMs === 0) break;
    guess -= deltaMs;
  }
  return new Date(guess);
}

export function isInBeirutQuietHours(date: Date): boolean {
  const { minutesOfDay } = getBeirutDateParts(date);
  return (
    minutesOfDay >= QUIET_HOURS_START_MINUTES_BEIRUT ||
    minutesOfDay < QUIET_HOURS_END_MINUTES_BEIRUT
  );
}

export function nextBeirutQuietHoursEnd(date: Date): Date {
  const p = getBeirutDateParts(date);
  const baseDay = beirutDayStartUtc(date);
  const targetDay =
    p.minutesOfDay >= QUIET_HOURS_START_MINUTES_BEIRUT
      ? beirutDayStartUtc(new Date(baseDay.getTime() + 36 * 60 * 60 * 1000))
      : baseDay;
  // Refine targetDay + 08:30 Beirut in case of DST boundary.
  let guess = targetDay.getTime() + QUIET_HOURS_END_MINUTES_BEIRUT * 60_000;
  for (let i = 0; i < 2; i++) {
    const obs = getBeirutDateParts(new Date(guess));
    const deltaMin = obs.minutesOfDay - QUIET_HOURS_END_MINUTES_BEIRUT;
    if (deltaMin === 0) break;
    guess -= deltaMin * 60_000;
  }
  return new Date(guess);
}

export function isCampusDigestWindow(date: Date): boolean {
  const { hour } = getBeirutDateParts(date);
  return hour >= CAMPUS_DIGEST_HOUR_BEIRUT && hour < 22;
}
