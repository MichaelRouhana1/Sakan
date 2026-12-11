/**
 * Private MEHE catalog — must match `campusCatalogStats` in
 * `backend/src/db/seeds/universities.ts`.
 * `campusTowns` = unique campus cities (spelling variants folded).
 */
export const CAMPUS_CATALOG = {
  universities: 36,
  campuses: 101,
  campusTowns: 52,
} as const;

/**
 * Lebanon gazetteer coverage from `studently_dev` (checked 2026-12-11):
 * - governorates: SELECT count(*) FROM search_locations WHERE id LIKE 'gov:%' AND active
 * - districts: SELECT count(*) FROM search_locations WHERE id LIKE 'dist:%' AND active
 * - selectableLocations: SELECT count(*) FROM search_locations WHERE active AND selectable AND canonical_area IS NOT NULL
 *   (27 legacy areas + 1,523 COD-AB localities + 37 curated neighborhoods = 1,587)
 */
export const LOCATION_COVERAGE = {
  governorates: 8,
  districts: 26,
  selectableLocations: 1587,
} as const;

/** Floor `n` down to the nearest `step` and format with a "+" suffix (e.g. 1587 -> "1,500+"). */
export function formatFloorPlus(n: number, step = 100): string {
  const floored = Math.floor(n / step) * step;
  return `${floored.toLocaleString("en-US")}+`;
}

/** Seeded academic catalog — must match `db:seed:academic`. */
export const ACADEMIC_CATALOG = {
  faculties: 191,
  programs: 642,
  /** Universities with a full 2026–2027 per-credit rate on every faculty. */
  tuitionYear: "2026-2027",
} as const;
