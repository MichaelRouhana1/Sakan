import { sql } from 'drizzle-orm';
import { AppError } from '../../lib/errors.js';
import { searchRows, type SearchExecutor } from './search-db.js';
import { normalizeSearch, searchPhrases } from './search-normalization.js';

export type ResolvedLocationKind = 'governorate' | 'district' | 'city' | 'area' | 'locality' | 'neighborhood';

export type ResolvedLocation = {
  id: string;
  kind: ResolvedLocationKind;
  slug: string;
  nameEn: string;
  nameAr: string;
  contextEn: string;
  contextAr: string;
  parentCityId: string | null;
  districtId?: string | null;
  governorateId?: string | null;
  lat: number | null;
  lng: number | null;
  canonicalAreas: string[];
};

type AliasLocation = ResolvedLocation & { matched: string };

export class SearchResolutionError extends AppError {
  constructor(
    code: 'UNKNOWN_SEARCH_AREA' | 'AMBIGUOUS_SEARCH_LOCATION' | 'UNKNOWN_SEARCH_CITY' | 'INVALID_SEARCH_QUERY',
    message: string,
    public readonly details: { input: string; candidates: ResolvedLocation[] }[],
  ) {
    super(400, message, code);
  }
}

export type AreaNearbyFallback = {
  locationId: string;
  label: { en: string; ar: string };
  radiusKm: number;
  count: number;
};

export type ResolvedSearchQuery = {
  normalizedQuery: string;
  remainingQuery: string;
  locations: ResolvedLocation[];
  /** null = no location constraint; [] = conflicting constraints, never "all areas". */
  canonicalAreas: string[] | null;
  nearby?: NearbyResolution;
  /** Set when a single picked town/neighborhood has 0 listings and we fall back to listings within 5 km. */
  areaFallback?: AreaNearbyFallback;
};

export type NearbyLocation = {
  id: string;
  kind: 'street' | 'hood';
  label: { en: string; ar: string };
  context: { en: string; ar: string };
  parentAreaId: string;
  canonicalArea: string;
  parentLabel: { en: string; ar: string };
  /** The parent area's radius: the default and the server-side maximum. */
  radiusMeters: number;
};

export type NearbyResolution = NearbyLocation & {
  appliedRadiusMeters: number;
  count: number;
  /** Set when nothing is within the radius and results come from the parent area instead. */
  fallback: { canonicalArea: string; label: { en: string; ar: string }; count: number } | null;
};

export type ResolvedCampus = { id: string; slug: string; nameEn: string; nameAr: string; city: string | null };

/** "Hamra, Beirut"; just "Beirut" when a street spans areas or the area is the town itself. Aliases l, area, city. */
export const nearbyContext = sql`json_build_object(
  'en',CASE WHEN l.multi_area OR area.name_en=city.name_en THEN city.name_en ELSE area.name_en || ', ' || city.name_en END,
  'ar',CASE WHEN l.multi_area OR area.name_ar=city.name_ar THEN city.name_ar ELSE area.name_ar || '، ' || city.name_ar END)`;

const CONTAINER_KINDS = new Set<ResolvedLocationKind>(['governorate', 'district', 'city']);
const SELECTABLE_KINDS = new Set<ResolvedLocationKind>(['area', 'locality', 'neighborhood']);

const intersect = (a: string[] | null, b: string[] | null) =>
  a === null ? b : b === null ? a : a.filter(area => b.includes(area));

const unionAreas = (sets: (string[] | null)[]): string[] | null => {
  const present = sets.filter((s): s is string[] => s !== null);
  if (present.length === 0) return null;
  return [...new Set(present.flat())];
};

const normalizeLoc = <T extends ResolvedLocation>(row: T): T => ({
  ...row,
  lat: row.lat != null ? Number(row.lat) : null,
  lng: row.lng != null ? Number(row.lng) : null,
});

const uniqueLocations = (rows: AliasLocation[]) => [
  ...new Map(rows.map(({ matched: _matched, ...row }) => [row.id, normalizeLoc(row)])).values(),
];

