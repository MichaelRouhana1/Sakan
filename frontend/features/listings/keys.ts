import type { ListingSort } from "@/components/listings/ListingSortControl";
import type {
  ElectricityStatus,
  ListingType,
  WaterStatus,
} from "@/types/listing";

/**
 * List query filters. Wire format to the API is comma-separated strings
 * (see useListings) — never Axios array serialization.
 */
export type ListingListFilters = {
  city?: string;
  placeId?: string;
  /** Street/neighbourhood id; sent with `kind` and its radiusKm. */
  locationId?: string;
  locationKind?: "street" | "hood";
  areas?: string[];
  governorates?: string[];
  districts?: string[];
  universitySlugs?: string[];
  campusId?: string;
  institutionSlug?: string;
  q?: string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  sort?: ListingSort;
  matcher?: import("@/features/matcher/types").MatcherPreferences;
  page?: number;
  pageSize?: number;
  view?: "list" | "map";
  electricity?: ElectricityStatus[];
  water?: WaterStatus[];
  /** When true, require wifi_included. */
  wifiIncluded?: boolean;
  listingTypes?: ListingType[];
  minRentUsd?: number;
  maxRentUsd?: number;
  /** When true, require target_audience = students_only. */
  studentsOnly?: boolean;
  /** boys_only / girls_only — empty = any gender. */
  genderRestrictions?: ("boys_only" | "girls_only")[];
};

export const listingKeys = {
  all: ["listings"] as const,
  lists: () => [...listingKeys.all, "list"] as const,
  list: (filters: ListingListFilters) =>
    [...listingKeys.lists(), filters] as const,
  homePopular: () => [...listingKeys.all, "home-popular"] as const,
  homeAreas: () => [...listingKeys.all, "home-areas"] as const,
  details: () => [...listingKeys.all, "detail"] as const,
  detail: (id: string) => [...listingKeys.details(), id] as const,
  nearby: (id: string) => [...listingKeys.detail(id), "nearby"] as const,
  similar: (id: string, limit = 10) =>
    [...listingKeys.detail(id), "similar", limit] as const,
  batch: (ids: readonly string[]) =>
    [...listingKeys.all, "batch", ids] as const,
  recentlyViewedIds: (scope: string) =>
    [...listingKeys.all, "recently-viewed-ids", scope] as const,
  hostAnalytics: () => [...listingKeys.all, "host-analytics"] as const,
  listingAnalytics: (id: string) =>
    [...listingKeys.detail(id), "analytics"] as const,
};
