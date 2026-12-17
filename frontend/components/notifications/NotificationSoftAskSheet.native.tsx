import React, { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NotificationSoftAskView } from "./NotificationViews";
import {
  canShowSoftAskForUser,
  dismissSoftAskForUser,
  markSoftAskShown,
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

  useEffect(() => {
    let alive = true;
    return subscribeSoftAskPrompts((request) => {
      void (async () => {
        const eligible = await canShowSoftAskForUser(request.userId);
        if (!alive || !eligible) return;
        markSoftAskShown();
        setActive(request);
      })();
    });
  }, []);

  const handleNotNow = async () => {
    if (!active || busy) return;
    const userId = active.userId;
    setActive(null);
    await dismissSoftAskForUser(userId);
  };

  const handleTurnOn = async () => {
    if (!active || busy) return;
    setBusy(true);
    try {
      await requestNotificationPermissionAndRegister();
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
