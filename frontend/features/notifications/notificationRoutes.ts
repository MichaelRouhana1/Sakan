const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const HOST_OUTCOME_RE =
  /^\/hosting\/listing\/([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\/outcome$/i;

const RENTER_LISTING_RE =
  /^\/\(renter\)\/listing\/([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;

const RENTER_SAVED_PATH = "/(renter)/(tabs)/saved";
const RENTER_SEARCH_BASE = "/(renter)/(tabs)/(explore)/search";

const ALLOWED_OUTCOME_ACTIONS = new Set(["still_available", "rented"]);

function isSafeIsoTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) return false;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(trimmed)) {
    return false;
  }
  return !Number.isNaN(Date.parse(trimmed));
}

const SAFE_AREA_RE = /^[\p{L}\p{N} .'’\-()]+$/u;

function parseSafeAreaSearchPath(params: URLSearchParams): string | null {
  const allowedKeys = new Set(["areas", "sort"]);
  for (const key of params.keys()) {
    if (!allowedKeys.has(key)) return null;
  }

  const areas = params.getAll("areas");
  if (areas.length !== 1) return null;
  const area = areas[0]!.trim();
  if (
    area.length === 0 ||
    area.length > 128 ||
    area.includes(",") ||
    area.includes("..") ||
    !SAFE_AREA_RE.test(area)
  ) {
    return null;
  }

  const sorts = params.getAll("sort");
  if (sorts.length > 1) return null;
  const sort = sorts[0] ?? "newest";
  if (sort !== "newest") return null;

  return `${RENTER_SEARCH_BASE}?areas=${encodeURIComponent(area)}&sort=newest`;
}

function parseSafeSearchPath(rawPath: string): string | null {
  if (!rawPath.startsWith(`${RENTER_SEARCH_BASE}?`)) return null;
  const queryString = rawPath.slice(RENTER_SEARCH_BASE.length + 1);
  if (!queryString || queryString.includes("#") || queryString.includes("?")) {
    return null;
  }

  const params = new URLSearchParams(queryString);
  if (params.has("areas") && !params.has("campusId")) {
    return parseSafeAreaSearchPath(params);
  }

  const allowedKeys = new Set(["campusId", "radiusKm", "sort"]);
  for (const key of params.keys()) {
    if (!allowedKeys.has(key)) return null;
  }

  const campusIds = params.getAll("campusId");
  if (campusIds.length !== 1 || !UUID_RE.test(campusIds[0]!)) {
    return null;
  }
  const campusId = campusIds[0]!.toLowerCase();

  const sorts = params.getAll("sort");
  if (sorts.length > 1) return null;
  const sort = sorts[0] ?? "newest";
  if (sort !== "newest") return null;

  const radii = params.getAll("radiusKm");
  if (radii.length > 1) return null;
  let radiusPart = "";
  if (radii.length === 1) {
    const rawRadius = radii[0]!;
    if (!/^\d+(?:\.\d{1,2})?$/.test(rawRadius)) return null;
    const n = Number(rawRadius);
    if (!Number.isFinite(n) || n <= 0 || n > 100) return null;
    radiusPart = `&radiusKm=${n}`;
  }

  return `${RENTER_SEARCH_BASE}?campusId=${campusId}${radiusPart}&sort=newest`;
}

export type NotificationRouteOptions = {
  actionIdentifier?: unknown;
  cycleExpiresAt?: unknown;
};

/**
 * Strict allowlist validator for notification tap targets.
 * Rejects external URLs, path traversal, unknown routes, and unexpected query params.
 */
export function safeNotificationPath(
  rawPath: unknown,
  options?: NotificationRouteOptions,
): string | null {
  if (typeof rawPath !== "string") return null;
  if (rawPath.length === 0 || rawPath.length > 256) return null;
  if (/[\r\n\0]/.test(rawPath) || rawPath.includes("..")) return null;

  const hostMatch = HOST_OUTCOME_RE.exec(rawPath);
  if (hostMatch) {
    const base = `/hosting/listing/${hostMatch[1]!.toLowerCase()}/outcome`;
    const action =
      typeof options?.actionIdentifier === "string"
        ? options.actionIdentifier
        : "";
    if (
      ALLOWED_OUTCOME_ACTIONS.has(action) &&
      isSafeIsoTimestamp(options?.cycleExpiresAt)
    ) {
      return `${base}?choice=${action}&cycle=${encodeURIComponent(
        options.cycleExpiresAt.trim(),
      )}`;
    }
    return base;
  }

  const listingMatch = RENTER_LISTING_RE.exec(rawPath);
  if (listingMatch) {
    return `/(renter)/listing/${listingMatch[1]!.toLowerCase()}`;
  }

  if (rawPath === RENTER_SAVED_PATH) {
    return RENTER_SAVED_PATH;
  }

  return parseSafeSearchPath(rawPath);
}
