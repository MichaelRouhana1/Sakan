import { ownerPlace } from './unit-publish.service.js';
import { unitAutoRenew } from './unit-auto-renew.service.js';
import { sharedFields, locationFields, normalizedShared, retainedDifferentFields } from './place-fields.js';
import { ConflictError } from '../../lib/errors.js';
import {
  ForbiddenError,
  NotFoundError,
  StructuralFieldsLockedError,
  ValidationError,
} from "../../lib/errors.js";
import type { AuthUser } from "../../middleware/auth.js";
import { priceGuideFromAggregate, type PriceGuideInput } from "./price-guide.js";
import {
  universitiesRepository,
  type CampusMeta,
} from "../universities/universities.repository.js";
import { usersRepository } from "../users/users.repository.js";
import {
  listingsRepository,
  type ListingWithPhotos,
} from "./listings.repository.js";
import {
  rankSimilarListings,
  SIMILAR_RULES,
  type SimilarScoringListing,
} from "./similar-listings.scoring.js";
import {
  diffListingUpdate,
  isWithinStructuralWindow,
  lockedHardKeys,
  readSnapshotLocation,
} from "./listing-edit-fields.js";
import {
  listingWriteFromInput,
  snapshotFromRow,
  snapshotFromWrite,
} from "./listing-update-snapshot.js";
import { recordActivity } from '../listing-activity/listing-activity.service.js';
import { enqueueSavedPriceDropEvent } from '../notifications/student-notification-events.repository.js';
import { db } from '../../db/index.js';
import { SearchResolver, type ResolvedSearchQuery } from '../search/search-resolver.js';
import { locationCatalogService } from '../search/location-catalog.service.js';
import type { ActivityInput } from '../listing-activity/activity-policy.js';
import type {
  CreateListingInput,
  ListingPropertyFilters,
  ListingSort,
  UpdateListingInput,
} from "./listings.schemas.js";

export type ListingsListResult = {
  data: ListingWithPhotos[];
  campuses: CampusMeta[];
  resolution?: ResolvedSearchQuery;
};

export type HostAnalyticsListing = {
  id: string;
  title: string;
  area: string;
  status: string;
  viewCount: number;
  /** Lifetime WhatsApp contact taps for this listing id. Not replies. */
  leadCount: number;
  expiresAt: Date | string | null;
  daysLeft: number | null;
  coverUrl: string | null;
  createdAt: Date | string;
  publishedAt: Date | string | null;
  updatedAt: Date | string;
};

export type HostAnalyticsTotals = {
  totalViews: number;
  liveCount: number;
  endingIn7Days: number;
  avgViewsPerLive?: number;
};

export type HostAnalyticsOverview = {
  totals: HostAnalyticsTotals;
  listings: HostAnalyticsListing[];
};


/** Same ceil-day formula as frontend `daysUntil`. */
function daysUntilExpiry(expiresAt: Date | string | null): number | null {
  if (!expiresAt) return null;
  const ms = new Date(expiresAt).getTime() - Date.now();
  return Math.ceil(ms / (1000 * 60 * 60 * 24));
}

function toHostAnalyticsListing(
  listing: ListingWithPhotos,
): HostAnalyticsListing {
  const expiresAt =
    (listing.expiresAt as Date | string | null | undefined) ?? null;
  const updatedAt = listing.updatedAt as Date | string;
  const createdAt = listing.createdAt as Date | string;
  const publishedAt =
    (listing.publishedAt as Date | string | null | undefined) ?? null;
  return {
    id: String(listing.id),
    title: String(listing.title ?? ""),
    area: String(listing.area ?? ""),
    status: String(listing.status ?? ""),
    viewCount: Number(listing.viewCount ?? 0),
    leadCount: Number(
      (listing as { contactTapCount?: number }).contactTapCount ?? 0,
    ),
    expiresAt,
    daysLeft: daysUntilExpiry(expiresAt),
    coverUrl: listing.coverUrl ?? null,
    createdAt,
    publishedAt,
    updatedAt,
  };
}

