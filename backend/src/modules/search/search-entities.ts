import { sql, type SQL } from 'drizzle-orm';
import { campusHousingRadiusMeters } from '../campus/campus.repository.js';
import { nearbyContext } from './search-resolver.js';
import type { SearchSuggestion } from './search.schemas.js';

export type Entity = {
  targetKey: string;
  type: SearchSuggestion['type'];
  id: string;
  slug: string | null;
  labelEn: string;
  labelAr: string;
  contextEn: string;
  contextAr: string;
  canonicalArea: string | null;
  canonicalAreas: string[];
  lat: number | null;
  lng: number | null;
  popularity: number;
  thumbnailUrl: string | null;
  /** Streets and neighbourhoods only: parent area radius, and the parent area's own count for the zero fallback. */
  radiusMeters: number | null;
  parentAreaId: string | null;
  parentLabelEn: string | null;
  parentLabelAr: string | null;
  parentCount: number | null;
};

export const publicUnits = sql`SELECT id,place_id,area,location,expires_at FROM listing_resolved
  WHERE status='active' AND availability<>'rented' AND hidden_reason IS NULL AND expires_at>now()`;

export function toSuggestion(row: Entity): SearchSuggestion {
  const isCuratedLoc =
    row.type === 'governorate' ||
    row.type === 'district' ||
    row.type === 'city' ||
    row.type === 'area' ||
    row.type === 'locality' ||
    row.type === 'neighborhood';
  const base = {
    thumbnailSource: row.thumbnailUrl ? (isCuratedLoc ? ('curated' as const) : ('listing' as const)) : null,
    eligibleUnitCount: Number(row.popularity),
    thumbnailUrl: row.thumbnailUrl ?? null,
    id: row.id,
    label: { en: row.labelEn, ar: row.labelAr },
    context: { en: row.contextEn, ar: row.contextAr },
    center: row.lat != null && row.lng != null ? { lat: Number(row.lat), lng: Number(row.lng) } : null,
  };
  if (row.type === 'governorate') {
    return { ...base, type: 'governorate', slug: row.slug!, canonicalAreas: row.canonicalAreas, url: `/search?city=${encodeURIComponent(row.id)}` };
  }
  if (row.type === 'district') {
    return { ...base, type: 'district', slug: row.slug!, canonicalAreas: row.canonicalAreas, url: `/search?city=${encodeURIComponent(row.id)}` };
  }
  if (row.type === 'city') {
    return { ...base, type: 'city', slug: row.slug!, canonicalAreas: row.canonicalAreas, url: `/search?city=${encodeURIComponent(row.slug!)}` };
  }
  if (row.type === 'area') {
    return { ...base, type: 'area', slug: row.slug!, canonicalArea: row.canonicalArea!, url: `/search?areas=${encodeURIComponent(row.canonicalArea!)}` };
  }
  if (row.type === 'locality') {
    return { ...base, type: 'locality', slug: row.slug!, canonicalArea: row.canonicalArea!, url: `/search?areas=${encodeURIComponent(row.canonicalArea!)}` };
  }
  if (row.type === 'neighborhood') {
    return { ...base, type: 'neighborhood', slug: row.slug!, canonicalArea: row.canonicalArea!, url: `/search?areas=${encodeURIComponent(row.canonicalArea!)}` };
  }
  if (row.type === 'campus') {
    return {
      ...base,
      type: 'campus',
      nearbyRadiusMeters: campusHousingRadiusMeters,
      slug: row.slug!,
      url: `/search?campusId=${encodeURIComponent(row.id)}&universitySlugs=${encodeURIComponent(row.slug!)}&radiusKm=${campusHousingRadiusMeters / 1000}`,
    };
  }
  if (row.type === 'street' || row.type === 'hood') {
    const radius = Number(row.radiusMeters);
    const count = Number(row.popularity);
    return {
      ...base,
      type: row.type,
      slug: row.slug!,
      canonicalArea: row.canonicalArea!,
      parentAreaId: row.parentAreaId!,
      nearbyRadiusMeters: radius,
      fallback: count > 0 ? null : { canonicalArea: row.canonicalArea!, label: { en: row.parentLabelEn!, ar: row.parentLabelAr! }, count: Number(row.parentCount) },
      url: `/search?locationId=${encodeURIComponent(row.id)}&kind=${row.type}&radiusKm=${radius / 1000}`,
    };
  }
  return { ...base, type: 'place', canonicalArea: row.canonicalArea!, url: `/search?placeId=${encodeURIComponent(row.id)}` };
}

/**
 * One public catalog for suggestions and canonical recent-search hydration.
 * `matchedLocationKeys` limits location branches (gazetteer + OSM streets/hoods) to matched ids so
 * typed suggest stays fast even with 1,650+ Lebanon gazetteer rows.
 */
