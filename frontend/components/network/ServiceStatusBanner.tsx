import React, { useEffect, useRef, useState } from "react";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Path } from "react-native-svg";
import { renderAboveModals } from "@/components/network/webPortal";
import { Studently } from "@/constants/theme";
import { SERVICE_STATUS_COPY } from "@/features/network/networkConfig";
import { useNetwork } from "@/features/network/NetworkProvider";
import { useServiceStatus } from "@/features/network/ServiceStatusProvider";
import { studentlyShadow } from "@/lib/studentlyShadow";
import { useReducedMotion } from "@/lib/useReducedMotion";

const BAR_MIN_HEIGHT = 38;
// Sits directly beneath OfflineStatusBar (2147483647) while staying above every modal backdrop.
const WEB_BANNER_Z_INDEX = 2147483646;

function DegradedIcon() {
  return (
    <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
      <Path
        d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"
        stroke="#9A5B04"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M12 9v4M12 17h.01"
        stroke="#9A5B04"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function MaintenanceIcon() {
  return (
    <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
      <Path
        d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z"
        stroke="#334155"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Global server-side status banner (distinct from OfflineStatusBar).
 * Renders when `/status` reports `"degraded"` or `"maintenance"`.
 */
export function ServiceStatusBanner() {
  const { status, message, isUnhealthy, isMaintenance } = useServiceStatus();
  const { showOfflineBar } = useNetwork();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const anim = useRef(new Animated.Value(isUnhealthy ? 1 : 0)).current;
  const [mounted, setMounted] = useState(isUnhealthy);
  const [measuredHeight, setMeasuredHeight] = useState(BAR_MIN_HEIGHT);

  useEffect(() => {
    if (isUnhealthy) {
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
      duration: 160,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [isUnhealthy, reduced, anim, mounted]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    document.documentElement.style.setProperty(
      "--sk-service-bar-h",
      mounted ? `${measuredHeight}px` : "0px",
    );
    return () => {
      document.documentElement.style.setProperty("--sk-service-bar-h", "0px");
    };
  }, [mounted, measuredHeight]);

  if (!mounted) return null;

  const copy =
    message?.trim() ||
    (isMaintenance
      ? SERVICE_STATUS_COPY.maintenanceBanner
      : SERVICE_STATUS_COPY.degradedBanner);

  // If OfflineStatusBar is already covering the notch on native, don't double-pad.
  const topPad = Platform.OS === "web" || showOfflineBar ? 0 : insets.top;

  const barNode = (
    <Animated.View
      testID="service-status-banner"
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      onLayout={(e) => {
        const h = Math.round(e.nativeEvent.layout.height);
        if (h > 0 && h !== measuredHeight) setMeasuredHeight(h);
      }}
      style={[
        styles.bar,
        isMaintenance ? styles.barMaintenance : styles.barDegraded,
        Platform.OS === "web" && styles.barWebFixed,
        {
          paddingTop: topPad,
          opacity: anim,
          transform: reduced
            ? []
            : [
                {
                  translateY: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-8, 0],
                  }),
                },
              ],
        },
      ]}
      {...(Platform.OS === "web"
        ? ({
            dataSet: { serviceStatus: status },
          } as object)
        : {})}
    >
      <View style={styles.inner}>
        <View style={styles.iconSlot} accessibilityElementsHidden>
          {isMaintenance ? <MaintenanceIcon /> : <DegradedIcon />}
        </View>
        <Text
          style={[
            styles.text,
            isMaintenance ? styles.textMaintenance : styles.textDegraded,
          ]}
        >
          {copy}
        </Text>
      </View>
    </Animated.View>
  );

  if (Platform.OS === "web") {
    const portal = renderAboveModals(barNode);
    if (portal) {
      return (
        <>
          <View
            style={[
              styles.webSpacer,
              isMaintenance ? styles.spacerMaintenance : styles.spacerDegraded,
              { height: measuredHeight },
            ]}
            pointerEvents="none"
            accessible={false}
          />
          {portal}
        </>
      );
    }
  }

  return barNode;
}

/**
 * Calm non-error notice shown when a user taps a paused control during
 * maintenance (e.g. a listing heart). Never shows a red alert or Retry button.
 */
export function GlobalMaintenanceNotice() {
  const { maintenanceNotice, dismissMaintenanceNotice } = useServiceStatus();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const anim = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(maintenanceNotice.visible);

  useEffect(() => {
    if (maintenanceNotice.visible) {
      setMounted(true);
      if (reduced) {
        anim.setValue(1);
        return;
      }
      Animated.timing(anim, {
        toValue: 1,
        duration: 210,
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
  }, [maintenanceNotice.visible, reduced, anim, mounted]);

  if (!mounted) return null;

  const isDesktopWeb = Platform.OS === "web" && width >= 768;
  const bottomOffset =
    Platform.OS === "web"
      ? isDesktopWeb
        ? 24
        : 20
      : Math.max(insets.bottom + 66, 76);

  const noticeNode = (
    <View
      pointerEvents="box-none"
      style={[
        styles.noticeOverlay,
        { bottom: bottomOffset },
        isDesktopWeb && styles.noticeOverlayDesktop,
      ]}
    >
      <Animated.View
        testID="maintenance-action-notice"
        role="status"
        accessibilityLiveRegion="polite"
        style={[
          styles.noticeCard,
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
        ]}
      >
        <View style={styles.noticeIconPill} accessibilityElementsHidden>
          <MaintenanceIcon />
        </View>
        <Text style={styles.noticeText}>{maintenanceNotice.message}</Text>
        <Pressable
          testID="maintenance-notice-dismiss"
          accessibilityRole="button"
          accessibilityLabel="Dismiss maintenance notice"
          onPress={dismissMaintenanceNotice}
          hitSlop={10}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
            styles.closeBtn,
            (pressed || hovered) && styles.closeBtnHover,
          ]}
        >
          <Ionicons name="close" size={16} color="#334155" />
        </Pressable>
      </Animated.View>
    </View>
  );

  if (Platform.OS === "web") {
    return renderAboveModals(noticeNode) ?? noticeNode;
  }
  return noticeNode;
}

const webPointer = Platform.OS === "web" ? ({ cursor: "pointer" } as ViewStyle) : {};

const styles = StyleSheet.create({
  webSpacer: {
    width: "100%",
    flexShrink: 0,
  },
  spacerDegraded: {
    backgroundColor: "#FEF7E6",
  },
  spacerMaintenance: {
    backgroundColor: "#EEF2F7",
  },
  bar: {
    width: "100%",
    minHeight: BAR_MIN_HEIGHT,
    borderBottomWidth: 1,
    zIndex: 99998,
    elevation: 99998,
    flexShrink: 0,
  },
  barDegraded: {
    backgroundColor: "#FEF7E6",
    borderBottomColor: "#EED18B",
  },
  barMaintenance: {
    backgroundColor: "#EEF2F7",
    borderBottomColor: "#CBD5E1",
  },
  barWebFixed: {
    position: "fixed" as unknown as "absolute",
    top: "var(--sk-offline-bar-h, 0px)" as unknown as number,
    left: 0,
    right: 0,
    zIndex: WEB_BANNER_Z_INDEX,
  } as ViewStyle,
  inner: {
    minHeight: BAR_MIN_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  iconSlot: {
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: -0.1,
    textAlign: "center",
    flexShrink: 1,
  },
  textDegraded: {
    color: "#6C3F00",
  },
  textMaintenance: {
    color: "#1E293B",
  },
  noticeOverlay: {
    position: Platform.OS === "web" ? ("fixed" as unknown as "absolute") : "absolute",
    left: 16,
    right: 16,
    alignItems: "center",
    zIndex: Platform.OS === "web" ? 2147483645 : 860,
  },
  noticeOverlayDesktop: {
    left: 0,
    right: 0,
  },
  noticeCard: {
    width: "100%",
    maxWidth: 440,
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    ...studentlyShadow({ color: "#0F172A", y: 8, blur: 22, opacity: 0.12, elevation: 8 }),
  },
  noticeIconPill: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  noticeText: {
    flex: 1,
    minWidth: 0,
    fontFamily: Studently.type.bodyMedium,
    fontSize: 13.5,
    lineHeight: 19,
    color: "#1E293B",
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    ...webPointer,
  },
  closeBtnHover: {
    backgroundColor: "#E2E8F0",
  },
});
