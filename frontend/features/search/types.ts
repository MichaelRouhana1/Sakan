export type SearchLabel = { en: string; ar: string };
export type SearchCenter = { lat: number; lng: number } | null;

type SuggestionBase = {
  id: string;
  label: SearchLabel;
  context: SearchLabel;
  url: string;
  center: SearchCenter;
  eligibleUnitCount?: number;
  thumbnailUrl?: string | null;
  thumbnailSource?: 'curated' | 'listing' | null;
};

export type GovernorateSuggestion = SuggestionBase & { type: 'governorate'; slug: string; canonicalAreas: string[] };
export type DistrictSuggestion = SuggestionBase & { type: 'district'; slug: string; canonicalAreas: string[] };
export type CitySuggestion = SuggestionBase & { type: 'city'; slug: string; canonicalAreas: string[] };
export type AreaSuggestion = SuggestionBase & { type: 'area'; slug: string; canonicalArea: string };
export type LocalitySuggestion = SuggestionBase & { type: 'locality'; slug: string; canonicalArea: string };
export type NeighborhoodSuggestion = SuggestionBase & { type: 'neighborhood'; slug: string; canonicalArea: string };
export type CampusSuggestion = SuggestionBase & { type: 'campus'; slug: string; nearbyRadiusMeters?: number };
export type PlaceSuggestion = SuggestionBase & { type: 'place'; canonicalArea: string };
/** OSM street or neighbourhood, searched within its parent area's radius. */
export type NearbySuggestion = SuggestionBase & {
  type: 'street' | 'hood';
  slug: string;
  canonicalArea: string;
  parentAreaId: string;
  nearbyRadiusMeters: number;
  /** Nothing within the radius: browsing falls back to the parent area. */
  fallback: { canonicalArea: string; label: SearchLabel; count: number } | null;
};

export type SearchSuggestion =
  | GovernorateSuggestion
  | DistrictSuggestion
  | CitySuggestion
  | AreaSuggestion
  | LocalitySuggestion
  | NeighborhoodSuggestion
  | CampusSuggestion
  | PlaceSuggestion
  | NearbySuggestion;

export type SearchSuggestResult = {
  query: string;
  normalizedQuery: string;
  mode: 'defaults' | 'results';
  minQueryLength: 2;
  results: SearchSuggestion[];
  sections: { topAreas: (CitySuggestion | AreaSuggestion)[]; topCampuses: CampusSuggestion[] };
};

export type SearchLocationOption = {
  id: string;
  slug: string;
  kind: 'governorate' | 'district' | 'area' | 'locality' | 'neighborhood';
  canonicalArea: string;
  label: SearchLabel;
  secondaryLabel: SearchLabel;
  secondaryKind: 'city' | 'district' | 'governorate' | 'country';
  city: SearchLabel | null;
  district: SearchLabel;
  governorate: SearchLabel | null;
  context: SearchLabel;
  center: SearchCenter;
  listingCount?: number;
};

export type SearchLocationsPage = {
  items: SearchLocationOption[];
  popular?: SearchLocationOption[];
  total: number;
  hasMore: boolean;
  nextOffset: number | null;
  query: string;
  normalizedQuery: string;
};

export type LocationTreePlace = {
  id: string;
  slug: string;
  kind: 'area' | 'locality' | 'neighborhood';
  canonicalArea: string;
  label: SearchLabel;
  secondaryLabel: SearchLabel;
  listingCount: number;
  popular: boolean;
  center: SearchCenter;
};

export type LocationTreeDistrict = {
  id: string;
  slug: string;
  governorateId: string;
  label: SearchLabel;
  listingCount: number;
  placeCount: number;
};

export type LocationTreeGovernorate = {
  id: string;
  slug: string;
  label: SearchLabel;
  isBeirut: boolean;
  listingCount: number;
  placeCount: number;
  districts: LocationTreeDistrict[];
  neighborhoods: LocationTreePlace[];
  popularNeighborhoods: LocationTreePlace[];
};

export type LocationTreeResponse = {
  governorates: LocationTreeGovernorate[];
  totalActiveListings: number;
};

export type SearchAreaOption = {
  id: string;
  slug: string;
  canonicalArea: string;
  label: SearchLabel;
  city: SearchLabel;
  district: SearchLabel;
  context: SearchLabel;
  center: SearchCenter;
  aliases: string[];
};
