import { z } from 'zod';

export const searchSuggestQuerySchema = z.object({
  q: z.string().trim().refine(value => [...value].length <= 64, 'q must be at most 64 characters').default(''),
  limit: z.coerce.number().int().min(1).max(20).default(10),
});
export type SearchSuggestQuery = z.infer<typeof searchSuggestQuerySchema>;

export const searchLocationsQuerySchema = z.object({
  scope: z.enum(['picker', 'filter']).default('picker'),
  q: z.string().trim().refine(value => [...value].length <= 64, 'q must be at most 64 characters').default(''),
  limit: z.coerce.number().int().min(1).max(350).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  canonicalArea: z.string().trim().max(128).optional(),
  districtId: z.string().trim().max(128).optional(),
  governorateId: z.string().trim().max(128).optional(),
});
export type SearchLocationsQuery = z.infer<typeof searchLocationsQuerySchema>;

export const searchDetectLocationQuerySchema = z.object({
  lat: z.coerce.number().min(33.05).max(34.7),
  lng: z.coerce.number().min(35.05).max(36.65),
});
export type SearchDetectLocationQuery = z.infer<typeof searchDetectLocationQuerySchema>;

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
/** Street or OSM neighbourhood: "N places near X", or the parent area's count when nothing is within the radius. */
export type NearbySuggestion = SuggestionBase & {
  type: 'street' | 'hood';
  slug: string;
  canonicalArea: string;
  parentAreaId: string;
  nearbyRadiusMeters: number;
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
  /** City for neighborhoods (e.g. Hamra · Beirut), District for towns (e.g. Broummana · Matn, Halba · Akkar). */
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
  /** Beirut skips districts and goes straight to its neighborhoods A–Z. */
  neighborhoods: LocationTreePlace[];
  /** Popular Beirut neighborhoods (active listings or student hubs, max 10). */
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

export const searchRecentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('governorate'), id: z.string().max(128).regex(/^gov:[a-z0-9]+(?:-[a-z0-9]+)*$/) }).strict(),
  z.object({ type: z.literal('district'), id: z.string().max(128).regex(/^dist:[a-z0-9]+(?:-[a-z0-9]+)*$/) }).strict(),
  z.object({ type: z.literal('city'), id: z.string().max(128).regex(/^city:[a-z0-9]+(?:-[a-z0-9]+)*$/) }).strict(),
  z.object({ type: z.literal('area'), id: z.string().max(128).regex(/^area:[a-z0-9]+(?:-[a-z0-9]+)*$/) }).strict(),
  z.object({ type: z.literal('locality'), id: z.string().max(128).regex(/^loc:[a-z0-9]+(?:-[a-z0-9]+)*$/) }).strict(),
  z.object({ type: z.literal('neighborhood'), id: z.string().max(128).regex(/^nbhd:[a-z0-9]+(?:-[a-z0-9]+)*$/) }).strict(),
  z.object({ type: z.literal('campus'), id: z.uuid() }).strict(),
  z.object({ type: z.literal('place'), id: z.uuid() }).strict(),
  z.object({ type: z.literal('street'), id: z.string().max(128).regex(/^street:[a-z0-9]+(?:-[a-z0-9]+)*$/) }).strict(),
  z.object({ type: z.literal('hood'), id: z.string().max(128).regex(/^hood:[a-z0-9]+(?:-[a-z0-9]+)*$/) }).strict(),
]);
export type SearchRecentInput = z.infer<typeof searchRecentSchema>;
