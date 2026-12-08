import React, { useEffect, useRef } from "react";
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NETWORK_COPY } from "@/features/network/networkConfig";
import { useNetwork } from "@/features/network/NetworkProvider";
import { useIsMobileFooterVisible } from "@/features/navigation/mobileFooterStore";
import { renderAboveModals } from "@/components/network/webPortal";
import { Studently } from "@/constants/theme";
import { studentlyShadow } from "@/lib/studentlyShadow";
import { useReducedMotion } from "@/lib/useReducedMotion";

function AlertDot() {
  return (
    <View style={styles.alertDot} accessible={false}>
      <Text style={styles.alertBang}>!</Text>
    </View>
  );
}

/**
 * Full-layout failure toast anchored above the tab bar on mobile or centered
 * at the bottom on desktop (well clear of the bottom-left scale toggle).
 * Strictly single-instance; automatically yields when a modal hosts its own
 * compact toast so two toasts never stack.
 */
export function GlobalConnectionToast() {
  const { toast, hasModalToastHost, dismissToast, refreshConnectivity } =
    useNetwork();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const mobileFooterVisible = useIsMobileFooterVisible();
  const reduced = useReducedMotion();
  const anim = useRef(new Animated.Value(0)).current;

  const shouldShow = toast.visible && !hasModalToastHost;
  const [mounted, setMounted] = React.useState(shouldShow);

  useEffect(() => {
    if (shouldShow) {
      setMounted(true);
      if (reduced) {
        anim.setValue(1);
        return;
      }
      Animated.timing(anim, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== "web",
      }).start();
      return;
    }
    if (!mounted) return;
    if (reduced) {
      anim.setValue(0);
      setMounted(false);
      return;
    }
    Animated.timing(anim, {
      toValue: 0,
      duration: 160,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [shouldShow, reduced, anim, mounted]);

  if (!mounted) return null;

  const isDesktopWeb = Platform.OS === "web" && width >= 768;
  // Clear bottom tab bar on mobile web & native; centered on desktop so it
  // never overlaps the bottom-left DesktopScaleToggle or bottom-right FAB.
  const bottomOffset =
    Platform.OS === "web"
      ? isDesktopWeb
        ? 24
        : mobileFooterVisible
          ? 96
          : 20
      : Math.max(insets.bottom + 76, 86);

  const handleRetryPress = () => {
    if (toast.onRetry) {
      toast.onRetry();
      return;
    }
    void refreshConnectivity();
  };

  const node = (
    <View
      pointerEvents="box-none"
      style={[
        styles.overlayRoot,
        { bottom: bottomOffset },
        isDesktopWeb && styles.overlayDesktop,
      ]}
    >
      <Animated.View
        testID="connection-failure-toast"
        accessibilityRole="alert"
        accessibilityLiveRegion="assertive"
        style={[
          styles.card,
          isDesktopWeb && styles.cardDesktop,
          {
            opacity: anim,
            transform: reduced
              ? []
              : [
                  {
                    translateY: anim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [12, 0],
                    }),
                  },
                ],
          },
        ]}
      >
        <View style={styles.topRow}>
          <AlertDot />
          <Text style={styles.message}>{toast.message}</Text>
          <Pressable
            testID="connection-toast-dismiss"
            accessibilityRole="button"
            accessibilityLabel="Dismiss connection notice"
            onPress={dismissToast}
            hitSlop={10}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.closeBtn,
              (pressed || hovered) && styles.closeBtnHover,
            ]}
          >
            <Ionicons name="close" size={18} color={Studently.color.ink} />
          </Pressable>
        </View>
        <Pressable
          testID="connection-toast-retry"
          accessibilityRole="button"
          accessibilityLabel={NETWORK_COPY.toastRetry}
          onPress={handleRetryPress}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
            styles.retryBtnFull,
            hovered && styles.retryBtnHover,
            pressed && styles.retryBtnPressed,
          ]}
        >
          <Text style={styles.retryLabel}>{NETWORK_COPY.toastRetry}</Text>
        </Pressable>
      </Animated.View>
    </View>
  );

  if (Platform.OS === "web") {
    return renderAboveModals(node) ?? node;
  }
  return node;
}

/**
 * Compact modal toast rendered at the bottom of a modal (e.g. sign-in modal):
 * red "!" + message on the left, compact Retry button on the right.
 * Automatically suppresses GlobalConnectionToast while visible so two toasts
 * never stack.
 */