export class ListingsService {
  async priceGuide(input: PriceGuideInput) {
    const loc = await locationCatalogService.assertSelectableArea(input.area);
    return priceGuideFromAggregate(
      await listingsRepository.priceGuideAggregate({ ...input, area: loc.canonicalArea }),
    );
  }

  async getById(id: string, viewerId?: string) {
    const listing = await listingsRepository.findById(id);
    if (!listing) {
      throw new NotFoundError("Listing not found");
    }
    const status = String((listing as { status?: string }).status ?? "");
    const isOwner = Boolean(
      viewerId && String((listing as { posterId?: string }).posterId ?? "") === viewerId,
    );
    if (status === "draft") {
      if (!isOwner) {
        throw new NotFoundError("Listing not found");
      }
      return listing;
    }
    if (status !== "active" || listing.hiddenReason) {
      throw new NotFoundError("Listing not found");
    }
    const expiresAt = (listing as { expiresAt?: Date | string | null }).expiresAt;
    if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) {
      throw new NotFoundError("Listing not found");
    }
    return listing;
  }

  /** Other public units belonging to this place. */
  async listNearby(id: string) {
    const rows = await listingsRepository.findNearbyActive(
      id,
    );
    if (rows === null) {
      throw new NotFoundError("Listing not found");
    }
    return rows;
  }

  /** Organic similar places (excluding same place, max 1 unit per place). */
  async listSimilar(id: string, limit: number = SIMILAR_RULES.defaultLimit) {
    const result = await listingsRepository.findSimilarCandidates(id, {
      localRadiusMeters: SIMILAR_RULES.localRadiusMeters,
      minPlaces: SIMILAR_RULES.minPlacesBeforeWiden,
    });
    if (!result) {
      throw new NotFoundError("Listing not found");
    }
    const ranked = rankSimilarListings(
      result.source as unknown as SimilarScoringListing,
      result.candidates as unknown as SimilarScoringListing[],
      { limit },
    );
    if (ranked.length === 0) return [];
    const stripped = ranked.map((entry) => {
      const {
        distanceFromSourceMeters: _distanceFromSourceMeters,
        photoCount: _photoCount,
        ...rest
      } = entry.listing as Record<string, unknown>;
      return {
        ...rest,
        id: String(rest.id),
        similarityReason: entry.reason,
      };
    });
    return listingsRepository.withPhotos(stripped);
  }

  /** Live public listings hydrated by IDs, preserving order (max 12). */
  async listByIds(ids: string[]) {
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) continue;
      seen.add(id);
      unique.push(id);
      if (unique.length >= SIMILAR_RULES.maxLimit) break;
    }
    if (unique.length === 0) return [];
    return listingsRepository.findPublicByIds(unique);
  }

  private homeAreasCache: {
    expiresAt: number;
    value: Awaited<ReturnType<typeof listingsRepository.listHomeAreasByCampusPopularity>>;
  } | null = null;

  /** Home discover: top areas by pins + top campuses by nearby pins. */
  async homePopular(limit = 10) {
    const [areas, universities] = await Promise.all([
      listingsRepository.topAreasByPinCount(limit),
      listingsRepository.topCampusesByNearbyPins(limit),
    ]);
    return { areas, universities };
  }

  /** Home discover Areas tab: top 20 well-known student areas ranked by campus proximity. */
  async homeAreas(limit = 20) {
    const now = Date.now();
    if (this.homeAreasCache && this.homeAreasCache.expiresAt > now) {
      return this.homeAreasCache.value.slice(0, limit);
    }
    const value = await listingsRepository.listHomeAreasByCampusPopularity(limit);
    this.homeAreasCache = {
      expiresAt: now + 60_000,
      value,
    };
    return value;
  }

  clearHomeAreasCache() {
    this.homeAreasCache = null;
  }

  async recordView(id: string, viewer?: { id: string; role: "renter" | "poster" }, input: ActivityInput = {platform:'unknown'}, ip?: string) {
    return recordActivity(id,'view',input,{userId:viewer?.id,ip});
  }

  async recordContactTap(id: string, actor: { userId?: string | null; ip?: string | null }, input: ActivityInput = {platform:'unknown'}) {
    return recordActivity(id,'contact_tap',input,actor);
  }

  async list(params: {
    areas?: string[];
    governorates?: string[];
    districts?: string[];
    city?: string;
    placeId?: string;
    nearLocation?: { id: string; kind: "street" | "hood" };
    universitySlugs?: string[];
    campusId?: string;
    institutionSlug?: string;
    q?: string;
    lat?: number | null;
    lng?: number | null;
    radiusKm?: number | null;
    distanceOrigin?: { lat: number; lng: number } | null;
    sort?: ListingSort;
    electricity?: ListingPropertyFilters["electricity"];
    water?: ListingPropertyFilters["water"];
    wifiIncluded?: boolean;
    listingTypes?: ListingPropertyFilters["listingTypes"];
    minRentUsd?: number | null;
    maxRentUsd?: number | null;
    studentsOnly?: boolean;
    genderRestrictions?: ListingPropertyFilters["genderRestrictions"];
  }): Promise<ListingsListResult> {
    const resolver = new SearchResolver(db);
    let resolution = await resolver.resolveBrowse({
      q: params.q,
      areas: params.areas,
      governorates: params.governorates,
      districts: params.districts,
      city: params.city,
    });
    if (resolution.canonicalAreas?.length === 0) return {data:[],campuses:[],resolution};
    let areas = resolution.canonicalAreas ?? [];
    let universitySlugs = params.universitySlugs ?? [];
    const property: ListingPropertyFilters = {
      placeId: params.placeId,
      electricity: params.electricity ?? [],
      water: params.water ?? [],
      wifiIncluded: params.wifiIncluded ?? false,
      listingTypes: params.listingTypes ?? [],
      minRentUsd: params.minRentUsd ?? null,
      maxRentUsd: params.maxRentUsd ?? null,
      studentsOnly: params.studentsOnly ?? false,
      genderRestrictions: params.genderRestrictions ?? [],
    };
    const q = resolution.remainingQuery || undefined;
    const DEFAULT_RADIUS_KM = 2;

    if (params.nearLocation) {
      // Redirect merged OSM `hood:*` links (e.g. `/search?locationId=hood:monot&kind=hood`)
      // cleanly onto their canonical gazetteer `nbhd:*` / `loc:*` row.
      const redirected = await resolver.resolveCanonicalRedirect(
        params.nearLocation.id,
        params.nearLocation.kind,
      );
      if (redirected) {
        const nextAreas =
          resolution.canonicalAreas === null
            ? redirected.canonicalAreas
            : resolution.canonicalAreas.filter((a) => redirected.canonicalAreas.includes(a));
        resolution = {
          ...resolution,
          canonicalAreas: nextAreas,
          locations: [
            ...new Map([...resolution.locations, redirected].map((l) => [l.id, l])).values(),
          ],
        };
        if (nextAreas.length === 0) return { data: [], campuses: [], resolution };
        areas = nextAreas;
      } else {
        const location = await resolver.resolveNearLocation(params.nearLocation.id, params.nearLocation.kind);
        if (!location) throw new NotFoundError("This search location is no longer available");
        const appliedRadiusMeters = Math.min(location.radiusMeters,
          params.radiusKm != null ? Math.round(params.radiusKm * 1000) : location.radiusMeters);
        const near = await listingsRepository.listActiveNearLocation(location.id, appliedRadiusMeters, areas, property, q);
        if (near.length > 0) {
          return { data: near, campuses: [], resolution: { ...resolution,
            nearby: { ...location, appliedRadiusMeters, count: near.length, fallback: null } } };
        }
        const parentAreas = areas.length ? areas.filter(area => area === location.canonicalArea) : [location.canonicalArea];
        const data = parentAreas.length
          ? await listingsRepository.listActiveByAreas(parentAreas, params.sort ?? "newest", property, q)
          : [];
        return { data, campuses: [], resolution: { ...resolution, nearby: { ...location, appliedRadiusMeters, count: 0,
          fallback: { canonicalArea: location.canonicalArea, label: location.parentLabel, count: data.length } } } };
      }
    }

    if (params.campusId) {
      const campus = await universitiesRepository.findById(params.campusId);
      if (!campus || !campus.active) {
        throw new NotFoundError("Campus not found");
      }
      universitySlugs = [campus.slug];
    } else if (universitySlugs.length === 0 && params.institutionSlug) {
      const campusSlugs =
        await universitiesRepository.listActiveCampusSlugsByInstitutionSlug(
          params.institutionSlug,
        );
      if (campusSlugs.length === 0) {
        throw new NotFoundError("University not found");
      }
      universitySlugs = campusSlugs;
    }

    const geoPin = params.lat != null && params.lng != null;
    /** Radius only when pin search or caller passes radiusKm — campus hub sorts by distance without cutoff. */
    const radiusKm =
      params.radiusKm ?? (geoPin ? DEFAULT_RADIUS_KM : null);
    const radiusMeters =
      radiusKm != null ? radiusKm * 1000 : undefined;

    if (geoPin && universitySlugs.length === 0) {
      const data = await listingsRepository.listActiveNearPoint(
        params.lat!,
        params.lng!,
        radiusKm ?? DEFAULT_RADIUS_KM,
        areas,
        property,
        q,
      );
      return { data, campuses: [], resolution };
    }

    if (universitySlugs.length > 0) {
      const [data, campuses] = await Promise.all([
        listingsRepository.listActiveNearUniversities(
          universitySlugs,
          areas,
          property,
          { radiusMeters, q },
        ),
        universitiesRepository.campusMetaBySlugs(universitySlugs),
      ]);
      return { data, campuses, resolution };
    }

    // Distance sort origin from Postgres search_locations.center (or matcher prefs).
    const singleLoc = resolution.locations.length === 1 ? resolution.locations[0]! : null;
    const distanceOrigin =
      params.distanceOrigin ??
      (singleLoc?.lat != null && singleLoc?.lng != null
        ? { lat: singleLoc.lat, lng: singleLoc.lng }
        : null);

    const data = await listingsRepository.listActiveByAreas(
      areas,
      params.sort ?? "newest",
      property,
      q,
      distanceOrigin,
    );

    // 5 km PostGIS nearby fallback when a single picked town/neighborhood has 0 listings.
    const isSinglePickedPlace =
      singleLoc != null &&
      (singleLoc.kind === "area" || singleLoc.kind === "locality" || singleLoc.kind === "neighborhood") &&
      singleLoc.lat != null &&
      singleLoc.lng != null &&
      !params.placeId;

    if (data.length === 0 && isSinglePickedPlace) {
      const nearby5km = await listingsRepository.listActiveNearPoint(
        singleLoc.lat!,
        singleLoc.lng!,
        5,
        [],
        property,
        q,
      );
      if (nearby5km.length > 0) {
        return {
          data: nearby5km,
          campuses: [],
          resolution: {
            ...resolution,
            areaFallback: {
              locationId: singleLoc.id,
              label: { en: singleLoc.nameEn, ar: singleLoc.nameAr },
              radiusKm: 5,
              count: nearby5km.length,
            },
          },
        };
      }
    }

    return { data, campuses: [], resolution };
  }

  async listMine(posterId: string) {
    const [listings, states] = await Promise.all([
      listingsRepository.listByPoster(posterId),
      unitAutoRenew.list(posterId),
    ]);
    const byId = new Map(states.map(state => [String(state.id), state]));
    return listings.map(listing => ({ ...listing, autoRenewState: byId.get(String(listing.id)) }));
  }

  private async assertHost(userId: string) {
    const user = await usersRepository.findById(userId);
    if (!user) {
      throw new NotFoundError("User not found");
    }
    if (user.role !== "poster") {
      throw new ForbiddenError("Only hosts can view analytics");
    }
    return user;
  }

  async mineAnalytics(userId: string): Promise<HostAnalyticsOverview> {
    await this.assertHost(userId);
    const [rows, tapCounts] = await Promise.all([
      listingsRepository.listByPoster(userId),
      listingsRepository.contactTapCountsForPoster(userId),
    ]);
    const listings = rows.map((row) =>
      toHostAnalyticsListing({
        ...row,
        contactTapCount: tapCounts.get(String(row.id)) ?? 0,
      }),
    );

    const totalViews = listings.reduce((sum, row) => sum + row.viewCount, 0);
    const live = listings.filter((row) => row.status === "active");
    const liveCount = live.length;
    const endingIn7Days = live.filter((row) => {
      const days = row.daysLeft;
      return days != null && days >= 0 && days <= 7;
    }).length;

    const totals: HostAnalyticsTotals = {
      totalViews,
      liveCount,
      endingIn7Days,
    };
    if (liveCount > 0) {
      const liveViews = live.reduce((sum, row) => sum + row.viewCount, 0);
      totals.avgViewsPerLive = liveViews / liveCount;
    }

    return { totals, listings };
  }

  async listingAnalytics(
    userId: string,
    listingId: string,
  ): Promise<HostAnalyticsListing> {
    const listing = await listingsRepository.findById(listingId);
    if (!listing) {
      throw new NotFoundError("Listing not found");
    }
    const posterId = String(listing.posterId ?? "");
    if (posterId !== userId) {
      throw new ForbiddenError("You do not own this listing");
    }
    await this.assertHost(userId);
    const taps = await listingsRepository.findContactTap(listingId);
    return toHostAnalyticsListing({
      ...listing,
      contactTapCount: taps?.contactTapCount ?? 0,
    });
  }

  /**
   * Publish rules: 1 live listing free; 2nd+ costs a post credit.
   * Free-slot replacements capped per calendar month.
   */
  async create(posterId: string, input: CreateListingInput) {

    if (!input.locationWkt) {
      throw new ValidationError("locationWkt is required");
    }
    if (input.photoUrls.length < 3) {
      throw new ValidationError("At least 3 photos are required");
    }
    if (input.photoUrls.length > 15) {
      throw new ValidationError("Maximum 15 photos allowed");
    }

    const loc = await locationCatalogService.assertSelectableArea(input.area);
    return listingsRepository.create(posterId, { ...input, area: loc.canonicalArea }, loc);
  }

  /**
   * Soft/hard edit of an active listing. Never spends a post credit.
   * Hard fields only while now < publishedAt + 24h.
   */
  async update(owner: AuthUser, listingId: string, input: UpdateListingInput) {
    const listing = await listingsRepository.findById(listingId);
    if (!listing) {
      throw new NotFoundError("Listing not found");
    }
    const posterId = String(listing.posterId ?? "");
    if (posterId !== owner.id) {
      throw new ForbiddenError("You do not own this listing");
    }
    const status = String(listing.status ?? "");
    const publishedAt = listing.publishedAt as Date | string | null | undefined;
    if (status !== "active" || publishedAt == null || publishedAt === "") {
      throw new NotFoundError("Listing not found");
    }

    if(input.differentFields){
      const place=await ownerPlace(owner.id,String(listing.placeId));
      if(!input.expectedPlaceUpdatedAt || new Date(place.updatedAt).toISOString()!==input.expectedPlaceUpdatedAt)throw new ConflictError('Shared details changed. Refresh before saving.');
      const unitRecord=input as Record<string,unknown>;
      const placeRecord=place as Record<string,unknown>;
      const derived=['electricityCutWindows','electricityCutsStart','electricityCutsEnd','electricityHoursOn'];
      if(input.differentFields.some(key=>derived.includes(key))){
        const normalized=normalizedShared(input);
        input.electricityCutWindows=normalized.electricityCutWindows;
        input.electricityCutsStart=normalized.electricityCutsStart;
        input.electricityCutsEnd=normalized.electricityCutsEnd;
        input.electricityHoursOn=normalized.electricityHoursOn;
        input.differentFields=[...new Set([...input.differentFields,...derived])];
      }
      input.differentFields=retainedDifferentFields(input.differentFields, unitRecord, placeRecord);
      for(const key of [...Object.keys(sharedFields),'amenities']) {
        if(!input.differentFields.includes(key))unitRecord[key]=placeRecord[key];
      }
    }
    const loc = await locationCatalogService.assertSelectableArea(input.area);
    input.area = loc.canonicalArea;
    const now = new Date();
    const before = snapshotFromRow(listing);
    const write = listingWriteFromInput(input);
    const after = snapshotFromWrite(write);
    // Older clients omit this field; their saves preserve the stored bathroom choice.
    after.bathroomPrivacy = input.bathroomPrivacy ?? before.bathroomPrivacy;
    const diff = diffListingUpdate(before, after);
    if(input.differentFields){
      const changedLocation=Object.keys(locationFields).some(key=>JSON.stringify(before[key]??null)!==JSON.stringify(after[key]??null));
      const a=readSnapshotLocation(before),b=readSnapshotLocation(after);
      if(changedLocation || a?.lat!==b?.lat || a?.lng!==b?.lng)throw new ValidationError('Edit the shared location from the apartment or building on your dashboard');
    }
    const locked = lockedHardKeys(diff, publishedAt, now);
    if (locked.length > 0) {
      throw new StructuralFieldsLockedError(locked);
    }

    const withinWindow = isWithinStructuralWindow(publishedAt, now);
    const beforePin = readSnapshotLocation(before);
    const afterPin = readSnapshotLocation(after);
    const samePin =
      beforePin != null &&
      afterPin != null &&
      beforePin.lat === afterPin.lat &&
      beforePin.lng === afterPin.lng;
    // Inside the 24h window, persist the submitted pin (small corrections included).
    // After the window, a move over 25m already threw; jitter must not be written.
    const writeLocation = withinWindow && !samePin;

    await listingsRepository.updateLive(listingId, input, {
      writeLocation,
      location: loc,
      audit: {
        actor: {
          kind: "poster",
          clerkId: owner.clerkId,
          userId: owner.id,
        },
        before,
        after,
        publishedAt,
        now,
      },
    });

    const updated = await listingsRepository.findById(listingId);
    const oldRentUsd = Number(listing.monthlyRentUsd ?? 0);
    const newRentUsd = Number(updated?.monthlyRentUsd ?? input.monthlyRentUsd ?? 0);
    if (updated && newRentUsd < oldRentUsd) {
      await enqueueSavedPriceDropEvent({
        listingId,
        oldRentUsd,
        newRentUsd,
        listingTitle: String(updated.title ?? ""),
        listingArea: String(updated.area ?? ""),
        posterId,
        now,
      });
    }
    return updated;
  }

  async setAvailability(
    userId: string,
    listingId: string,
    availability: "available" | "pending" | "rented",
  ) {
    const listing = await listingsRepository.findById(listingId);
    if (!listing) {
      throw new NotFoundError("Listing not found");
    }
    const posterId = String(listing.posterId ?? "");
    if (posterId !== userId) {
      throw new ForbiddenError("You do not own this listing");
    }
    if (String(listing.status ?? "") !== "active") {
      throw new ValidationError(
        "Availability can change while the listing is live",
      );
    }
    const updated = await listingsRepository.setAvailability(
      listingId,
      userId,
      availability,
    );
    if (!updated) {
      throw new NotFoundError("Listing not found");
    }
    return updated;
  }

  async remove(posterId: string, listingId: string) {
    const listing = await listingsRepository.findById(listingId);
    if (!listing) {
      throw new NotFoundError("Listing not found");
    }
    if (String(listing.posterId ?? "") !== posterId) {
      throw new ForbiddenError("You do not own this listing");
    }
    if (String(listing.status ?? "") !== "active") {
      throw new ValidationError("Only a live listing can be deleted");
    }
    const row = await listingsRepository.deleteByOwner(listingId, posterId);
    if (!row) {
      throw new NotFoundError("Listing not found");
    }
    return { id: row.id };
  }

  async archive(posterId: string, listingId: string) {
    const row = await listingsRepository.archiveById(listingId, posterId);
    if (!row) {
      throw new NotFoundError("Active listing not found");
    }
    return listingsRepository.findById(listingId);
  }

}

export const listingsService = new ListingsService();
