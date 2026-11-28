import { sql } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { searchEntities, publicUnits, toSuggestion, type Entity } from './search-entities.js';
import { normalizeSearch } from './search-normalization.js';
import { searchRows, type SearchExecutor } from './search-db.js';
import type {
  LocationTreeDistrict,
  LocationTreeGovernorate,
  LocationTreePlace,
  LocationTreeResponse,
  SearchAreaOption,
  SearchLocationOption,
  SearchLocationsPage,
  SearchLocationsQuery,
  SearchSuggestResult,
} from './search.schemas.js';

type SearchDatabase = SearchExecutor & { transaction<T>(fn: (tx: SearchExecutor) => Promise<T>): Promise<T> };
type CacheEntry = { revision: string; expiresAt: number; value: SearchSuggestResult };
type AreasCacheEntry = { revision: string; value: SearchAreaOption[] };
type TreeCacheEntry = { revision: string; expiresAt: number; value: LocationTreeResponse };

type AreaCatalogRow = {
  id: string;
  slug: string;
  canonicalArea: string;
  labelEn: string;
  labelAr: string;
  cityEn: string;
  cityAr: string;
  districtEn: string;
  districtAr: string;
  contextEn: string;
  contextAr: string;
  lat: number | null;
  lng: number | null;
  aliases: string[] | null;
};

type PickerLocationRow = {
  id: string;
  slug: string;
  kind: 'governorate' | 'district' | 'area' | 'locality' | 'neighborhood';
  canonicalArea: string | null;
  labelEn: string;
  labelAr: string;
  cityEn: string | null;
  cityAr: string | null;
  districtEn: string;
  districtAr: string;
  governorateEn: string | null;
  governorateAr: string | null;
  lat: number | null;
  lng: number | null;
  listingCount?: number;
  total?: number;
};

function toLocationOption(row: PickerLocationRow): SearchLocationOption {
  if (row.kind === 'governorate') {
    return {
      id: row.id,
      slug: row.slug,
      kind: 'governorate',
      canonicalArea: row.labelEn,
      label: { en: row.labelEn, ar: row.labelAr },
      secondaryLabel: { en: 'Governorate', ar: 'محافظة' },
      secondaryKind: 'country',
      city: null,
      district: { en: row.labelEn, ar: row.labelAr },
      governorate: { en: row.labelEn, ar: row.labelAr },
      context: { en: 'Lebanon', ar: 'لبنان' },
      center: row.lat != null && row.lng != null ? { lat: Number(row.lat), lng: Number(row.lng) } : null,
      ...(row.listingCount != null ? { listingCount: Number(row.listingCount) } : {}),
    };
  }
  if (row.kind === 'district') {
    const govEn = row.governorateEn || 'Lebanon';
    const govAr = row.governorateAr || 'لبنان';
    return {
      id: row.id,
      slug: row.slug,
      kind: 'district',
      canonicalArea: row.labelEn,
      label: { en: row.labelEn, ar: row.labelAr },
      secondaryLabel: { en: govEn, ar: govAr },
      secondaryKind: 'governorate',
      city: null,
      district: { en: row.labelEn, ar: row.labelAr },
      governorate: { en: govEn, ar: govAr },
      context: { en: govEn, ar: govAr },
      center: row.lat != null && row.lng != null ? { lat: Number(row.lat), lng: Number(row.lng) } : null,
      ...(row.listingCount != null ? { listingCount: Number(row.listingCount) } : {}),
    };
  }

  const isNeighborhood = Boolean(row.cityEn && row.cityEn !== row.labelEn);
  const secondaryKind: 'city' | 'district' = isNeighborhood ? 'city' : 'district';
  const secondaryLabel = isNeighborhood
    ? { en: row.cityEn!, ar: row.cityAr ?? row.districtAr }
    : { en: row.districtEn, ar: row.districtAr };
  const contextEn =
    isNeighborhood && row.cityEn !== row.districtEn
      ? `${row.cityEn}, ${row.districtEn}`
      : row.governorateEn && row.governorateEn !== row.districtEn
        ? `${row.districtEn}, ${row.governorateEn}`
        : row.districtEn;
  const contextAr =
    isNeighborhood && row.cityAr && row.cityAr !== row.districtAr
      ? `${row.cityAr}، ${row.districtAr}`
      : row.governorateAr && row.governorateAr !== row.districtAr
        ? `${row.districtAr}، ${row.governorateAr}`
        : row.districtAr;
  return {
    id: row.id,
    slug: row.slug,
    kind: row.kind,
    canonicalArea: row.canonicalArea!,
    label: { en: row.labelEn, ar: row.labelAr },
    secondaryLabel,
    secondaryKind,
    city: row.cityEn ? { en: row.cityEn, ar: row.cityAr ?? row.cityEn } : null,
    district: { en: row.districtEn, ar: row.districtAr },
    governorate: row.governorateEn ? { en: row.governorateEn, ar: row.governorateAr ?? row.governorateEn } : null,
    context: { en: contextEn, ar: contextAr },
    center: row.lat != null && row.lng != null ? { lat: Number(row.lat), lng: Number(row.lng) } : null,
    ...(row.listingCount != null ? { listingCount: Number(row.listingCount) } : {}),
  };
}

