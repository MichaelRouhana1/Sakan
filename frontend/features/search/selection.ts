import type { BrowseState } from '@/features/matcher/browseState';
import { hasAnswers } from '@/features/matcher/preferences';
import type { BrowseDestination } from '@/lib/browseSearchUrl';
import type { SearchSuggestion } from './types';

export function searchDestination(item: SearchSuggestion): BrowseDestination {
  if (item.type === 'governorate' || item.type === 'district') return { city: item.id };
  if (item.type === 'city') return { city: item.slug };
  if (item.type === 'area' || item.type === 'locality' || item.type === 'neighborhood') {
    return { areas: [item.canonicalArea] };
  }
  if (item.type === 'campus') {
    return {
      campusId: item.id,
      universitySlugs: [item.slug],
      ...(item.nearbyRadiusMeters ? { radiusKm: item.nearbyRadiusMeters / 1000 } : {}),
    };
  }
  if (item.type === 'street' || item.type === 'hood') {
    return { locationId: item.id, locationKind: item.type, radiusKm: item.nearbyRadiusMeters / 1000 };
  }
  return { placeId: item.id };
}

function replaceLocation(state: BrowseState, destination: BrowseDestination): BrowseState {
  const prefs = state.prefs ? { ...state.prefs } : null;
  if (prefs) delete prefs.location;
  const remaining = hasAnswers(prefs) ? prefs : null;
  return {
    ...state,
    filters: {
      ...state.filters,
      q: null,
      city: null,
      placeId: null,
      campusId: null,
      institutionSlug: null,
      locationId: null,
      locationKind: null,
      areas: [],
      governorates: [],
      districts: [],
      universitySlugs: [],
      radiusKm: null,
      ...destination,
    },
    prefs: remaining,
    mode: destination.campusId ? 'university' : 'standard',
    sort: state.sort === 'match' && !remaining ? 'newest' : state.sort,
  };
}

export function applySearchSelection(state: BrowseState, item: SearchSuggestion): BrowseState {
  const next = replaceLocation(state, searchDestination(item));
  const hasDistance =
    item.center &&
    (item.type === 'campus' ||
      item.type === 'area' ||
      item.type === 'locality' ||
      item.type === 'neighborhood' ||
      item.type === 'street' ||
      item.type === 'hood' ||
      (item.type === 'city' && item.canonicalAreas.length === 1));
  return next.sort === 'distance' && !hasDistance ? { ...next, sort: 'newest' } : next;
}

export function applySearchText(state: BrowseState, query: string): BrowseState {
  const next = replaceLocation(state, { q: query.trim() || null });
  return next.sort === 'distance' ? { ...next, sort: 'newest' } : next;
}

export function clearSearchLocation(state: BrowseState): BrowseState {
  const f = state.filters;
  const explicit = Boolean(f.city || f.placeId || f.locationId || f.campusId || f.areas.length || f.universitySlugs.length);
  return applySearchText(state, explicit ? f.q ?? '' : '');
}
