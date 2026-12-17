import type { NotificationPermissionState } from "@/features/notifications/notificationCooldown";

export function useHostNativePushPermission() {
  return {
    state: "unsupported" as NotificationPermissionState,
    ensurePermission: async (): Promise<NotificationPermissionState> =>
      "unsupported",
  };
}

export function HostPushStatusBanner(_props: {
  permissionState: NotificationPermissionState;
}) {
  return null;
}