const canonicalAreasExpr = sql`CASE
  WHEN l.kind IN ('area', 'locality', 'neighborhood') THEN ARRAY[l.canonical_area]
  WHEN l.kind = 'city' THEN ARRAY(
    SELECT child.canonical_area FROM search_locations child
    WHERE child.parent_city_id = l.id AND child.selectable AND child.active AND child.canonical_area IS NOT NULL
    ORDER BY child.canonical_area
  )
  WHEN l.kind = 'district' THEN ARRAY(
    SELECT child.canonical_area FROM search_locations child
    WHERE child.district_id = l.id AND child.selectable AND child.active AND child.canonical_area IS NOT NULL
    ORDER BY child.canonical_area
  )
  WHEN l.kind = 'governorate' THEN ARRAY(
    SELECT child.canonical_area FROM search_locations child
    WHERE child.governorate_id = l.id AND child.selectable AND child.active AND child.canonical_area IS NOT NULL
    ORDER BY child.canonical_area
  )
  ELSE ARRAY[]::text[]
END`;

/** Disambiguate parent/child overlaps (e.g. gov:beirut + dist:beirut + city:beirut, or city:broummana + area:broummana). */
function collapseHierarchyOverlaps(candidates: ResolvedLocation[]): ResolvedLocation[] {
  if (candidates.length <= 1) return candidates;
  let filtered = candidates.filter(c => {
    if ((c.id === 'gov:beirut' || c.id === 'dist:beirut') && candidates.some(o => o.id === 'city:beirut')) return false;
    if (c.id === 'dist:akkar' && candidates.some(o => o.id === 'gov:akkar')) return false;
    return true;
  });
  if (filtered.length <= 1) return filtered;

  filtered = filtered.filter(candidate => {
    if (candidate.kind === 'area') {
      const sameCity = filtered.some(
        o =>
          o.kind === 'city' &&
          candidate.parentCityId === o.id &&
          (o.nameEn === candidate.nameEn ||
            (o.canonicalAreas.length === 1 && o.canonicalAreas[0] === candidate.canonicalAreas[0])),
      );
      if (sameCity) return false;
    }
    if (candidate.kind === 'district') {
      const sameCity = filtered.some(o => o.kind === 'city' && o.nameEn.toLowerCase() === candidate.nameEn.toLowerCase());
      if (sameCity) return false;
    }
    return true;
  });
  if (filtered.length <= 1) return filtered;

  const districts = filtered.filter(c => c.kind === 'district');
  const localities = filtered.filter(c => SELECTABLE_KINDS.has(c.kind));
  if (districts.length === 1 && localities.length >= 1 && localities.every(l => l.districtId === districts[0]!.id)) {
    return districts;
  }
  const govs = filtered.filter(c => c.kind === 'governorate');
  if (govs.length === 1 && filtered.every(c => c.id === govs[0]!.id || c.governorateId === govs[0]!.id)) {
    return govs;
  }

  return filtered;
}

/** Exact alias resolution only. Free text never resolves to a street or neighbourhood; those arrive as explicit locationIds. */
export class SearchResolver {
  constructor(private readonly executor: SearchExecutor) {}

  /** An institution abbreviation can deliberately identify several campuses. */
  async resolveCampusAliases(input: string): Promise<ResolvedCampus[]> {
    return searchRows<ResolvedCampus>(
      this.executor,
      sql`
      SELECT DISTINCT u.id,u.slug,concat_ws(' — ',i.short_name,u.name) AS "nameEn",
        concat_ws(' — ',i.name_ar,u.name_ar) AS "nameAr",u.city
      FROM search_aliases a JOIN universities u ON u.id=a.campus_id JOIN institutions i ON i.id=u.institution_id
      WHERE a.normalized=search_normalize(${input}) AND u.active AND i.active
        AND lower(i.slug)<>'lu' AND lower(u.slug) NOT IN ('lu','lu-fanar')
        AND lower(i.name) NOT LIKE '%lebanese university%' AND lower(u.name) NOT LIKE '%lebanese university%'
      ORDER BY u.slug
    `,
    );
  }

  private async resolveById(id: string): Promise<ResolvedLocation | null> {
    const [row] = await searchRows<ResolvedLocation>(
      this.executor,
      sql`
        SELECT l.id, l.kind, l.slug, l.name_en AS "nameEn", l.name_ar AS "nameAr",
          l.district_en AS "contextEn", l.district_ar AS "contextAr",
          l.parent_city_id AS "parentCityId", l.district_id AS "districtId", l.governorate_id AS "governorateId",
          l.lat, l.lng,
          ${canonicalAreasExpr} AS "canonicalAreas"
        FROM search_locations l
        WHERE l.id = ${id} AND l.active AND l.kind IN ('governorate', 'district', 'city', 'area', 'locality', 'neighborhood')
        LIMIT 1
      `,
    );
    return row ? normalizeLoc(row) : null;
  }