export function CompactConnectionToast({
  visible,
  message = NETWORK_COPY.toastOffline,
  onRetry,
  retrying = false,
  style,
}: {
  visible: boolean;
  message?: string;
  onRetry: () => void;
  retrying?: boolean;
  style?: ViewStyle;
}) {
  const { registerModalToastHost } = useNetwork();
  const reduced = useReducedMotion();
  const anim = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const [mounted, setMounted] = React.useState(visible);

  useEffect(() => {
    if (!visible) return;
    return registerModalToastHost();
  }, [visible, registerModalToastHost]);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      if (reduced) {
        anim.setValue(1);
        return;
      }
      Animated.timing(anim, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== "web",
      }).start();
      return;
    }
    if (!mounted) return;
    if (reduced) {
      anim.setValue(0);
      setMounted(false);
      return;
    }
    Animated.timing(anim, {
      toValue: 0,
      duration: 150,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [visible, reduced, anim, mounted]);

  if (!mounted) return null;

  return (
    <Animated.View
      testID="modal-connection-toast"
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={[
        styles.compactCard,
        {
          opacity: anim,
          transform: reduced
            ? []
            : [
                {
                  translateY: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [10, 0],
                  }),
                },
              ],
        },
        style,
      ]}
    >
      <View style={styles.compactLeft}>
        <AlertDot />
        <Text style={styles.compactMessage}>{message}</Text>
      </View>
      <Pressable
        testID="modal-connection-toast-retry"
        accessibilityRole="button"
        accessibilityLabel={NETWORK_COPY.toastRetry}
        disabled={retrying}
        onPress={onRetry}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
          styles.retryBtnCompact,
          hovered && styles.retryBtnHover,
          pressed && styles.retryBtnPressed,
          retrying && styles.retryBtnDisabled,
        ]}
      >
        <Text style={styles.retryLabel}>
          {retrying ? "Checking…" : NETWORK_COPY.toastRetry}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const webPointer = Platform.OS === "web" ? ({ cursor: "pointer" } as ViewStyle) : {};

const styles = StyleSheet.create({
  overlayRoot: {
    position: Platform.OS === "web" ? ("fixed" as unknown as "absolute") : "absolute",
    left: 16,
    right: 16,
    alignItems: "center",
    zIndex: Platform.OS === "web" ? 2147483645 : 850,
  },
  overlayDesktop: {
    left: 0,
    right: 0,
  },
  card: {
    width: "100%",
    maxWidth: 440,
    backgroundColor: Studently.color.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E8EAEF",
    padding: 16,
    gap: 14,
    ...studentlyShadow({ color: "#121826", y: 8, blur: 24, opacity: 0.14, elevation: 10 }),
  },
  cardDesktop: {
    maxWidth: 430,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  alertDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Studently.color.primary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
    flexShrink: 0,
  },
  alertBang: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 13,
    lineHeight: 16,
    color: "#FFFFFF",
    textAlign: "center",
  },
  message: {
    flex: 1,
    minWidth: 0,
    fontFamily: Studently.type.body,
    fontSize: 14,
    lineHeight: 20,
    color: Studently.color.ink,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -4,
    marginRight: -4,
    ...webPointer,
  },
  closeBtnHover: {
    backgroundColor: Studently.color.surfaceMuted,
  },
  retryBtnFull: {
    width: "100%",
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: Studently.color.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    ...webPointer,
  },
  retryBtnCompact: {
    minHeight: 40,
    minWidth: 74,
    borderRadius: 10,
    backgroundColor: Studently.color.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    flexShrink: 0,
    ...webPointer,
  },
  retryBtnHover: {
    backgroundColor: "#E8EAED",
  },
  retryBtnPressed: {
    opacity: 0.85,
  },
  retryBtnDisabled: {
    opacity: 0.6,
  },
  retryLabel: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    lineHeight: 18,
    color: Studently.color.ink,
  },
  compactCard: {
    width: "100%",
    backgroundColor: Studently.color.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E8EAEF",
    paddingVertical: 14,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    ...studentlyShadow({ color: "#121826", y: 6, blur: 20, opacity: 0.12, elevation: 8 }),
  },
  compactLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  compactMessage: {
    flex: 1,
    minWidth: 0,
    fontFamily: Studently.type.body,
    fontSize: 13.5,
    lineHeight: 19,
    color: Studently.color.ink,
  },
});
