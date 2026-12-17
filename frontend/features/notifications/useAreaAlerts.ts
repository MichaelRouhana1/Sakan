import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { SearchLocationOption } from "@/features/search/types";

export const MAX_AREA_ALERTS = 3;

export const AREA_ALERTS_QUERY_KEY = ["users", "me", "area-alerts"] as const;

export type AreaAlertItem = {
  id: string;
  locationId: string;
  canonicalArea: string;
  nameEn: string;
  nameAr: string;
  contextEn: string;
  contextAr: string;
  createdAt: string;
};

export function useAreaAlerts(enabled = true) {
  return useQuery({
    queryKey: AREA_ALERTS_QUERY_KEY,
    enabled,
    queryFn: async (): Promise<AreaAlertItem[]> => {
      const { data } = await api.get<{ data: AreaAlertItem[] }>(
        "/api/users/me/area-alerts",
      );
      return Array.isArray(data.data) ? data.data : [];
    },
  });
}

export function useAddAreaAlert() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (location: SearchLocationOption): Promise<AreaAlertItem> => {
      const { data } = await api.post<{ data: AreaAlertItem }>(
        "/api/users/me/area-alerts",
        { locationId: location.id },
      );
      return data.data;
    },
    onMutate: async (location) => {
      await client.cancelQueries({ queryKey: AREA_ALERTS_QUERY_KEY });
      const previous =
        client.getQueryData<AreaAlertItem[]>(AREA_ALERTS_QUERY_KEY) ?? [];
      if (previous.some((item) => item.locationId === location.id)) {
        return { previous, tempId: null as string | null };
      }
      const tempId = `optimistic:${location.id}`;
      const optimistic: AreaAlertItem = {
        id: tempId,
        locationId: location.id,
        canonicalArea: location.canonicalArea,
        nameEn: location.label.en,
        nameAr: location.label.ar,
        contextEn: location.context.en,
        contextAr: location.context.ar,
        createdAt: new Date().toISOString(),
      };
      client.setQueryData<AreaAlertItem[]>(AREA_ALERTS_QUERY_KEY, [
        ...previous,
        optimistic,
      ]);
      return { previous, tempId };
    },
    onError: (_err, _location, context) => {
      if (!context?.tempId) return;
      client.setQueryData<AreaAlertItem[]>(AREA_ALERTS_QUERY_KEY, (current) =>
        (current ?? []).filter((item) => item.id !== context.tempId),
      );
    },
    onSuccess: (saved, _location, context) => {
      client.setQueryData<AreaAlertItem[]>(AREA_ALERTS_QUERY_KEY, (current) => {
        const list = current ?? [];
        const withoutTemp = list.filter(
          (item) =>
            item.id !== context?.tempId &&
            item.id !== saved.id &&
            item.locationId !== saved.locationId,
        );
        return [...withoutTemp, saved];
      });
    },
  });
}

export function useRemoveAreaAlert() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (alertId: string) => {
      await api.delete(`/api/users/me/area-alerts/${encodeURIComponent(alertId)}`);
      return alertId;
    },
    onMutate: async (alertId) => {
      await client.cancelQueries({ queryKey: AREA_ALERTS_QUERY_KEY });
      const previous =
        client.getQueryData<AreaAlertItem[]>(AREA_ALERTS_QUERY_KEY) ?? [];
      const removedIndex = previous.findIndex((item) => item.id === alertId);
      const removed = removedIndex >= 0 ? previous[removedIndex] : null;
      client.setQueryData<AreaAlertItem[]>(
        AREA_ALERTS_QUERY_KEY,
        previous.filter((item) => item.id !== alertId),
      );
      return { removed, removedIndex };
    },
    onError: (_err, _alertId, context) => {
      if (!context?.removed) return;
      client.setQueryData<AreaAlertItem[]>(AREA_ALERTS_QUERY_KEY, (current) => {
        const list = current ?? [];
        if (list.some((item) => item.id === context.removed!.id)) return list;
        const next = [...list];
        const idx = Math.max(0, Math.min(context.removedIndex, next.length));
        next.splice(idx, 0, context.removed!);
        return next;
      });
    },
  });
}
