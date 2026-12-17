import React, { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { useNetwork } from "@/features/network/NetworkProvider";
import type { NotificationPermissionState } from "@/features/notifications/notificationCooldown";
import {
  getNotificationPermissionState,
  openDeviceNotificationSettings,
  requestNotificationPermissionAndRegister,
  syncPushTokenIfGranted,
} from "@/features/notifications/notificationPermissions";
import { HostPushBlockedNoticeView } from "./NotificationViews";

export function useHostNativePushPermission() {
  const { isSignedIn } = useAuthSession();
  const { isOffline } = useNetwork();
  const [state, setState] = useState<NotificationPermissionState>("off");

  const refresh = useCallback(async () => {
    const next = await getNotificationPermissionState();
    setState(next);
    if (next === "granted" && isSignedIn && !isOffline) {
      void syncPushTokenIfGranted().catch(() => {});
    }
  }, [isSignedIn, isOffline]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (appState) => {
      if (appState === "active") {
        void refresh();
      }
    });
    return () => sub.remove();
  }, [refresh]);

  const ensurePermission = useCallback(async () => {
    const result = await requestNotificationPermissionAndRegister();
    setState(result.state);
    return result.state;
  }, []);

  return { state, ensurePermission };
}

export function HostPushStatusBanner({
  permissionState,
}: {
  permissionState: NotificationPermissionState;
}) {
  if (permissionState !== "blocked") return null;
  return (
    <HostPushBlockedNoticeView
      onOpenSettings={() => void openDeviceNotificationSettings()}
    />
  );
}