export function searchEntities(scope: 'defaults' | 'typed' | 'all', matchedLocationKeys?: SQL) {
  return sql`WITH live_units AS MATERIALIZED (${publicUnits}),
        entities AS (
          SELECT l.id AS "targetKey", l.kind::text AS type, l.id, l.slug::text,
            l.name_en AS "labelEn", l.name_ar AS "labelAr",
            CASE
              WHEN l.kind = 'governorate' THEN 'Lebanon'
              WHEN l.kind = 'district' THEN coalesce(nullif(l.governorate_en, ''), 'Lebanon')
              WHEN l.kind = 'city' THEN l.district_en
              WHEN l.parent_city_id IS NOT NULL AND parent.name_en IS NOT NULL AND parent.name_en <> l.name_en THEN
                CASE WHEN parent.name_en <> l.district_en THEN parent.name_en || ', ' || l.district_en ELSE parent.name_en END
              WHEN l.governorate_en IS NOT NULL AND l.governorate_en <> '' AND l.governorate_en <> l.district_en THEN
                l.district_en || ', ' || l.governorate_en
              ELSE l.district_en
            END AS "contextEn",
            CASE
              WHEN l.kind = 'governorate' THEN 'لبنان'
              WHEN l.kind = 'district' THEN coalesce(nullif(l.governorate_ar, ''), 'لبنان')
              WHEN l.kind = 'city' THEN l.district_ar
              WHEN l.parent_city_id IS NOT NULL AND parent.name_ar IS NOT NULL AND parent.name_ar <> l.name_ar THEN
                CASE WHEN parent.name_ar <> l.district_ar THEN parent.name_ar || '، ' || l.district_ar ELSE parent.name_ar END
              WHEN l.governorate_ar IS NOT NULL AND l.governorate_ar <> '' AND l.governorate_ar <> l.district_ar THEN
                l.district_ar || '، ' || l.governorate_ar
              ELSE l.district_ar
            END AS "contextAr",
            l.canonical_area::text AS "canonicalArea",
            CASE
              WHEN l.kind IN ('area', 'locality', 'neighborhood') THEN ARRAY[l.canonical_area::text]
              WHEN l.kind = 'city' THEN ARRAY(
                SELECT child.canonical_area::text FROM search_locations child
                WHERE child.parent_city_id = l.id AND child.selectable AND child.active AND child.canonical_area IS NOT NULL
                ORDER BY child.canonical_area
              )
              WHEN l.kind = 'district' THEN ARRAY(
                SELECT child.canonical_area::text FROM search_locations child
                WHERE child.district_id = l.id AND child.selectable AND child.active AND child.canonical_area IS NOT NULL
                ORDER BY child.canonical_area
              )
              WHEN l.kind = 'governorate' THEN ARRAY(
                SELECT child.canonical_area::text FROM search_locations child
                WHERE child.governorate_id = l.id AND child.selectable AND child.active AND child.canonical_area IS NOT NULL
                ORDER BY child.canonical_area
              )
              ELSE ARRAY[]::text[]
            END AS "canonicalAreas",
            l.lat, l.lng,
            (SELECT count(*)::int FROM live_units u WHERE
              (l.kind IN ('area', 'locality', 'neighborhood') AND u.area = l.canonical_area)
              OR (l.kind = 'city' AND u.area IN (
                SELECT child.canonical_area FROM search_locations child
                WHERE child.parent_city_id = l.id AND child.selectable AND child.active AND child.canonical_area IS NOT NULL
              ))
              OR (l.kind = 'district' AND u.area IN (
                SELECT child.canonical_area FROM search_locations child
                WHERE child.district_id = l.id AND child.selectable AND child.active AND child.canonical_area IS NOT NULL
              ))
              OR (l.kind = 'governorate' AND u.area IN (
                SELECT child.canonical_area FROM search_locations child
                WHERE child.governorate_id = l.id AND child.selectable AND child.active AND child.canonical_area IS NOT NULL
              ))
            ) AS popularity,
            nullif(btrim(l.image_url), '') AS "thumbnailUrl",
            NULL::int AS "radiusMeters", NULL::text AS "parentAreaId", NULL::text AS "parentLabelEn", NULL::text AS "parentLabelAr", NULL::int AS "parentCount"
          FROM search_locations l
          LEFT JOIN search_locations parent ON parent.id = l.parent_city_id AND parent.active
          WHERE l.active
            AND l.kind IN ('governorate', 'district', 'city', 'area', 'locality', 'neighborhood')
            AND (l.kind <> 'area' OR l.parent_city_id IS NULL OR parent.active)
            ${scope === 'defaults'
              ? sql`AND l.kind = 'area'`
              : scope === 'typed'
                ? sql`AND NOT (l.kind = 'area' AND parent.active AND parent.name_en = l.name_en)
                      AND l.id NOT IN ('gov:beirut', 'dist:beirut', 'dist:akkar')
                      ${matchedLocationKeys ? sql`AND l.id IN (${matchedLocationKeys})` : sql``}`
                : sql``}
          UNION ALL
          SELECT l.id, l.kind::text, l.id, l.slug::text, l.name_en, l.name_ar,
            (${nearbyContext})->>'en', (${nearbyContext})->>'ar',
            area.canonical_area::text, ARRAY[area.canonical_area::text], l.lat, l.lng,
            (SELECT count(*)::int FROM live_units x WHERE x.location IS NOT NULL AND ST_DWithin(x.location,
              coalesce(l.geom, ST_SetSRID(ST_MakePoint(l.lng, l.lat), 4326)::geography), area.radius_m)),
            NULL::text, area.radius_m, area.id, area.name_en, area.name_ar,
            (SELECT count(*)::int FROM live_units x WHERE x.area = area.canonical_area)
          FROM search_locations l
          JOIN search_locations area ON area.id = l.parent_area_id
          JOIN search_locations city ON city.id = l.parent_city_id
          WHERE l.kind IN ('street', 'hood') AND l.active AND area.active AND city.active
            AND (to_jsonb(l)->>'canonical_location_id') IS NULL
            ${scope === 'defaults' ? sql`AND false` : sql``}
            ${matchedLocationKeys ? sql`AND l.id IN (${matchedLocationKeys})` : sql``}
          UNION ALL
          SELECT 'campus:' || u.id::text, 'campus', u.id::text, u.slug::text,
            concat_ws(' — ', i.short_name, u.name), concat_ws(' — ', i.name_ar, u.name_ar),
            CASE WHEN loc.name_en IS NOT NULL AND loc.district_en <> loc.name_en THEN loc.name_en || ', ' || loc.district_en ELSE coalesce(u.city, 'Lebanon') END,
            CASE WHEN loc.name_ar IS NOT NULL AND loc.district_ar <> loc.name_ar THEN loc.name_ar || '، ' || loc.district_ar ELSE coalesce(loc.name_ar, 'لبنان') END,
            NULL::text, ARRAY[]::text[], ST_Y(u.location::geometry), ST_X(u.location::geometry),
            (SELECT count(*)::int FROM live_units x WHERE x.location IS NOT NULL AND ST_DWithin(x.location, u.location, ${campusHousingRadiusMeters})), NULL::text,
            NULL::int, NULL::text, NULL::text, NULL::text, NULL::int
          FROM universities u JOIN institutions i ON i.id = u.institution_id
          LEFT JOIN LATERAL (
            SELECT l.* FROM search_aliases a JOIN search_locations l ON l.id = a.location_id
            WHERE a.normalized = search_normalize(u.city) AND l.active AND l.kind IN ('city', 'area', 'locality', 'neighborhood')
            ORDER BY CASE l.kind WHEN 'city' THEN 0 WHEN 'area' THEN 1 ELSE 2 END, l.id LIMIT 1
          ) loc ON true
          WHERE u.active AND i.active AND nullif(btrim(u.name_ar), '') IS NOT NULL AND nullif(btrim(i.name_ar), '') IS NOT NULL
            AND lower(i.slug) <> 'lu' AND lower(u.slug) NOT IN ('lu', 'lu-fanar')
            AND lower(i.name) NOT LIKE '%lebanese university%' AND lower(u.name) NOT LIKE '%lebanese university%'
          UNION ALL
          SELECT 'place:' || p.id::text, 'place', p.id::text, NULL::text,
            coalesce(nullif(btrim(p.building_name), ''), CASE WHEN p.kind = 'building' THEN 'Building in ' ELSE 'Apartment in ' END || p.area),
            coalesce(nullif(btrim(p.building_name_ar), ''), CASE WHEN nullif(btrim(p.building_name), '') IS NOT NULL
              THEN p.building_name || ' — ' || coalesce(loc.name_ar, p.area)
              ELSE CASE WHEN p.kind = 'building' THEN 'مبنى في ' ELSE 'شقة في ' END || coalesce(loc.name_ar, p.area) END),
            concat_ws(', ', p.area, p.city), concat_ws('، ', loc.name_ar, coalesce(parent.name_ar, loc.district_ar)),
            p.area::text, ARRAY[p.area::text], ST_Y(p.location::geometry), ST_X(p.location::geometry),
            (SELECT count(*)::int FROM live_units x WHERE x.place_id = p.id),
            (SELECT photo.url FROM live_units unit JOIN LATERAL (
              SELECT lp.url FROM listing_photos lp WHERE lp.listing_id = unit.id AND NOT lp.flagged
              ORDER BY lp.sort_order, lp.created_at, lp.id LIMIT 1
            ) photo ON true WHERE unit.place_id = p.id ORDER BY unit.expires_at DESC, unit.id LIMIT 1),
            NULL::int, NULL::text, NULL::text, NULL::text, NULL::int
          FROM places p
          LEFT JOIN LATERAL (
            SELECT l.* FROM search_locations l
            WHERE l.active AND (
              (p.location_id IS NOT NULL AND l.id = p.location_id)
              OR (p.location_id IS NULL AND l.canonical_area = p.area AND l.selectable)
            )
            ORDER BY CASE WHEN l.id = p.location_id THEN 0 ELSE 1 END LIMIT 1
          ) loc ON true
          LEFT JOIN search_locations parent ON parent.id = loc.parent_city_id AND parent.active
          WHERE NOT p.hidden AND EXISTS (SELECT 1 FROM live_units x WHERE x.place_id = p.id)
        )`;
}
