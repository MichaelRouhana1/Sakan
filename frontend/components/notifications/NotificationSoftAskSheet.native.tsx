import React, { useEffect, useState } from "react";
import { track } from "@/features/analytics/analytics";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NotificationSoftAskView } from "./NotificationViews";
import {
  canShowSoftAskForUser,
  dismissSoftAskForUser,
  markSoftAskShown,
  readSoftAskRecord,
  requestNotificationPermissionAndRegister,
} from "@/features/notifications/notificationPermissions";
import {
  subscribeSoftAskPrompts,
  type SoftAskRequest,
} from "@/features/notifications/notificationPromptStore";

export function NotificationSoftAskSheet() {
  const insets = useSafeAreaInsets();
  const [active, setActive] = useState<SoftAskRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [dismissals, setDismissals] = useState(0);

  useEffect(() => {
    let alive = true;
    return subscribeSoftAskPrompts((request) => {
      void (async () => {
        const eligible = await canShowSoftAskForUser(request.userId);
        if (!alive || !eligible) return;
        const record = await readSoftAskRecord(request.userId);
        if (!alive) return;
        const trigger = request.trigger === "listing_published" ? "post_publish_landlord" : request.trigger;
        setDismissals(record.dismissals);
        track("notification_soft_ask_shown", { trigger, dismiss_count_prior: record.dismissals });
        markSoftAskShown();
        setActive(request);
      })();
    });
  }, []);

  const handleNotNow = async () => {
    if (!active || busy) return;
    const userId = active.userId;
    setActive(null);
    const record = await dismissSoftAskForUser(userId);
    track("notification_soft_ask_declined", { trigger: active.trigger === "listing_published" ? "post_publish_landlord" : active.trigger, dismiss_count_after: record.dismissals });
  };

  const handleTurnOn = async () => {
    if (!active || busy) return;
    setBusy(true);
    try {
      const result = await requestNotificationPermissionAndRegister();
      track("notification_soft_ask_accepted", { trigger: active.trigger === "listing_published" ? "post_publish_landlord" : active.trigger, os_permission_result: result.state === "granted" ? "granted" : result.state === "blocked" ? "denied" : "undetermined" });
    } finally {
      setBusy(false);
      setActive(null);
    }
  };

  if (!active) return null;

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={() => {
        void handleNotNow();
      }}
    >
      <View style={styles.overlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss notification prompt"
          style={styles.scrim}
          onPress={() => {
            void handleNotNow();
          }}
        />
        <View
          style={[
            styles.sheetDock,
            { paddingBottom: Math.max(0, insets.bottom - 8) },
          ]}
        >
          <NotificationSoftAskView
            trigger={active.trigger}
            campusName={active.campusName}
            busy={busy}
            onTurnOn={() => void handleTurnOn()}
            onNotNow={() => void handleNotNow()}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(18, 24, 38, 0.42)",
  },
  scrim: {
    flex: 1,
  },
  sheetDock: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
});