export class SearchService {
  private readonly cache = new Map<string, CacheEntry>();
  private areasCache: AreasCacheEntry | null = null;
  private treeCache: TreeCacheEntry | null = null;
  constructor(private readonly database: SearchDatabase = db) {}

  /** Backward-compatible alias for GET /api/search/areas, now backed by the unified selectable gazetteer. */
  async listAreas(): Promise<SearchAreaOption[]> {
    const [state] = await searchRows<{ revision: string }>(
      this.database,
      sql`SELECT revision::text FROM search_catalog_state WHERE singleton`,
    );
    const revision = state?.revision ?? '0';
    if (this.areasCache && this.areasCache.revision === revision) {
      return structuredClone(this.areasCache.value);
    }
    const rows = await searchRows<AreaCatalogRow>(
      this.database,
      sql`
      SELECT l.id, l.slug::text AS slug, l.canonical_area::text AS "canonicalArea",
        l.name_en AS "labelEn", l.name_ar AS "labelAr",
        coalesce(parent.name_en, dist.name_en, l.district_en) AS "cityEn",
        coalesce(parent.name_ar, dist.name_ar, l.district_ar) AS "cityAr",
        coalesce(dist.name_en, l.district_en) AS "districtEn",
        coalesce(dist.name_ar, l.district_ar) AS "districtAr",
        CASE WHEN parent.name_en IS NOT NULL AND parent.name_en <> l.district_en THEN parent.name_en || ', ' || l.district_en ELSE l.district_en END AS "contextEn",
        CASE WHEN parent.name_ar IS NOT NULL AND parent.name_ar <> l.district_ar THEN parent.name_ar || '، ' || l.district_ar ELSE l.district_ar END AS "contextAr",
        l.lat, l.lng,
        COALESCE(ARRAY(SELECT DISTINCT a.alias FROM search_aliases a WHERE a.location_id = l.id), ARRAY[]::text[]) AS aliases
      FROM search_locations l
      LEFT JOIN search_locations parent ON parent.id = l.parent_city_id AND parent.active
      LEFT JOIN search_locations dist ON dist.id = l.district_id AND dist.active
      WHERE l.active AND l.selectable AND l.canonical_area IS NOT NULL
      ORDER BY lower(l.name_en) ASC, l.name_en ASC`,
    );
    const value: SearchAreaOption[] = rows.map(row => ({
      id: row.id,
      slug: row.slug,
      canonicalArea: row.canonicalArea,
      label: { en: row.labelEn, ar: row.labelAr },
      city: { en: row.cityEn, ar: row.cityAr },
      district: { en: row.districtEn, ar: row.districtAr },
      context: { en: row.contextEn, ar: row.contextAr },
      center: row.lat != null && row.lng != null ? { lat: Number(row.lat), lng: Number(row.lng) } : null,
      aliases: Array.isArray(row.aliases) ? row.aliases : [],
    }));
    this.areasCache = { revision, value };
    return structuredClone(value);
  }