  async resolveLocationIds(ids: string[], expectedKind: 'governorate' | 'district'): Promise<ResolvedLocation[]> {
    if (!ids.length) return [];
    const rows = await searchRows<ResolvedLocation>(
      this.executor,
      sql`
        SELECT l.id, l.kind, l.slug, l.name_en AS "nameEn", l.name_ar AS "nameAr",
          coalesce(l.governorate_en, l.district_en) AS "contextEn",
          coalesce(l.governorate_ar, l.district_ar) AS "contextAr",
          l.parent_city_id AS "parentCityId", l.district_id AS "districtId", l.governorate_id AS "governorateId",
          l.lat, l.lng,
          ${canonicalAreasExpr} AS "canonicalAreas"
        FROM search_locations l
        WHERE l.id IN (${sql.join(ids.map(id => sql`${id}`), sql`,`)})
          AND l.active AND l.kind = ${expectedKind}
        ORDER BY l.id
      `,
    );
    const byId = new Map(rows.map(r => [r.id, normalizeLoc(r)]));
    const unknown = ids.filter(id => !byId.has(id)).map(input => ({ input, candidates: [] as ResolvedLocation[] }));
    if (unknown.length) {
      throw new SearchResolutionError('UNKNOWN_SEARCH_AREA', `Unknown ${expectedKind}(s)`, unknown);
    }
    return ids.map(id => byId.get(id)!);
  }

  private async matches(
    phrases: string[],
    mode?: 'container' | 'selectable',
    container?: ResolvedLocation,
  ): Promise<AliasLocation[]> {
    if (!phrases.length) return [];
    const kindFilter =
      mode === 'container'
        ? sql`AND l.kind IN ('governorate', 'district', 'city')`
        : mode === 'selectable'
          ? sql`AND l.selectable AND l.kind IN ('area', 'locality', 'neighborhood') AND l.canonical_area IS NOT NULL`
          : sql`AND l.kind IN ('governorate', 'district', 'city', 'area', 'locality', 'neighborhood')`;

    const containerFilter = !container
      ? sql``
      : container.kind === 'city'
        ? sql`AND (l.parent_city_id = ${container.id} OR l.id = ${container.id})`
        : container.kind === 'district'
          ? sql`AND (l.district_id = ${container.id} OR l.id = ${container.id})`
          : container.kind === 'governorate'
            ? sql`AND (l.governorate_id = ${container.id} OR l.id = ${container.id})`
            : sql``;

    return searchRows<AliasLocation>(
      this.executor,
      sql`
      SELECT DISTINCT a.normalized AS matched, l.id, l.kind, l.slug, l.name_en AS "nameEn", l.name_ar AS "nameAr",
        l.district_en AS "contextEn", l.district_ar AS "contextAr",
        l.parent_city_id AS "parentCityId", l.district_id AS "districtId", l.governorate_id AS "governorateId",
        l.lat, l.lng,
        ${canonicalAreasExpr} AS "canonicalAreas"
      FROM search_aliases a
      JOIN search_locations l ON l.id = a.location_id
      LEFT JOIN search_locations parent ON parent.id = l.parent_city_id
      WHERE a.normalized IN (${sql.join(phrases.map(p => sql`${p}`), sql`,`)})
        AND l.active
        AND (l.kind <> 'area' OR l.parent_city_id IS NULL OR parent.active)
        ${kindFilter}
        ${containerFilter}
      ORDER BY l.id
    `,
    );
  }

  async resolveCity(input: string): Promise<ResolvedLocation> {
    const trimmed = input.trim();
    if (/^(gov|dist|city):[a-z0-9-]+$/.test(trimmed)) {
      const direct = await this.resolveById(trimmed);
      if (direct && CONTAINER_KINDS.has(direct.kind)) return direct;
      throw new SearchResolutionError('UNKNOWN_SEARCH_CITY', 'Unknown city', [{ input, candidates: [] }]);
    }
    const normalized = await normalizeSearch(this.executor, trimmed);
    const raw = uniqueLocations(await this.matches([normalized], 'container'));
    const candidates = collapseHierarchyOverlaps(raw);
    if (!candidates.length) throw new SearchResolutionError('UNKNOWN_SEARCH_CITY', 'Unknown city', [{ input, candidates }]);
    if (candidates.length > 1) {
      throw new SearchResolutionError('AMBIGUOUS_SEARCH_LOCATION', 'City alias is ambiguous', [{ input, candidates }]);
    }
    return candidates[0]!;
  }

