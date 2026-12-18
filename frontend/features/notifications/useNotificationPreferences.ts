import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { track } from "@/features/analytics/analytics";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { api } from "@/lib/api";

export type NotificationPreferences = {
  expiryPushEnabled: boolean;
  expiryEmailEnabled: boolean;
  savedPriceDropPushEnabled: boolean;
  savedAvailabilityPushEnabled: boolean;
  campusDigestPushEnabled: boolean;
  areaAlertsPushEnabled: boolean;
};

function normalizeNotificationPreferences(
  raw: Partial<NotificationPreferences> | undefined,
): NotificationPreferences {
  return {
    expiryPushEnabled: raw?.expiryPushEnabled ?? true,
    expiryEmailEnabled: raw?.expiryEmailEnabled ?? true,
    savedPriceDropPushEnabled: raw?.savedPriceDropPushEnabled ?? true,
    savedAvailabilityPushEnabled: raw?.savedAvailabilityPushEnabled ?? true,
    campusDigestPushEnabled: raw?.campusDigestPushEnabled ?? true,
    areaAlertsPushEnabled: raw?.areaAlertsPushEnabled ?? true,
  };
}

const NOTIFICATION_PREFS_KEY = ["users", "me", "notification-preferences"] as const;

type PrefKey = keyof NotificationPreferences;

// Per-key in-flight counters prevent an older request's response or failure from
// clobbering a newer optimistic toggle on the same key or any untouched key.
const inFlightCounts: Partial<Record<PrefKey, number>> = {};

function patchKeys(patch: Partial<NotificationPreferences>): PrefKey[] {
  return (Object.keys(patch) as PrefKey[]).filter(
    (key) => patch[key] !== undefined,
  );
}

export function useNotificationPreferences(enabled = true) {
  return useQuery({
    queryKey: NOTIFICATION_PREFS_KEY,
    queryFn: async () => {
      const { data } = await api.get<{ data: Partial<NotificationPreferences> }>(
        "/api/users/me/notification-preferences",
      );
      return normalizeNotificationPreferences(data.data);
    },
    enabled,
  });
}

export function useUpdateNotificationPreferences() {
  const client = useQueryClient();
  const { refreshUser } = useAuthSession();
  return useMutation({
    mutationFn: async (patch: Partial<NotificationPreferences>) => {
      const { data } = await api.patch<{
        data: Partial<NotificationPreferences>;
      }>("/api/users/me/notification-preferences", patch);
      return normalizeNotificationPreferences(data.data);
    },
    onMutate: async (patch) => {
      await client.cancelQueries({ queryKey: NOTIFICATION_PREFS_KEY });
      const keys = patchKeys(patch);
      const current =
        client.getQueryData<NotificationPreferences>(NOTIFICATION_PREFS_KEY);
      const previousKeys: Partial<NotificationPreferences> = {};
      for (const key of keys) {
        inFlightCounts[key] = (inFlightCounts[key] ?? 0) + 1;
        if (current) {
          previousKeys[key] = current[key];
        }
      }
      if (current) {
        client.setQueryData<NotificationPreferences>(NOTIFICATION_PREFS_KEY, {
          ...current,
          ...patch,
        });
      }
      return { previousKeys, keys };
    },
    onError: (_error, _patch, context) => {
      if (!context) return;
      const revert: Partial<NotificationPreferences> = {};
      let hasRevert = false;
      for (const key of context.keys) {
        const nextCount = Math.max(0, (inFlightCounts[key] ?? 1) - 1);
        inFlightCounts[key] = nextCount;
        if (nextCount === 0 && context.previousKeys[key] !== undefined) {
          revert[key] = context.previousKeys[key];
          hasRevert = true;
        }
      }
      if (hasRevert) {
        client.setQueryData<NotificationPreferences>(
          NOTIFICATION_PREFS_KEY,
          (current) => (current ? { ...current, ...revert } : current),
        );
      }
    },
    onSuccess: (serverData, patch, context) => {
      for (const key of patchKeys(patch)) track("notification_preference_changed", { setting_key: key, enabled: Boolean(patch[key]) });
      const keys = context?.keys ?? [];
      for (const key of keys) {
        inFlightCounts[key] = Math.max(0, (inFlightCounts[key] ?? 1) - 1);
      }
      client.setQueryData<NotificationPreferences>(
        NOTIFICATION_PREFS_KEY,
        (current) => {
          if (!current) return serverData;
          const merged: NotificationPreferences = { ...current };
          for (const key of Object.keys(serverData) as PrefKey[]) {
            if ((inFlightCounts[key] ?? 0) === 0) {
              merged[key] = serverData[key];
            }
          }
          return merged;
        },
      );
      void refreshUser();
    },
  });
}