  /**
   * Drill-down hierarchy for the search page area filter (GET /api/search/locations/tree):
   * - Top level: 8 governorates, Beirut first, then remaining 7 A–Z, with live active listing counts.
   * - Beirut skips districts and goes straight to its neighborhoods A–Z (+ popular Beirut hubs).
   * - Other governorates list their districts A–Z with live active listing counts.
   */
  async locationTree(): Promise<LocationTreeResponse> {
    const [state] = await searchRows<{ revision: string }>(
      this.database,
      sql`SELECT revision::text FROM search_catalog_state WHERE singleton`,
    );
    const revision = state?.revision ?? '0';
    const now = Date.now();
    if (this.treeCache && this.treeCache.revision === revision && this.treeCache.expiresAt > now) {
      return structuredClone(this.treeCache.value);
    }

    type GovRow = {
      id: string; slug: string; nameEn: string; nameAr: string;
      listingCount: number; placeCount: number;
    };
    type DistRow = {
      id: string; slug: string; governorateId: string; nameEn: string; nameAr: string;
      listingCount: number; placeCount: number;
    };
    type BeirutPlaceRow = {
      id: string; slug: string; kind: 'area' | 'locality' | 'neighborhood';
      canonicalArea: string; nameEn: string; nameAr: string;
      lat: number | null; lng: number | null; listingCount: number;
    };

    const [govRows, distRows, beirutRows, totalRow] = await Promise.all([
      searchRows<GovRow>(
        this.database,
        sql`
          WITH live AS (${publicUnits}),
          counts AS (SELECT area, count(*)::int AS cnt FROM live GROUP BY area)
          SELECT g.id, g.slug::text AS slug, g.name_en AS "nameEn", g.name_ar AS "nameAr",
            COALESCE(sum(c.cnt), 0)::int AS "listingCount",
            count(child.id)::int AS "placeCount"
          FROM search_locations g
          LEFT JOIN search_locations child
            ON child.governorate_id = g.id AND child.active AND child.selectable AND child.canonical_area IS NOT NULL
          LEFT JOIN counts c ON c.area = child.canonical_area
          WHERE g.active AND g.kind = 'governorate'
          GROUP BY g.id, g.slug, g.name_en, g.name_ar
          ORDER BY CASE WHEN g.id = 'gov:beirut' THEN 0 ELSE 1 END, lower(g.name_en) ASC
        `,
      ),
      searchRows<DistRow>(
        this.database,
        sql`
          WITH live AS (${publicUnits}),
          counts AS (SELECT area, count(*)::int AS cnt FROM live GROUP BY area)
          SELECT d.id, d.slug::text AS slug, d.governorate_id AS "governorateId",
            d.name_en AS "nameEn", d.name_ar AS "nameAr",
            COALESCE(sum(c.cnt), 0)::int AS "listingCount",
            count(child.id)::int AS "placeCount"
          FROM search_locations d
          LEFT JOIN search_locations child
            ON child.district_id = d.id AND child.active AND child.selectable AND child.canonical_area IS NOT NULL
          LEFT JOIN counts c ON c.area = child.canonical_area
          WHERE d.active AND d.kind = 'district' AND d.governorate_id IS NOT NULL AND d.governorate_id <> 'gov:beirut'
          GROUP BY d.id, d.slug, d.governorate_id, d.name_en, d.name_ar
          ORDER BY lower(d.name_en) ASC
        `,
      ),
      searchRows<BeirutPlaceRow>(
        this.database,
        sql`
          WITH live AS (${publicUnits}),
          counts AS (SELECT area, count(*)::int AS cnt FROM live GROUP BY area)
          SELECT l.id, l.slug::text AS slug, l.kind::text AS kind, l.canonical_area::text AS "canonicalArea",
            l.name_en AS "nameEn", l.name_ar AS "nameAr", l.lat, l.lng,
            COALESCE(c.cnt, 0)::int AS "listingCount"
          FROM search_locations l
          LEFT JOIN counts c ON c.area = l.canonical_area
          WHERE l.active AND l.selectable AND l.canonical_area IS NOT NULL AND l.governorate_id = 'gov:beirut'
          ORDER BY lower(l.name_en) ASC, l.name_en ASC
        `,
      ),
      searchRows<{ total: number }>(this.database, sql`SELECT count(*)::int AS total FROM (${publicUnits}) u`),
    ]);

    const distsByGov = new Map<string, LocationTreeDistrict[]>();
    for (const d of distRows) {
      const list = distsByGov.get(d.governorateId) ?? [];
      list.push({
        id: d.id,
        slug: d.slug,
        governorateId: d.governorateId,
        label: { en: d.nameEn, ar: d.nameAr },
        listingCount: Number(d.listingCount),
        placeCount: Number(d.placeCount),
      });
      distsByGov.set(d.governorateId, list);
    }

    const beirutPlaces: LocationTreePlace[] = beirutRows.map(r => ({
      id: r.id,
      slug: r.slug,
      kind: r.kind,
      canonicalArea: r.canonicalArea,
      label: { en: r.nameEn, ar: r.nameAr },
      secondaryLabel: { en: 'Beirut', ar: 'بيروت' },
      listingCount: Number(r.listingCount),
      popular: Number(r.listingCount) > 0 || r.kind === 'area',
      center: r.lat != null && r.lng != null ? { lat: Number(r.lat), lng: Number(r.lng) } : null,
    }));

    const popularBeirut = [...beirutPlaces]
      .filter(p => p.popular)
      .sort((a, b) => b.listingCount - a.listingCount || a.label.en.localeCompare(b.label.en))
      .slice(0, 10);

    const governorates: LocationTreeGovernorate[] = govRows.map(g => {
      const isBeirut = g.id === 'gov:beirut';
      return {
        id: g.id,
        slug: g.slug,
        label: { en: g.nameEn, ar: g.nameAr },
        isBeirut,
        listingCount: Number(g.listingCount),
        placeCount: Number(g.placeCount),
        districts: isBeirut ? [] : (distsByGov.get(g.id) ?? []),
        neighborhoods: isBeirut ? beirutPlaces : [],
        popularNeighborhoods: isBeirut ? popularBeirut : [],
      };
    });

    const value: LocationTreeResponse = {
      governorates,
      totalActiveListings: Number(totalRow[0]?.total ?? 0),
    };
    this.treeCache = { revision, expiresAt: now + 60_000, value };
    return structuredClone(value);
  }