  async resolveAreaFilters(
    inputs: string[],
    container?: ResolvedLocation | string,
  ): Promise<{ canonicalAreas: string[]; locations: ResolvedLocation[] }> {
    if (!inputs.length) return { canonicalAreas: [], locations: [] };
    const containerLoc =
      typeof container === 'string'
        ? ((await this.resolveById(container)) ?? undefined)
        : container;

    const normalized = await searchRows<{ input: string; normalized: string }>(
      this.executor,
      sql`SELECT input, search_normalize(input) AS normalized FROM unnest(${sql.param(inputs)}::text[]) input`,
    );

    const exactRows = await searchRows<ResolvedLocation & { lowerCanonical: string }>(
      this.executor,
      sql`
        SELECT lower(l.canonical_area) AS "lowerCanonical", l.id, l.kind, l.slug, l.name_en AS "nameEn", l.name_ar AS "nameAr",
          l.district_en AS "contextEn", l.district_ar AS "contextAr",
          l.parent_city_id AS "parentCityId", l.district_id AS "districtId", l.governorate_id AS "governorateId",
          l.lat, l.lng,
          ARRAY[l.canonical_area] AS "canonicalAreas"
        FROM search_locations l
        LEFT JOIN search_locations parent ON parent.id = l.parent_city_id
        WHERE l.active AND l.selectable AND l.canonical_area IS NOT NULL
          AND (l.kind <> 'area' OR l.parent_city_id IS NULL OR parent.active)
          AND lower(l.canonical_area) IN (${sql.join(inputs.map(i => sql`${i.trim().toLowerCase()}`), sql`,`)})
      `,
    );
    const exactByLower = new Map(exactRows.map(({ lowerCanonical, ...loc }) => [lowerCanonical, normalizeLoc(loc)]));

    const remainingNorms = normalized
      .filter(r => !exactByLower.has(r.input.trim().toLowerCase()))
      .map(r => r.normalized);
    const aliasMatches = remainingNorms.length
      ? await this.matches(remainingNorms, 'selectable', containerLoc)
      : [];

    const locations: ResolvedLocation[] = [];
    const unknown: { input: string; candidates: ResolvedLocation[] }[] = [];

    for (const row of normalized) {
      const exact = exactByLower.get(row.input.trim().toLowerCase());
      if (exact) {
        if (
          !containerLoc ||
          (containerLoc.kind === 'city' && exact.parentCityId === containerLoc.id) ||
          (containerLoc.kind === 'district' && exact.districtId === containerLoc.id) ||
          (containerLoc.kind === 'governorate' && exact.governorateId === containerLoc.id)
        ) {
          locations.push(exact);
          continue;
        }
      }
      let candidates = uniqueLocations(aliasMatches.filter(m => m.matched === row.normalized));
      if (candidates.length > 1) {
        const exactName = candidates.filter(c => c.nameEn.toLowerCase() === row.input.trim().toLowerCase());
        if (exactName.length === 1) candidates = exactName;
        else {
          const legacy = candidates.filter(c => c.kind === 'area');
          if (legacy.length === 1) candidates = legacy;
        }
      }
      if (!candidates.length) unknown.push({ input: row.input, candidates });
      else if (candidates.length > 1) {
        throw new SearchResolutionError('AMBIGUOUS_SEARCH_LOCATION', 'Area alias is ambiguous', [{ input: row.input, candidates }]);
      } else {
        locations.push(candidates[0]!);
      }
    }
    if (unknown.length) throw new SearchResolutionError('UNKNOWN_SEARCH_AREA', 'Unknown area(s)', unknown);
    return {
      canonicalAreas: [...new Set(locations.flatMap(l => l.canonicalAreas))],
      locations: [...new Map(locations.map(l => [l.id, l])).values()],
    };
  }

