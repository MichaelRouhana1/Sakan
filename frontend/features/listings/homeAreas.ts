export const HOME_AREA_PAGE_SIZE = 10;
export const HOME_AREA_MAX_PAGES = 2;
export const HOME_AREA_MAX_ITEMS = HOME_AREA_PAGE_SIZE * HOME_AREA_MAX_PAGES;

export type HomeRankedArea = {
  id: string;
  canonicalArea: string;
  name: string;
  district: string;
  imageUrl: string | null;
  campusCount: number;
  activeCount: number;
};

export type HomeAreaTile = {
  key: string;
  label: string;
  canonicalArea: string;
  district: string;
  image: string | null;
  campusCount: number;
  activeCount: number;
  kind: "area";
};

/** Split area tiles into pages of 10, capped at 2 pages (20 areas max). */
export function paginateHomeAreas<T>(
  tiles: readonly T[],
  pageSize = HOME_AREA_PAGE_SIZE,
  maxPages = HOME_AREA_MAX_PAGES,
): T[][] {
  const capped = tiles.slice(0, pageSize * maxPages);
  const pages: T[][] = [];
  for (let i = 0; i < capped.length; i += pageSize) {
    pages.push(capped.slice(i, i + pageSize));
  }
  return pages;
}

/** Secondary caption for an area tile: district name only (never campus counts). */
export function formatAreaCardMeta(district: string): string | null {
  const cleanDistrict = district.trim();
  return cleanDistrict ? cleanDistrict : null;
}
