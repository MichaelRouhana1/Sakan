import type { ListingSort } from "@/components/listings/ListingSortControl";
import type { SearchMode } from "@/components/listings/SearchModeToggle";
import type { BrowseFiltersValue } from "@/lib/browseFiltersValue";
import type { ListingListFilters } from "@/features/listings/keys";

/** Shared filter → API param mapping for browse (native + web). */
export function toListFilters(
  mode: SearchMode,
  browse: BrowseFiltersValue,
  sort: ListingSort,
): ListingListFilters {
  const property: ListingListFilters = {
    city: browse.city ?? undefined,
    placeId: browse.placeId ?? undefined,
    locationId: browse.locationId ?? undefined,
    locationKind: browse.locationId ? browse.locationKind ?? undefined : undefined,
    sort,
    electricity:
      browse.electricity.length > 0 ? browse.electricity : undefined,
    water: browse.water.length > 0 ? browse.water : undefined,
    listingTypes:
      browse.listingTypes.length > 0 ? browse.listingTypes : undefined,
    wifiIncluded: browse.wifiIncluded ? true : undefined,
    minRentUsd: browse.minRentUsd ?? undefined,
    maxRentUsd: browse.maxRentUsd ?? undefined,
    studentsOnly: browse.studentsOnly ? true : undefined,
    genderRestrictions:
      browse.genderRestrictions.length > 0
        ? browse.genderRestrictions
        : undefined,
    q: browse.q?.trim() ? browse.q.trim() : undefined,
    campusId: browse.campusId ?? undefined,
    institutionSlug:
      !browse.campusId && browse.universitySlugs.length === 0 && browse.institutionSlug
        ? browse.institutionSlug
        : undefined,
    radiusKm: browse.radiusKm ?? undefined,
  };
  const areas = browse.areas.length > 0 ? browse.areas : undefined;
  const governorates = browse.governorates.length > 0 ? browse.governorates : undefined;
  const districts = browse.districts.length > 0 ? browse.districts : undefined;

  if (browse.campusId || browse.universitySlugs.length > 0 || browse.institutionSlug) {
    return {
      universitySlugs:
        browse.universitySlugs.length > 0
          ? browse.universitySlugs
          : undefined,
      areas,
      governorates,
      districts,
      ...property,
    };
  }
  if (mode === "standard") {
    return { areas, governorates, districts, sort, ...property };
  }
  if (browse.universitySlugs.length > 0) {
    return {
      universitySlugs: browse.universitySlugs,
      areas,
      governorates,
      districts,
      ...property,
    };
  }
  return { areas, governorates, districts, sort, ...property };
}