  async resolveQuery(input: string): Promise<ResolvedSearchQuery> {
    if ([...input].length > 128) throw new SearchResolutionError('INVALID_SEARCH_QUERY', 'Search query is too long', []);
    const normalizedQuery = await normalizeSearch(this.executor, input);
    const tokens = normalizedQuery.split(' ').filter(Boolean);
    if (tokens.length > 24) throw new SearchResolutionError('INVALID_SEARCH_QUERY', 'Search query is too long', []);
    const phrases = searchPhrases(normalizedQuery);
    const matches = await this.matches([...new Set(phrases.map(p => p.text))]);
    const used = new Set<number>();
    const locations: ResolvedLocation[] = [];

    for (const phrase of phrases) {
      if (Array.from({ length: phrase.end - phrase.start }, (_, i) => phrase.start + i).some(i => used.has(i))) continue;
      let candidates = uniqueLocations(matches.filter(row => row.matched === phrase.text));
      candidates = collapseHierarchyOverlaps(candidates);
      if (!candidates.length) continue;
      if (candidates.length > 1) {
        const legacy = candidates.filter(c => c.kind === 'area' || c.kind === 'city');
        if (legacy.length === 1) {
          candidates = legacy;
        } else {
          throw new SearchResolutionError('AMBIGUOUS_SEARCH_LOCATION', 'Location alias is ambiguous', [
            { input: phrase.text, candidates },
          ]);
        }
      }
      locations.push(candidates[0]!);
      for (let i = phrase.start; i < phrase.end; i++) used.add(i);
    }

    const containers = locations.filter(l => CONTAINER_KINDS.has(l.kind));
    const selectables = locations.filter(l => SELECTABLE_KINDS.has(l.kind));
    const containerAreas = containers.length ? [...new Set(containers.flatMap(l => l.canonicalAreas))] : null;
    const areaKeys = selectables.length ? [...new Set(selectables.flatMap(l => l.canonicalAreas))] : null;
    return {
      normalizedQuery,
      remainingQuery: tokens.filter((_, i) => !used.has(i)).join(' '),
      locations: [...new Map(locations.map(l => [l.id, l])).values()],
      canonicalAreas: intersect(containerAreas, areaKeys),
    };
  }

  async resolveCanonicalRedirect(id: string, kind: 'street' | 'hood'): Promise<ResolvedLocation | null> {
    if (kind !== 'hood') return null;
    const [row] = await searchRows<{ canonicalId: string | null }>(
      this.executor,
      sql`SELECT to_jsonb(l)->>'canonical_location_id' AS "canonicalId" FROM search_locations l WHERE l.id = ${id} AND l.kind = 'hood' AND l.active LIMIT 1`,
    );
    if (!row?.canonicalId) return null;
    return this.resolveById(row.canonicalId);
  }

  async resolveNearLocation(id: string, kind: 'street' | 'hood'): Promise<NearbyLocation | null> {
    const [row] = await searchRows<NearbyLocation>(
      this.executor,
      sql`
      SELECT l.id,l.kind,json_build_object('en',l.name_en,'ar',l.name_ar) AS label,
        ${nearbyContext} AS context,
        area.id AS "parentAreaId",area.canonical_area AS "canonicalArea",
        json_build_object('en',area.name_en,'ar',area.name_ar) AS "parentLabel",area.radius_m AS "radiusMeters"
      FROM search_locations l JOIN search_locations area ON area.id=l.parent_area_id
      JOIN search_locations city ON city.id=l.parent_city_id
      WHERE l.id=${id} AND l.kind=${kind} AND l.active AND area.active AND city.active`,
    );
    return row ?? null;
  }

  async resolveBrowse(input: {
    q?: string;
    areas?: string[];
    city?: string;
    governorates?: string[];
    districts?: string[];
  }): Promise<ResolvedSearchQuery> {
    const city = input.city ? await this.resolveCity(input.city) : null;
    const govs = input.governorates?.length ? await this.resolveLocationIds(input.governorates, 'governorate') : [];
    const dists = input.districts?.length ? await this.resolveLocationIds(input.districts, 'district') : [];
    const hasRegionFilter = govs.length > 0 || dists.length > 0;
    const areas = input.areas?.length
      ? await this.resolveAreaFilters(input.areas, hasRegionFilter ? undefined : (city ?? undefined))
      : null;
    const query = await this.resolveQuery(input.q ?? '');

    // Multi-select location filters (governorates ∪ districts ∪ areas) union cleanly.
    const filterUnion = unionAreas([
      govs.length ? [...new Set(govs.flatMap(g => g.canonicalAreas))] : null,
      dists.length ? [...new Set(dists.flatMap(d => d.canonicalAreas))] : null,
      areas ? areas.canonicalAreas : null,
    ]);

    const combined = intersect(intersect(city?.canonicalAreas ?? null, filterUnion), query.canonicalAreas);
    const locations = [
      ...new Map(
        [
          ...(city ? [city] : []),
          ...govs,
          ...dists,
          ...(areas?.locations ?? []),
          ...query.locations,
        ].map(l => [l.id, l]),
      ).values(),
    ];
    return {
      ...query,
      canonicalAreas: combined,
      locations,
    };
  }
}