  /**
   * Unified gazetteer locations API (GET /api/search/locations):
   * - scope='picker' (wizard + admin listing edit): selectable places only, sorted A–Z, server-assisted search
   * - scope='filter' (search page drill-down & search):
   *   - with districtId: returns popular (active listings or student hubs, max 10) + all towns A–Z with listing counts
   *   - with q: searches all 1,585 places + 26 districts + 8 governorates via search_normalize + search_aliases + pg_trgm,
   *     including live listing counts and never hiding 0-listing places.
   */
  async listLocations(params: SearchLocationsQuery): Promise<SearchLocationsPage> {
    if (params.canonicalArea) {
      const target = params.canonicalArea.trim().toLowerCase();
      const rows = await searchRows<PickerLocationRow>(
        this.database,
        sql`
          SELECT l.id, l.slug::text AS slug, l.kind::text AS kind, l.canonical_area::text AS "canonicalArea",
            l.name_en AS "labelEn", l.name_ar AS "labelAr",
            parent.name_en AS "cityEn", parent.name_ar AS "cityAr",
            coalesce(dist.name_en, l.district_en) AS "districtEn",
            coalesce(dist.name_ar, l.district_ar) AS "districtAr",
            l.governorate_en AS "governorateEn", l.governorate_ar AS "governorateAr",
            l.lat, l.lng
          FROM search_locations l
          LEFT JOIN search_locations parent ON parent.id = l.parent_city_id AND parent.active
          LEFT JOIN search_locations dist ON dist.id = l.district_id AND dist.active
          WHERE l.active AND l.selectable AND l.canonical_area IS NOT NULL
            AND lower(l.canonical_area) = ${target}
          LIMIT 1
        `,
      );
      const items = rows.map(toLocationOption);
      return { items, total: items.length, hasMore: false, nextOffset: null, query: '', normalizedQuery: '' };
    }

    // Drill-down: all selectable towns inside a specific district (with popular group + listing counts)
    if (params.scope === 'filter' && params.districtId) {
      const rows = await searchRows<PickerLocationRow>(
        this.database,
        sql`
          WITH live AS (${publicUnits}),
          counts AS (SELECT area, count(*)::int AS cnt FROM live GROUP BY area)
          SELECT l.id, l.slug::text AS slug, l.kind::text AS kind, l.canonical_area::text AS "canonicalArea",
            l.name_en AS "labelEn", l.name_ar AS "labelAr",
            parent.name_en AS "cityEn", parent.name_ar AS "cityAr",
            coalesce(dist.name_en, l.district_en) AS "districtEn",
            coalesce(dist.name_ar, l.district_ar) AS "districtAr",
            l.governorate_en AS "governorateEn", l.governorate_ar AS "governorateAr",
            l.lat, l.lng,
            COALESCE(c.cnt, 0)::int AS "listingCount"
          FROM search_locations l
          LEFT JOIN search_locations parent ON parent.id = l.parent_city_id AND parent.active
          LEFT JOIN search_locations dist ON dist.id = l.district_id AND dist.active
          LEFT JOIN counts c ON c.area = l.canonical_area
          WHERE l.active AND l.selectable AND l.canonical_area IS NOT NULL
            AND l.district_id = ${params.districtId}
          ORDER BY lower(l.name_en) ASC, l.name_en ASC
        `,
      );
      const all = rows.map(toLocationOption);
      const popular = [...all]
        .filter(item => (item.listingCount ?? 0) > 0 || item.kind === 'area' || item.kind === 'neighborhood')
        .sort((a, b) => (b.listingCount ?? 0) - (a.listingCount ?? 0) || a.label.en.localeCompare(b.label.en))
        .slice(0, 10);
      return {
        items: all,
        popular,
        total: all.length,
        hasMore: false,
        nextOffset: null,
        query: '',
        normalizedQuery: '',
      };
    }

    const normalized = await normalizeSearch(this.database, params.q);

    if (!normalized) {
      const rows = await searchRows<PickerLocationRow>(
        this.database,
        sql`
          SELECT l.id, l.slug::text AS slug, l.kind::text AS kind, l.canonical_area::text AS "canonicalArea",
            l.name_en AS "labelEn", l.name_ar AS "labelAr",
            parent.name_en AS "cityEn", parent.name_ar AS "cityAr",
            coalesce(dist.name_en, l.district_en) AS "districtEn",
            coalesce(dist.name_ar, l.district_ar) AS "districtAr",
            l.governorate_en AS "governorateEn", l.governorate_ar AS "governorateAr",
            l.lat, l.lng,
            count(*) OVER()::int AS total
          FROM search_locations l
          LEFT JOIN search_locations parent ON parent.id = l.parent_city_id AND parent.active
          LEFT JOIN search_locations dist ON dist.id = l.district_id AND dist.active
          WHERE l.active AND l.selectable AND l.canonical_area IS NOT NULL
          ORDER BY lower(l.name_en) ASC, l.name_en ASC
          LIMIT ${params.limit} OFFSET ${params.offset}
        `,
      );
      const total = rows.length > 0 ? Number(rows[0]!.total ?? rows.length) : 0;
      const items = rows.map(toLocationOption);
      const nextOffset = params.offset + items.length < total ? params.offset + items.length : null;
      return { items, total, hasMore: nextOffset !== null, nextOffset, query: params.q, normalizedQuery: normalized };
    }

    const isFilterScope = params.scope === 'filter';
    const rows = await this.database.transaction(async tx => {
      await tx.execute(sql`SET LOCAL pg_trgm.similarity_threshold = 0.25`);
      await tx.execute(sql`SET LOCAL pg_trgm.word_similarity_threshold = 0.6`);
      const prefix = normalized.replace(/[\\%_]/g, ch => `\\${ch}`) + '%';
      const wordPrefix = '% ' + prefix;
      const typedLength = [...normalized].length;
      const aliasMatch = sql`(a.normalized = ${normalized} OR a.normalized LIKE ${prefix} OR a.normalized LIKE ${wordPrefix}
        ${typedLength >= 3 ? sql`OR a.normalized % ${normalized} OR a.normalized %> ${normalized}` : sql``})`;

      if (isFilterScope) {
        // Search all 1,585 places + 26 districts (except dist:beirut) + 8 governorates, with live listing counts.
        return searchRows<PickerLocationRow>(
          tx,
          sql`
            WITH live AS (${publicUnits}),
            area_counts AS (SELECT area, count(*)::int AS cnt FROM live GROUP BY area),
            alias_hits AS (
              SELECT a.location_id AS id,
                min(CASE
                  WHEN a.normalized = ${normalized} THEN 0
                  WHEN a.normalized LIKE ${prefix} OR a.normalized LIKE ${wordPrefix} THEN 1
                  ELSE 2
                END) AS tier,
                max(CASE
                  WHEN a.normalized = ${normalized} THEN 1.0
                  WHEN a.normalized LIKE ${prefix} THEN 0.95
                  WHEN a.normalized LIKE ${wordPrefix} THEN 0.9
                  ELSE greatest(similarity(a.normalized, ${normalized}), word_similarity(${normalized}, a.normalized))
                END) AS score
              FROM search_aliases a
              JOIN search_locations sl ON sl.id = a.location_id
              WHERE a.location_id IS NOT NULL
                AND sl.active
                AND sl.id NOT IN ('dist:beirut', 'dist:akkar')
                AND (
                  (sl.selectable AND sl.canonical_area IS NOT NULL)
                  OR sl.kind IN ('governorate', 'district')
                )
                AND ${aliasMatch}
              GROUP BY a.location_id
            )
            SELECT l.id, l.slug::text AS slug, l.kind::text AS kind, l.canonical_area::text AS "canonicalArea",
              l.name_en AS "labelEn", l.name_ar AS "labelAr",
              parent.name_en AS "cityEn", parent.name_ar AS "cityAr",
              coalesce(dist.name_en, l.district_en) AS "districtEn",
              coalesce(dist.name_ar, l.district_ar) AS "districtAr",
              l.governorate_en AS "governorateEn", l.governorate_ar AS "governorateAr",
              l.lat, l.lng,
              CASE
                WHEN l.kind = 'governorate' THEN COALESCE((
                  SELECT sum(ac.cnt)::int FROM search_locations ch
                  JOIN area_counts ac ON ac.area = ch.canonical_area
                  WHERE ch.governorate_id = l.id AND ch.active AND ch.selectable
                ), 0)
                WHEN l.kind = 'district' THEN COALESCE((
                  SELECT sum(ac.cnt)::int FROM search_locations ch
                  JOIN area_counts ac ON ac.area = ch.canonical_area
                  WHERE ch.district_id = l.id AND ch.active AND ch.selectable
                ), 0)
                ELSE COALESCE((SELECT ac.cnt FROM area_counts ac WHERE ac.area = l.canonical_area), 0)
              END::int AS "listingCount",
              count(*) OVER()::int AS total
            FROM alias_hits c
            JOIN search_locations l ON l.id = c.id
            LEFT JOIN search_locations parent ON parent.id = l.parent_city_id AND parent.active
            LEFT JOIN search_locations dist ON dist.id = l.district_id AND dist.active
            ORDER BY
              c.tier ASC,
              CASE WHEN c.tier = 2 THEN c.score END DESC NULLS LAST,
              CASE l.kind WHEN 'area' THEN 0 WHEN 'neighborhood' THEN 1 WHEN 'district' THEN 2 WHEN 'governorate' THEN 2 ELSE 3 END ASC,
              lower(l.name_en) ASC,
              l.name_en ASC
            LIMIT ${params.limit} OFFSET ${params.offset}
          `,
        );
      }

      return searchRows<PickerLocationRow>(
        tx,
        sql`
          WITH alias_hits AS (
            SELECT a.location_id AS id,
              min(CASE
                WHEN a.normalized = ${normalized} THEN 0
                WHEN a.normalized LIKE ${prefix} OR a.normalized LIKE ${wordPrefix} THEN 1
                ELSE 2
              END) AS tier,
              max(CASE
                WHEN a.normalized = ${normalized} THEN 1.0
                WHEN a.normalized LIKE ${prefix} THEN 0.95
                WHEN a.normalized LIKE ${wordPrefix} THEN 0.9
                ELSE greatest(similarity(a.normalized, ${normalized}), word_similarity(${normalized}, a.normalized))
              END) AS score
            FROM search_aliases a
            JOIN search_locations sl ON sl.id = a.location_id
            WHERE a.location_id IS NOT NULL AND sl.active AND sl.selectable AND sl.canonical_area IS NOT NULL
              AND ${aliasMatch}
            GROUP BY a.location_id
          ),
          context_hits AS (
            SELECT l.id, 3 AS tier, 0.5 AS score
            FROM search_locations l
            LEFT JOIN search_locations parent ON parent.id = l.parent_city_id AND parent.active
            LEFT JOIN search_locations dist ON dist.id = l.district_id AND dist.active
            WHERE l.active AND l.selectable AND l.canonical_area IS NOT NULL
              AND l.id NOT IN (SELECT id FROM alias_hits)
              AND (
                search_normalize(coalesce(parent.name_en, '')) LIKE ${prefix}
                OR search_normalize(coalesce(parent.name_ar, '')) LIKE ${prefix}
                OR search_normalize(coalesce(dist.name_en, l.district_en)) LIKE ${prefix}
                OR search_normalize(coalesce(dist.name_ar, l.district_ar)) LIKE ${prefix}
              )
          ),
          combined AS (
            SELECT id, tier, score FROM alias_hits
            UNION ALL
            SELECT id, tier, score FROM context_hits
          )
          SELECT l.id, l.slug::text AS slug, l.kind::text AS kind, l.canonical_area::text AS "canonicalArea",
            l.name_en AS "labelEn", l.name_ar AS "labelAr",
            parent.name_en AS "cityEn", parent.name_ar AS "cityAr",
            coalesce(dist.name_en, l.district_en) AS "districtEn",
            coalesce(dist.name_ar, l.district_ar) AS "districtAr",
            l.governorate_en AS "governorateEn", l.governorate_ar AS "governorateAr",
            l.lat, l.lng,
            count(*) OVER()::int AS total
          FROM combined c
          JOIN search_locations l ON l.id = c.id
          LEFT JOIN search_locations parent ON parent.id = l.parent_city_id AND parent.active
          LEFT JOIN search_locations dist ON dist.id = l.district_id AND dist.active
          ORDER BY
            c.tier ASC,
            CASE WHEN c.tier = 2 THEN c.score END DESC NULLS LAST,
            CASE l.kind WHEN 'area' THEN 0 WHEN 'neighborhood' THEN 1 ELSE 2 END ASC,
            lower(l.name_en) ASC,
            l.name_en ASC
          LIMIT ${params.limit} OFFSET ${params.offset}
        `,
      );
    });

    const total = rows.length > 0 ? Number(rows[0]!.total ?? rows.length) : 0;
    const items = rows.map(toLocationOption);
    const nextOffset = params.offset + items.length < total ? params.offset + items.length : null;
    return { items, total, hasMore: nextOffset !== null, nextOffset, query: params.q, normalizedQuery: normalized };
  }

