import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { listingKeys } from "./keys";
import type { HomeRankedArea } from "./homeAreas";

type Response = { data?: HomeRankedArea[] };

export function useHomeAreas() {
  return useQuery({
    queryKey: listingKeys.homeAreas(),
    queryFn: async (): Promise<HomeRankedArea[]> => {
      const { data } = await api.get<Response>("/api/listings/home-areas");
      return Array.isArray(data?.data) ? data.data : [];
    },
    staleTime: 5 * 60_000,
  });
}
