/** Soft cap on multi-select area chips — not catalog length. Keep in sync with backend. */
export const MAX_LISTING_AREAS = 15;
/** Hub: one campus at a time for distance sort. */
export const MAX_UNIVERSITY_SLUGS = 1;

/** Canonical area string from the Postgres Lebanon gazetteer (`search_locations.canonical_area`). */
export type LebanonArea = string;
