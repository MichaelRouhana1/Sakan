import {
  isPublicLebaneseUniversity,
  type Institution,
} from "@/features/universities/useInstitutions";

/**
 * Shared order for the Home "Popular across Lebanon" Unis tab.
 * Collapsed from the app's fallback campus list to one entry per university:
 * AUB, LAU, USJ, NDU, USEK, BAU, UOB, HU, LIU — followed alphabetically by short name.
 */
export const HOME_POPULAR_UNIVERSITY_SLUGS = [
  "aub",
  "lau",
  "usj",
  "ndu",
  "usek",
  "bau",
  "uob",
  "haigazian",
  "liu",
] as const;

export const HOME_UNIVERSITY_PAGE_SIZE = 10;

export type HomeUniversityTile = {
  key: string;
  label: string;
  shortName: string;
  name: string;
  institutionSlug: string;
  logoUrl: string | null;
  kind: "uni";
};

const POPULAR_RANK = new Map<string, number>(
  HOME_POPULAR_UNIVERSITY_SLUGS.map((slug, index) => [slug, index]),
);

/**
 * Build one tile per active private university in the shared Home order.
 * Excludes public Lebanese University, deduplicates by institution slug,
 * and labels each tile with only the university short name.
 */
export function buildHomeUniversityTiles(
  institutions: readonly Institution[],
): HomeUniversityTile[] {
  const seen = new Set<string>();
  const unique: Institution[] = [];

  for (const inst of institutions) {
    if (isPublicLebaneseUniversity(inst)) continue;
    if (!inst.campuses || inst.campuses.length === 0) continue;
    const key = inst.slug.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(inst);
  }

  unique.sort((a, b) => {
    const rankA = POPULAR_RANK.get(a.slug.toLowerCase());
    const rankB = POPULAR_RANK.get(b.slug.toLowerCase());
    if (rankA != null && rankB != null) return rankA - rankB;
    if (rankA != null) return -1;
    if (rankB != null) return 1;
    return a.shortName.localeCompare(b.shortName, "en", {
      sensitivity: "base",
    });
  });

  return unique.map((inst) => ({
    key: inst.slug,
    label: inst.shortName,
    shortName: inst.shortName,
    name: inst.name,
    institutionSlug: inst.slug,
    logoUrl: inst.logoUrl,
    kind: "uni" as const,
  }));
}

/** Split university tiles into pages of 10 (e.g., 10, 10, 10, 6 for 36 universities). */
export function paginateHomeUniversities(
  tiles: readonly HomeUniversityTile[],
  pageSize = HOME_UNIVERSITY_PAGE_SIZE,
): HomeUniversityTile[][] {
  const pages: HomeUniversityTile[][] = [];
  for (let i = 0; i < tiles.length; i += pageSize) {
    pages.push(tiles.slice(i, i + pageSize));
  }
  return pages;
}