  /**
   * Pin auto-detect via PostGIS ST_Covers(boundary, point), falling back to nearest center within 3 km
   * for coastal / corniche points just outside a cadastral polygon.
   */
  async detectLocation(lat: number, lng: number): Promise<SearchLocationOption | null> {
    const pointExpr = sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography`;
    const [covered] = await searchRows<PickerLocationRow>(
      this.database,
      sql`
        SELECT l.id, l.slug::text AS slug, l.kind::text AS kind, l.canonical_area::text AS "canonicalArea",
          l.name_en AS "labelEn", l.name_ar AS "labelAr",
          parent.name_en AS "cityEn", parent.name_ar AS "cityAr",
          coalesce(dist.name_en, l.district_en) AS "districtEn",
          coalesce(dist.name_ar, l.district_ar) AS "districtAr",
          l.governorate_en AS "governorateEn", l.governorate_ar AS "governorateAr",
          l.lat, l.lng
        FROM search_locations l
        LEFT JOIN search_locations parent ON parent.id = l.parent_city_id AND parent.active
        LEFT JOIN search_locations dist ON dist.id = l.district_id AND dist.active
        WHERE l.active AND l.selectable AND l.canonical_area IS NOT NULL
          AND l.boundary IS NOT NULL
          AND ST_Covers(l.boundary, ${pointExpr})
        ORDER BY
          CASE l.kind WHEN 'area' THEN 0 WHEN 'neighborhood' THEN 1 ELSE 2 END ASC,
          ST_Area(l.boundary) ASC
        LIMIT 1
      `,
    );
    if (covered) return toLocationOption(covered);

    const [nearest] = await searchRows<PickerLocationRow>(
      this.database,
      sql`
        SELECT l.id, l.slug::text AS slug, l.kind::text AS kind, l.canonical_area::text AS "canonicalArea",
          l.name_en AS "labelEn", l.name_ar AS "labelAr",
          parent.name_en AS "cityEn", parent.name_ar AS "cityAr",
          coalesce(dist.name_en, l.district_en) AS "districtEn",
          coalesce(dist.name_ar, l.district_ar) AS "districtAr",
          l.governorate_en AS "governorateEn", l.governorate_ar AS "governorateAr",
          l.lat, l.lng
        FROM search_locations l
        LEFT JOIN search_locations parent ON parent.id = l.parent_city_id AND parent.active
        LEFT JOIN search_locations dist ON dist.id = l.district_id AND dist.active
        WHERE l.active AND l.selectable AND l.canonical_area IS NOT NULL
          AND l.center IS NOT NULL
          AND ST_DWithin(l.center, ${pointExpr}, 3000)
        ORDER BY ST_Distance(l.center, ${pointExpr}) ASC
        LIMIT 1
      `,
    );
    return nearest ? toLocationOption(nearest) : null;
  }

  async suggest(q: string, limit = 10): Promise<SearchSuggestResult> {
    const normalized = await normalizeSearch(this.database, q);
    const defaults = [...normalized].length < 2;
    const [state] = await searchRows<{ revision: string; expiryMs: number | null }>(
      this.database,
      sql`
      SELECT revision::text, (SELECT extract(epoch FROM (min(expires_at)-now()))*1000 FROM (${publicUnits}) u) AS "expiryMs"
      FROM search_catalog_state WHERE singleton`,
    );
    const key = defaults ? `defaults:${limit}` : `${normalized}:${limit}`;
    const now = Date.now();
    const cached = this.cache.get(key);
    if (cached && cached.revision === state!.revision && cached.expiresAt > now) {
      this.cache.delete(key);
      this.cache.set(key, cached);
      return { ...structuredClone(cached.value), query: q, normalizedQuery: normalized };
    }

    const rows = await this.database.transaction(async tx => {
      await tx.execute(sql`SET LOCAL pg_trgm.similarity_threshold=0.25`);
      await tx.execute(sql`SET LOCAL pg_trgm.word_similarity_threshold=0.6`);
      const prefix = normalized.replace(/[\\%_]/g, ch => `\\${ch}`) + '%';
      const wordPrefix = '% ' + prefix;
      const typedLength = [...normalized].length;
      const match = defaults
        ? sql`true`
        : sql`(a.normalized=${normalized} OR a.normalized LIKE ${prefix} OR a.normalized LIKE ${wordPrefix}
        ${typedLength >= 3 ? sql`OR a.normalized % ${normalized} OR a.normalized %> ${normalized}` : sql``})`;
      const matches = sql`matches AS (
          SELECT a.target_key,
            min(CASE WHEN a.normalized=${normalized} THEN 0 WHEN a.normalized LIKE ${prefix} OR a.normalized LIKE ${wordPrefix} THEN 1 ELSE 2 END) AS tier,
            max(CASE WHEN a.normalized=${normalized} OR a.normalized LIKE ${prefix} OR a.normalized LIKE ${wordPrefix} THEN 1
              ELSE greatest(similarity(a.normalized,${normalized}),word_similarity(${normalized},a.normalized)) END) AS score
          FROM search_aliases a WHERE ${match} GROUP BY a.target_key
        )`;
      if (defaults) {
        return searchRows<Entity>(
          tx,
          sql`${searchEntities('defaults')}, ${matches}
        SELECT e.* FROM entities e JOIN matches m ON m.target_key=e."targetKey"
        ORDER BY e.popularity DESC,e."labelEn",e."targetKey"`,
        );
      }
      const order = sql`bucket,tier,(CASE WHEN tier=2 THEN score END) DESC NULLS LAST,kind_rank,boosted DESC,popularity DESC,"labelEn","targetKey"`;
      return searchRows<Entity>(
        tx,
        sql`
        ${searchEntities('typed', sql`SELECT a.target_key FROM search_aliases a WHERE a.location_id IS NOT NULL AND ${match}`)}, ${matches},
        ranked AS (
          SELECT e.*, m.tier, m.score,
            CASE WHEN m.tier > 0 THEN 3
              WHEN e.type IN ('governorate','district','city','area','locality','neighborhood','hood','campus') THEN 0
              WHEN e.type = 'street' THEN 1
              ELSE 2 END AS bucket,
            CASE e.type
              WHEN 'city' THEN 0
              WHEN 'area' THEN 0
              WHEN 'neighborhood' THEN 0
              WHEN 'locality' THEN 1
              WHEN 'district' THEN 1
              WHEN 'governorate' THEN 1
              WHEN 'hood' THEN 1
              WHEN 'campus' THEN 2
              WHEN 'place' THEN 3
              WHEN 'street' THEN 4
              ELSE 2 END AS kind_rank,
            m.score + 0.05 * ln(1 + e.popularity) AS boosted
          FROM entities e JOIN matches m ON m.target_key = e."targetKey"
          WHERE (m.tier < 2 OR NOT (${normalized} ~ '^[a-z]{2,4}$' AND EXISTS (
            SELECT 1 FROM search_aliases known WHERE known.normalized = ${normalized} AND known.source = 'institution')))
            ${typedLength >= 3 ? sql`` : sql`AND e.type <> 'street'`}
        ), capped AS (SELECT r.*, row_number() OVER (PARTITION BY r.type ORDER BY ${order}) AS kind_position FROM ranked r)
        SELECT * FROM capped WHERE type <> 'street' OR kind_position <= 3
        ORDER BY ${order} LIMIT ${limit}
      `,
      );
    });

    const sectionLimit = Math.min(10, Math.max(6, limit));
    const majorAreas = [
      'hamra',
      'achrafieh',
      'gemmayzeh',
      'mar-mikhael',
      'verdun',
      'badaro',
      'jounieh',
      'dekwaneh',
      'byblos',
      'zahle',
    ];
    const areaRows = rows.filter(r => r.type === 'area' && (r.popularity > 0 || majorAreas.includes(r.slug ?? '')));
    areaRows.sort(
      (a, b) =>
        b.popularity - a.popularity ||
        (a.popularity > 0
          ? a.labelEn.localeCompare(b.labelEn)
          : majorAreas.indexOf(a.slug ?? '') - majorAreas.indexOf(b.slug ?? '')) ||
        a.labelEn.localeCompare(b.labelEn),
    );
    const value: SearchSuggestResult = {
      query: q,
      normalizedQuery: normalized,
      mode: defaults ? 'defaults' : 'results',
      minQueryLength: 2,
      results: defaults ? [] : rows.map(toSuggestion),
      sections: {
        topAreas: defaults
          ? (areaRows.slice(0, sectionLimit).map(toSuggestion) as SearchSuggestResult['sections']['topAreas'])
          : [],
        topCampuses: defaults
          ? (rows.filter(r => r.type === 'campus').slice(0, sectionLimit).map(toSuggestion) as SearchSuggestResult['sections']['topCampuses'])
          : [],
      },
    };
    this.cache.delete(key);
    if (this.cache.size >= 500) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, {
      revision: state!.revision,
      expiresAt: now + Math.min(60_000, Math.max(0, Number(state!.expiryMs ?? 60_000))),
      value,
    });
    return structuredClone(value);
  }
}

export const searchService = new SearchService();
