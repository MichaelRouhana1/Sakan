import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { SearchAreaOption } from "./types";

export const searchAreasKey = ["search", "areas"] as const;

export function useSearchAreas() {
  return useQuery({
    queryKey: searchAreasKey,
    staleTime: 5 * 60_000,
    queryFn: async ({ signal }): Promise<SearchAreaOption[]> => {
      const { data } = await api.get<{ data: SearchAreaOption[] }>(
        "/api/search/areas",
        { signal },
      );
      return data.data;
    },
  });
}
