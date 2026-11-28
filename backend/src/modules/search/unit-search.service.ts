import { randomUUID } from 'node:crypto';
import { listingsService } from '../listings/listings.service.js';
import { universitiesRepository } from '../universities/universities.repository.js';
import { enrichPlacements } from '../listing-activity/placement.service.js';
import { NotFoundError } from '../../lib/errors.js';
import { db } from '../../db/index.js';
import { SearchResolver } from './search-resolver.js';
import type { ListListingsQuery } from '../listings/listings.schemas.js';
import { extractMatchFacts } from './matcher.facts.js';
import { distanceKm, explainWidening, rankListings, type MatchListing } from './matcher.scoring.js';
import type { MatchPresentation } from './matcher.types.js';
import { buildPriceHistogram, type PriceHistogram } from './price-histogram.js';

type SearchUnit = MatchListing & Record<string, unknown> & {
  monthlyRentUsd: number;
  distanceMeters?: number;
  promotion?: { type: string; position: number; lastBumpedAt: string | null };
};
const time = (value: unknown) => (value ? new Date(value as string).getTime() || 0 : 0);

/** Sort the full eligible population before taking a unit page. */
export function orderUnits(rows: SearchUnit[], sort: string, matches: Record<string, MatchPresentation>, now = Date.now()) {
  const fresh = (l: SearchUnit) => time(l.publishedAt ?? l.createdAt);
  const bumped = (l: SearchUnit) => Math.max(fresh(l), l.promotion?.type === 'bump' ? time(l.promotion.lastBumpedAt) : 0);
  const legacy = (l: SearchUnit) =>
    process.env.PROMOTION_PLACEMENT_ENABLED !== 'true' && l.availability === 'available' && time(l.boostedUntil) > now
      ? time(l.boostedUntil)
      : 0;
  return [...rows].sort((a, b) => {
    let delta = 0;
    if (sort === 'price_asc') delta = a.monthlyRentUsd - b.monthlyRentUsd;
    else if (sort === 'price_desc') delta = b.monthlyRentUsd - a.monthlyRentUsd;
    else if (sort === 'distance') delta = (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity);
    else if (sort === 'match') delta = (matches[b.id]?.score ?? 0) - (matches[a.id]?.score ?? 0);
    else delta = legacy(b) - legacy(a) || bumped(b) - bumped(a);
    return delta || fresh(b) - fresh(a) || a.id.localeCompare(b.id);
  });
}

export async function searchUnits(query: ListListingsQuery, session?: string) {
  const prefs = query.matcher ? structuredClone(query.matcher) : undefined;
  // Resolve campus or gazetteer area coordinates on the server via Postgres.
  if (prefs?.location) {
    const location = prefs.location.value;
    if (location.kind === 'campus') {
      const campus = location.campusId
        ? await universitiesRepository.findById(location.campusId)
        : await universitiesRepository.findBySlug(location.slug!);
      if (!campus?.active || campus.lat == null || campus.lng == null) throw new NotFoundError('Campus not found');
      location.center = { lat: campus.lat, lng: campus.lng };
      location.label = campus.name;
    } else {
      const resolved = await new SearchResolver(db).resolveAreaFilters(location.areas ?? []);
      location.areas = resolved.canonicalAreas;
      const first = resolved.locations[0];
      location.center = first?.lat != null && first?.lng != null ? { lat: first.lat, lng: first.lng } : undefined;
    }
  }
  const needsHistogram = query.view !== 'map';
  const hasPriceFilter =
    query.minRentUsd != null ||
    query.maxRentUsd != null ||
    prefs?.budget?.importance === 'required';

  const distanceOrigin = prefs?.location?.value.center ?? null;
  const listParams = { ...query, distanceOrigin };

  const [result, histResult] =
    needsHistogram && hasPriceFilter
      ? await Promise.all([
          listingsService.list(listParams),
          listingsService.list({ ...listParams, minRentUsd: null, maxRentUsd: null }),
        ])
      : [await listingsService.list(listParams), null];

  const candidates = result.data.map(row => ({ ...row, matchFacts: extractMatchFacts(row) })) as unknown as SearchUnit[];
  // PostGIS already computed distanceMeters in SQL; fill fallback only if center came from resolved single location.
  const singleResolved = result.resolution?.locations.length === 1 ? result.resolution.locations[0] : null;
  const resolvedCenter =
    prefs?.location?.value.center ??
    (singleResolved?.lat != null && singleResolved?.lng != null
      ? { lat: singleResolved.lat, lng: singleResolved.lng }
      : undefined);
  for (const row of candidates) {
    if (row.distanceMeters == null && resolvedCenter && row.matchFacts?.lat != null && row.matchFacts.lng != null) {
      row.distanceMeters = distanceKm(resolvedCenter, { lat: row.matchFacts.lat, lng: row.matchFacts.lng }) * 1000;
    }
  }
  const ranked = prefs ? rankListings(candidates, prefs) : { listings: candidates, matches: {} };
  const eligible = ranked.listings as SearchUnit[];

  let priceHistogram: PriceHistogram | null = null;
  if (needsHistogram) {
    if (histResult) {
      const histCandidates = histResult.data.map(row => ({
        ...row,
        matchFacts: extractMatchFacts(row),
      })) as unknown as SearchUnit[];
      const nonBudgetPrefs = prefs ? { ...prefs, budget: undefined } : undefined;
      const histEligible = nonBudgetPrefs
        ? (rankListings(histCandidates, nonBudgetPrefs).listings as SearchUnit[])
        : histCandidates;
      priceHistogram = buildPriceHistogram(histEligible.map(u => u.monthlyRentUsd));
    } else {
      priceHistogram = buildPriceHistogram(eligible.map(u => u.monthlyRentUsd));
    }
  }

  const widening = explainWidening(eligible, prefs ?? { version: 1 });
  const resolvedQuery = {
    ...query,
    matcher: prefs,
    areas: result.resolution?.canonicalAreas ?? query.areas,
    q: result.resolution?.remainingQuery || undefined,
  };
  const placed = (await enrichPlacements(eligible, resolvedQuery, session ?? randomUUID())) as SearchUnit[];
  const featured = placed
    .filter(l => l.promotion?.type === 'featured')
    .sort((a, b) => a.promotion!.position - b.promotion!.position);
  const organic = orderUnits(
    placed.filter(l => l.promotion?.type !== 'featured'),
    query.sort,
    ranked.matches,
  );
  if (query.sort !== 'newest') for (const row of organic) if (row.promotion?.type === 'bump') delete row.promotion;
  const total = organic.length;
  const page = Math.min(query.page, Math.max(1, Math.ceil(total / query.pageSize)));
  const data = query.view === 'map' ? organic : organic.slice((page - 1) * query.pageSize, page * query.pageSize);
  const shown = new Set([...data, ...featured].map(l => l.id));
  return {
    data,
    featured,
    campuses: result.campuses,
    searchResolution: result.resolution ?? null,
    priceHistogram,
    matches: Object.fromEntries(Object.entries(ranked.matches).filter(([id]) => shown.has(id))),
    widening,
    pagination: {
      page,
      pageSize: query.pageSize,
      total,
      totalMatching: total + featured.length,
      hasNext: page * query.pageSize < total,
    },
  };
}
