import type { SearchSuggestion } from './types';
export const RECENT_SEARCH_KEY = 'studently.search.recents.v1';
export const RECENT_SEARCH_LIMIT = 8;
export const recentKey = (item: Pick<SearchSuggestion, 'type' | 'id'>) => `${item.type}:${item.id}`;
const text = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 512;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const slugRx = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const locationTypes = new Set(['governorate', 'district', 'city', 'area', 'locality', 'neighborhood']);

/** Guest storage is untrusted. Reconstruct URLs from identity; never follow stored URLs. */
export function parseRecentSearches(raw: string | null): SearchSuggestion[] {
  try {
    const parsed = JSON.parse(raw ?? 'null');
    if (parsed?.version !== 1 || !Array.isArray(parsed.items)) return [];
    const result: SearchSuggestion[] = [];
    for (const x of parsed.items.slice(0, 64)) {
      if (!x || !text(x.id) || !text(x.label?.en) || !text(x.label?.ar) || !text(x.context?.en) || !text(x.context?.ar)) continue;
      const thumbnail =
        typeof x.thumbnailUrl === 'string' &&
        x.thumbnailUrl.length <= 2048 &&
        (/^https?:\/\//i.test(x.thumbnailUrl) || /^\/(uploads|assets)\//.test(x.thumbnailUrl))
          ? x.thumbnailUrl
          : null;
      const base = {
        eligibleUnitCount:
          Number.isSafeInteger(x.eligibleUnitCount) && x.eligibleUnitCount >= 0 ? x.eligibleUnitCount : undefined,
        thumbnailSource:
          x.thumbnailSource === 'curated'
            ? ('curated' as const)
            : x.thumbnailSource === 'listing'
              ? ('listing' as const)
              : null,
        thumbnailUrl: locationTypes.has(x.type) && x.thumbnailSource !== 'curated' ? null : thumbnail,
        id: x.id,
        label: { en: x.label.en, ar: x.label.ar },
        context: { en: x.context.en, ar: x.context.ar },
        center:
          Number.isFinite(x.center?.lat) &&
          Number.isFinite(x.center?.lng) &&
          Math.abs(x.center.lat) <= 90 &&
          Math.abs(x.center.lng) <= 180
            ? { lat: x.center.lat, lng: x.center.lng }
            : null,
      };
      let item: SearchSuggestion;
      if (x.type === 'governorate' && typeof x.slug === 'string' && slugRx.test(x.slug) && x.id === `gov:${x.slug}` && Array.isArray(x.canonicalAreas) && x.canonicalAreas.every(text)) {
        item = { ...base, type: 'governorate', slug: x.slug, canonicalAreas: x.canonicalAreas.slice(0, 2000), url: `/search?city=${encodeURIComponent(x.id)}` };
      } else if (x.type === 'district' && typeof x.slug === 'string' && slugRx.test(x.slug) && x.id === `dist:${x.slug}` && Array.isArray(x.canonicalAreas) && x.canonicalAreas.every(text)) {
        item = { ...base, type: 'district', slug: x.slug, canonicalAreas: x.canonicalAreas.slice(0, 1000), url: `/search?city=${encodeURIComponent(x.id)}` };
      } else if (x.type === 'city' && typeof x.slug === 'string' && slugRx.test(x.slug) && x.id === `city:${x.slug}` && Array.isArray(x.canonicalAreas) && x.canonicalAreas.every(text)) {
        item = { ...base, type: 'city', slug: x.slug, canonicalAreas: x.canonicalAreas.slice(0, 128), url: `/search?city=${encodeURIComponent(x.slug)}` };
      } else if (x.type === 'area' && typeof x.slug === 'string' && slugRx.test(x.slug) && x.id === `area:${x.slug}` && text(x.canonicalArea)) {
        item = { ...base, type: 'area', slug: x.slug, canonicalArea: x.canonicalArea, url: `/search?areas=${encodeURIComponent(x.canonicalArea)}` };
      } else if (x.type === 'locality' && typeof x.slug === 'string' && slugRx.test(x.slug) && /^loc:[a-z0-9-]+$/.test(x.id) && text(x.canonicalArea)) {
        item = { ...base, type: 'locality', slug: x.slug, canonicalArea: x.canonicalArea, url: `/search?areas=${encodeURIComponent(x.canonicalArea)}` };
      } else if (x.type === 'neighborhood' && typeof x.slug === 'string' && slugRx.test(x.slug) && x.id === `nbhd:${x.slug}` && text(x.canonicalArea)) {
        item = { ...base, type: 'neighborhood', slug: x.slug, canonicalArea: x.canonicalArea, url: `/search?areas=${encodeURIComponent(x.canonicalArea)}` };
      } else if (x.type === 'campus' && uuid.test(x.id) && typeof x.slug === 'string' && /^[a-z0-9-]+$/.test(x.slug)) {
        const radius =
          Number.isSafeInteger(x.nearbyRadiusMeters) && x.nearbyRadiusMeters > 0 && x.nearbyRadiusMeters <= 100000
            ? x.nearbyRadiusMeters
            : undefined;
        item = {
          ...base,
          type: 'campus',
          slug: x.slug,
          nearbyRadiusMeters: radius,
          url: `/search?campusId=${encodeURIComponent(x.id)}&universitySlugs=${encodeURIComponent(x.slug)}${radius ? '&radiusKm=' + radius / 1000 : ''}`,
        };
      } else if (x.type === 'place' && uuid.test(x.id) && text(x.canonicalArea)) {
        item = { ...base, type: 'place', canonicalArea: x.canonicalArea, url: `/search?placeId=${encodeURIComponent(x.id)}` };
      } else if (
        (x.type === 'street' || x.type === 'hood') &&
        x.id.length <= 128 &&
        new RegExp(`^${x.type}:[a-z0-9]+(?:-[a-z0-9]+)*$`).test(x.id) &&
        typeof x.slug === 'string' &&
        slugRx.test(x.slug) &&
        text(x.canonicalArea) &&
        typeof x.parentAreaId === 'string' &&
        /^area:[a-z0-9-]+$/.test(x.parentAreaId) &&
        Number.isSafeInteger(x.nearbyRadiusMeters) &&
        x.nearbyRadiusMeters >= 100 &&
        x.nearbyRadiusMeters <= 5000
      ) {
        const fallback =
          x.fallback &&
          text(x.fallback.canonicalArea) &&
          text(x.fallback.label?.en) &&
          text(x.fallback.label?.ar) &&
          Number.isSafeInteger(x.fallback.count) &&
          x.fallback.count >= 0
            ? {
                canonicalArea: x.fallback.canonicalArea,
                label: { en: x.fallback.label.en, ar: x.fallback.label.ar },
                count: x.fallback.count,
              }
            : null;
        item = {
          ...base,
          type: x.type,
          slug: x.slug,
          canonicalArea: x.canonicalArea,
          parentAreaId: x.parentAreaId,
          nearbyRadiusMeters: x.nearbyRadiusMeters,
          fallback,
          url: `/search?locationId=${encodeURIComponent(x.id)}&kind=${x.type}&radiusKm=${x.nearbyRadiusMeters / 1000}`,
        };
      } else continue;
      if (!result.some(r => recentKey(r) === recentKey(item))) result.push(item);
      if (result.length === RECENT_SEARCH_LIMIT) break;
    }
    return result;
  } catch {
    return [];
  }
}

export function prependRecent(items: SearchSuggestion[], item: SearchSuggestion) {
  return [item, ...items.filter(x => recentKey(x) !== recentKey(item))].slice(0, RECENT_SEARCH_LIMIT);
}
