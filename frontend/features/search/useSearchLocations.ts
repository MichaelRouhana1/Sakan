import { useEffect, useMemo, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Platform } from "react-native";
import { api } from "@/lib/api";
import type {
  LocationTreeResponse,
  SearchLocationOption,
  SearchLocationsPage,
} from "./types";

const PAGE_SIZE = 50;

export const searchLocationsKeys = {
  picker: (q: string) => ["search", "locations", "picker", q] as const,
  filterSearch: (q: string) => ["search", "locations", "filter", "search", q] as const,
  district: (districtId: string) => ["search", "locations", "filter", "district", districtId] as const,
  tree: () => ["search", "locations", "tree"] as const,
  byCanonicalArea: (area: string) => ["search", "locations", "canonical", area.toLowerCase()] as const,
};

function useDebouncedQuery(value: string, delayMs: number): string {
  const trimmed = value.trim();
  const [debounced, setDebounced] = useState(trimmed);
  useEffect(() => {
    if (trimmed === "") {
      setDebounced("");
      return;
    }
    const timer = setTimeout(() => setDebounced(trimmed), delayMs);
    return () => clearTimeout(timer);
  }, [trimmed, delayMs]);
  return debounced;
}

export function useSearchLocations(query: string, enabled = true) {
  const trimmed = query.trim();
  const debouncedQuery = useDebouncedQuery(trimmed, 150);

  const result = useInfiniteQuery({
    queryKey: searchLocationsKeys.picker(debouncedQuery),
    enabled,
    initialPageParam: 0,
    staleTime: debouncedQuery ? 60_000 : 5 * 60_000,
    queryFn: async ({ pageParam, signal }): Promise<SearchLocationsPage> => {
      const { data } = await api.get<{ data: SearchLocationsPage }>(
        "/api/search/locations",
        {
          params: {
            scope: "picker",
            q: debouncedQuery,
            limit: PAGE_SIZE,
            offset: pageParam,
          },
          signal,
        },
      );
      return data.data;
    },
    getNextPageParam: (lastPage) => lastPage.nextOffset ?? undefined,
  });

  const items = useMemo(() => {
    const seen = new Set<string>();
    const out: SearchLocationOption[] = [];
    for (const page of result.data?.pages ?? []) {
      for (const item of page.items) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        out.push(item);
      }
    }
    return out;
  }, [result.data]);

  const total = result.data?.pages[0]?.total ?? items.length;
  const isDebouncing = trimmed !== debouncedQuery;

  return {
    ...result,
    items,
    total,
    debouncedQuery,
    isSearching: debouncedQuery.length > 0,
    isDebouncing,
  };
}

/** Drill-down tree (8 governorates with Beirut first, districts A–Z, Beirut neighborhoods A–Z, live counts). */
export function useLocationTree(enabled = true) {
  return useQuery({
    queryKey: searchLocationsKeys.tree(),
    enabled:
      enabled && (Platform.OS !== "web" || typeof window !== "undefined"),
    staleTime: 60_000,
    queryFn: async ({ signal }): Promise<LocationTreeResponse> => {
      const { data } = await api.get<{ data: LocationTreeResponse }>(
        "/api/search/locations/tree",
        { signal },
      );
      return data.data;
    },
  });
}

/**
 * Compute live location coverage counts (governorates, districts, selectable
 * active locations) from `/api/search/locations/tree`.
 * Note: Beirut is both a governorate and a single district in `search_locations`
 * (`tree` sets `isBeirut: true` and `districts: []`).
 */
export function summarizeLocationCoverage(
  tree: LocationTreeResponse | undefined,
): { governorates: number; districts: number; selectableLocations: number } | null {
  if (!tree || !Array.isArray(tree.governorates) || tree.governorates.length === 0) {
    return null;
  }
  const governorates = tree.governorates.length;
  const districts = tree.governorates.reduce(
    (sum, gov) => sum + (gov.isBeirut ? 1 : gov.districts.length),
    0,
  );
  const selectableLocations = tree.governorates.reduce(
    (sum, gov) => sum + (Number(gov.placeCount) || 0),
    0,
  );
  if (governorates <= 0 || districts <= 0 || selectableLocations <= 0) {
    return null;
  }
  return { governorates, districts, selectableLocations };
}

/** Drill-down Level 2: popular towns + all towns A–Z with listing counts inside a district. */
export function useDistrictLocations(districtId: string | null | undefined) {
  const id = districtId?.trim() ?? "";
  return useQuery({
    queryKey: searchLocationsKeys.district(id),
    enabled: id.length > 0,
    staleTime: 60_000,
    queryFn: async ({ signal }): Promise<SearchLocationsPage> => {
      const { data } = await api.get<{ data: SearchLocationsPage }>(
        "/api/search/locations",
        {
          params: {
            scope: "filter",
            districtId: id,
            limit: 350,
          },
          signal,
        },
      );
      return data.data;
    },
  });
}

/** Search box inside area filter: searches all 1,585+ places, 26 districts & 8 governorates via alias engine. */
export function useFilterLocationSearch(query: string, enabled = true) {
  const trimmed = query.trim();
  const debouncedQuery = useDebouncedQuery(trimmed, 150);

  const result = useQuery({
    queryKey: searchLocationsKeys.filterSearch(debouncedQuery),
    enabled: enabled && debouncedQuery.length > 0,
    staleTime: 60_000,
    queryFn: async ({ signal }): Promise<SearchLocationsPage> => {
      const { data } = await api.get<{ data: SearchLocationsPage }>(
        "/api/search/locations",
        {
          params: {
            scope: "filter",
            q: debouncedQuery,
            limit: 40,
            offset: 0,
          },
          signal,
        },
      );
      return data.data;
    },
  });

  return {
    ...result,
    items: result.data?.items ?? [],
    total: result.data?.total ?? 0,
    debouncedQuery,
    isDebouncing: trimmed !== debouncedQuery,
  };
}

export function useSearchLocationByArea(canonicalArea: string | null | undefined) {
  const trimmed = canonicalArea?.trim() ?? "";
  return useQuery({
    queryKey: searchLocationsKeys.byCanonicalArea(trimmed),
    enabled: trimmed.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async ({ signal }): Promise<SearchLocationOption | null> => {
      const { data } = await api.get<{ data: SearchLocationsPage }>(
        "/api/search/locations",
        {
          params: {
            scope: "picker",
            canonicalArea: trimmed,
          },
          signal,
        },
      );
      return data.data.items[0] ?? null;
    },
  });
}

export async function detectLocationFromPin(
  lat: number,
  lng: number,
  signal?: AbortSignal,
): Promise<SearchLocationOption | null> {
  const { data } = await api.get<{ data: SearchLocationOption | null }>(
    "/api/search/locations/detect",
    {
      params: { lat, lng },
      signal,
    },
  );
  return data.data ?? null;
}
