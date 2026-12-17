import React, { useCallback, useEffect, useState } from "react";
import {
  AppState,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ConnectionErrorState } from "@/components/network/ConnectionErrorState";
import { MaintenanceReadOnlyNotice } from "@/components/network/MaintenanceNotice";
import { ListRowsSkeleton } from "@/components/network/SkeletonPulse";
import {
  CollapsingHeaderBar,
  useCollapsingHeader,
} from "@/components/ui/CollapsingHeader";
import { Studently } from "@/constants/theme";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { useNetwork } from "@/features/network/NetworkProvider";
import { useServiceStatus } from "@/features/network/ServiceStatusProvider";
import { useConnectionLoadState } from "@/features/network/useConnectionLoadState";
import type { NotificationPermissionState } from "@/features/notifications/notificationCooldown";
import {
  getNotificationPermissionState,
  openDeviceNotificationSettings,
  requestNotificationPermissionAndRegister,
  syncPushTokenIfGranted,
} from "@/features/notifications/notificationPermissions";
import {
  useNotificationPreferences,
  useUpdateNotificationPreferences,
  type NotificationPreferences,
} from "@/features/notifications/useNotificationPreferences";
import { NotificationSettingsView } from "./NotificationViews";

const SURFACE = {
  ground: "#FFFFFF",
  divider: "#ECEAE6",
  ink: "#1A1A1A",
  muted: "#5E5A55",
  pressed: "#F2F0EC",
} as const;

export function NotificationSettingsSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { isSignedIn, user } = useAuthSession();
  const { isOffline, reportOfflineFailure } = useNetwork();
  const { isMaintenance } = useServiceStatus();
  const header = useCollapsingHeader({ defaultThreshold: 44, extraTopOffset: 8 });

  const [permissionState, setPermissionState] =
    useState<NotificationPermissionState>("off");
  const [requestingPermission, setRequestingPermission] = useState(false);

  const prefsQuery = useNotificationPreferences(visible && isSignedIn);
  const updatePrefs = useUpdateNotificationPreferences();

  const connection = useConnectionLoadState({
    enabled: visible && isSignedIn,
    isLoading: prefsQuery.isLoading,
    isError: prefsQuery.isError,
    error: prefsQuery.error,
    fetchStatus: prefsQuery.fetchStatus,
    hasData: Boolean(prefsQuery.data),
    onRetry: () => prefsQuery.refetch(),
    claimPersistentToast: false,
  });

  const refreshPermissionState = useCallback(async () => {
    const state = await getNotificationPermissionState();
    setPermissionState(state);
    if (state === "granted" && isSignedIn && !isOffline) {
      void syncPushTokenIfGranted().catch(() => {});
    }
  }, [isSignedIn, isOffline]);

  useEffect(() => {
    if (!visible) {
      header.reset();
      return;
    }
    void refreshPermissionState();
  }, [visible, header.reset, refreshPermissionState]);

  // Re-check OS permission whenever the user returns from iOS/Android Settings.
  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        void refreshPermissionState();
      }
    });
    return () => sub.remove();
  }, [visible, refreshPermissionState]);

  const handleTurnOn = async () => {
    if (requestingPermission) return;
    setRequestingPermission(true);
    try {
      const result = await requestNotificationPermissionAndRegister();
      setPermissionState(result.state);
    } finally {
      setRequestingPermission(false);
    }
  };

  const handleToggle = (patch: Partial<NotificationPreferences>) => {
    if (isMaintenance) return;
    if (isOffline) {
      reportOfflineFailure({
        force: true,
        message: "You’re offline. Connect to update notification settings.",
      });
      return;
    }
    const isPushPatch =
      patch.savedPriceDropPushEnabled !== undefined ||
      patch.savedAvailabilityPushEnabled !== undefined ||
      patch.campusDigestPushEnabled !== undefined ||
      patch.expiryPushEnabled !== undefined;
    if (isPushPatch && permissionState !== "granted") {
      return;
    }
    updatePrefs.mutate(patch);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.sheetRoot,
          { paddingTop: Platform.OS === "ios" ? 10 : insets.top + 8 },
        ]}
      >
        <CollapsingHeaderBar
          controller={header}
          title="Notifications"
          variant="bar"
          backgroundColor={SURFACE.ground}
          borderColor={SURFACE.divider}
          titleColor={SURFACE.ink}
          testID="notifications-sheet-header"
          right={
            <Pressable
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close Notifications"
              style={({ pressed }) => [
                styles.sheetCloseBtn,
                pressed && styles.pressedOpacity,
              ]}
            >
              <Ionicons name="close" size={20} color={SURFACE.ink} />
            </Pressable>
          }
        />

        <Animated.ScrollView
          onScroll={header.onScroll}
          scrollEventThrottle={header.scrollEventThrottle}
          contentContainerStyle={[
            styles.sheetScrollContent,
            { paddingBottom: Math.max(36, insets.bottom + 24) },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.sheetHeaderBlock}>
            <Animated.Text
              style={[styles.sheetTitle, header.largeTitleStyle]}
              onLayout={header.onLargeTitleLayout}
              accessibilityRole="header"
            >
              Notifications
            </Animated.Text>
            <Text style={styles.sheetSub}>
              Choose which alerts Studently can send to this phone.
            </Text>
          </View>

          {isMaintenance ? (
            <MaintenanceReadOnlyNotice style={{ marginBottom: 16 }} />
          ) : null}

          {connection.phase === "skeleton" ? (
            <ListRowsSkeleton rows={4} />
          ) : connection.phase === "offline_error" ||
            connection.phase === "server_error" ||
            connection.phase === "client_error" ? (
            <ConnectionErrorState
              compact
              variant={
                connection.phase === "offline_error"
                  ? "offline"
                  : "server_error"
              }
              onAction={() => void connection.handleRetry()}
            />
          ) : prefsQuery.data ? (
            <NotificationSettingsView
              permissionState={permissionState}
              preferences={prefsQuery.data}
              isPoster={user?.role === "poster"}
              campusName={user?.campus?.displayName ?? null}
              requestingPermission={requestingPermission}
              updating={updatePrefs.isPending}
              disabled={isMaintenance || isOffline}
              statusHint={
                isOffline
                  ? "Connect to the internet to change alert preferences."
                  : null
              }
              onTurnOn={() => void handleTurnOn()}
              onOpenSettings={() => void openDeviceNotificationSettings()}
              onToggle={handleToggle}
            />
          ) : null}
        </Animated.ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheetRoot: {
    flex: 1,
    backgroundColor: SURFACE.ground,
  },
  sheetCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F7F6F3",
  },
  pressedOpacity: {
    opacity: 0.72,
  },
  sheetScrollContent: {
    paddingHorizontal: 24,
    paddingTop: 10,
  },
  sheetHeaderBlock: {
    marginBottom: 20,
    gap: 6,
  },
  sheetTitle: {
    fontFamily: Studently.type.display,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
    color: SURFACE.ink,
  },
  sheetSub: {
    fontFamily: Studently.type.body,
    fontSize: 15,
    lineHeight: 22,
    color: SURFACE.muted,
  },
});
