import * as Notifications from "expo-notifications";
import { useRootNavigationState, useRouter } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { useNetwork } from "@/features/network/NetworkProvider";
import { isTransportError } from "@/lib/networkError";
import {
  ensureAndroidNotificationChannels,
  ensureNotificationCategories,
  syncPushTokenIfGranted,
} from "./notificationPermissions";
import { safeNotificationPath } from "./notificationRoutes";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export function NotificationBootstrap() {
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();
  const navReady = Boolean(rootNavigationState?.key);
  const { isSignedIn, isLoading: authLoading, user } = useAuthSession();
  const { isOnline, subscribeReconnect } = useNetwork();
  const lastResponseId = useRef<string | null>(null);
  const pendingRouteRef = useRef<string | null>(null);
  const pendingPushSyncRef = useRef(false);
  const navReadyRef = useRef(navReady);
  const authLoadingRef = useRef(authLoading);

  navReadyRef.current = navReady;
  authLoadingRef.current = authLoading;

  // Ensure Android 13+ channels & action categories exist on startup,
  // before any permission dialog or incoming push arrives.
  useEffect(() => {
    void ensureAndroidNotificationChannels().catch(() => {});
    void ensureNotificationCategories().catch(() => {});
  }, []);

  const runSilentSync = useCallback(async () => {
    if (!isSignedIn || !user?.id) return;
    if (!isOnline) {
      pendingPushSyncRef.current = true;
      return;
    }
    try {
      await syncPushTokenIfGranted();
      pendingPushSyncRef.current = false;
    } catch (error) {
      if (isTransportError(error)) {
        pendingPushSyncRef.current = true;
        return;
      }
      console.warn("Silent push token sync failed", error);
    }
  }, [isOnline, isSignedIn, user?.id]);

  // Silently sync push token for ANY signed-in user ONLY when OS permission is already granted.
  // NEVER calls requestPermissionsAsync() on launch or sign-in.
  useEffect(() => {
    void runSilentSync();
  }, [runSilentSync]);

  // Retry deferred token sync once back online.
  useEffect(() => {
    return subscribeReconnect(() => {
      if (!pendingPushSyncRef.current) return;
      void runSilentSync();
    });
  }, [subscribeReconnect, runSilentSync]);

  // Re-sync when returning to the foreground (e.g. after toggling permission in OS Settings).
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        void runSilentSync();
      }
    });
    return () => subscription.remove();
  }, [runSilentSync]);

  // Flush any cold-start notification deep link once navigation and auth bootstrap finish.
  useEffect(() => {
    if (!navReady || authLoading) return;
    const pending = pendingRouteRef.current;
    if (!pending) return;
    pendingRouteRef.current = null;
    router.push(pending as never);
  }, [navReady, authLoading, router]);

  useEffect(() => {
    function open(response: Notifications.NotificationResponse | null) {
      if (!response) return;
      const id = response.notification.request.identifier;
      if (lastResponseId.current === id) return;
      const data = response.notification.request.content.data as
        | Record<string, unknown>
        | undefined;
      const target = safeNotificationPath(data?.path, {
        actionIdentifier: response.actionIdentifier,
        cycleExpiresAt: data?.cycleExpiresAt,
      });
      if (!target) return;
      lastResponseId.current = id;
      if (navReadyRef.current && !authLoadingRef.current) {
        router.push(target as never);
      } else {
        pendingRouteRef.current = target;
      }
    }

    void Notifications.getLastNotificationResponseAsync()
      .then(open)
      .catch(() => {});
    const subscription =
      Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [router]);

  return null;
}
