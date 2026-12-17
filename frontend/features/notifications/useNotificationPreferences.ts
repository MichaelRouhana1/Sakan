import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { api } from "@/lib/api";

export type NotificationPreferences = {
  expiryPushEnabled: boolean;
  expiryEmailEnabled: boolean;
  savedPriceDropPushEnabled: boolean;
  savedAvailabilityPushEnabled: boolean;
  campusDigestPushEnabled: boolean;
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
  };
}

export function useNotificationPreferences(enabled = true) {
  return useQuery({
    queryKey: ["users", "me", "notification-preferences"],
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
    onSuccess: async (data) => {
      client.setQueryData(
        ["users", "me", "notification-preferences"],
        data,
      );
      await refreshUser();
    },
  });
}
