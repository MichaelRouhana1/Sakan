import React, { useEffect, useRef } from "react";
import { Animated, Easing, Platform, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Line, Path } from "react-native-svg";
import { NETWORK_COPY } from "@/features/network/networkConfig";
import { useNetwork } from "@/features/network/NetworkProvider";
import { Studently } from "@/constants/theme";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { renderAboveModals } from "@/components/network/webPortal";

const BAR_HEIGHT = 36;
// Highest 32-bit signed z-index so the offline bar stays bright above every
// react-native-web <Modal> portal (z-index: 9999), sheet, and overlay globally.
const MAX_WEB_Z_INDEX = 2147483647;

function WifiOffIcon() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 12.55a11 11 0 0 1 5.17-2.39"
        stroke="#E05A5A"
        strokeWidth={2.1}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M1.42 9a16 16 0 0 1 4.7-2.88"
        stroke="#E05A5A"
        strokeWidth={2.1}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M10.71 5.05A16 16 0 0 1 22.58 9"
        stroke="#E05A5A"
        strokeWidth={2.1}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M14.23 10.16a11 11 0 0 1 4.77 2.39"
        stroke="#E05A5A"
        strokeWidth={2.1}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M8.53 16.11a6 6 0 0 1 6.95 0"
        stroke="#E05A5A"
        strokeWidth={2.1}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Line
        x1="12"
        y1="20"
        x2="12.01"
        y2="20"
        stroke="#E05A5A"
        strokeWidth={2.6}
        strokeLinecap="round"
      />
      <Line
        x1="2"
        y1="2"
        x2="22"
        y2="22"
        stroke="#E05A5A"
        strokeWidth={2.1}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/**
 * Global top offline status bar rendered across every screen while offline.
 * Driven by the 1s-debounced `showOfflineBar` flag from NetworkProvider so
 * brief network blips never flicker; hides immediately when back online.
 *
 * On web, reserves in-flow space inside #root while portaling the visible bar
 * to document.body at max z-index so it stays fully bright above every modal
 * backdrop, bottom sheet, and overlay globally.
 */
export function OfflineStatusBar() {
  const { showOfflineBar } = useNetwork();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const anim = useRef(new Animated.Value(showOfflineBar ? 1 : 0)).current;
  const [mounted, setMounted] = React.useState(showOfflineBar);

  useEffect(() => {
    if (showOfflineBar) {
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
  }, [showOfflineBar, reduced, anim, mounted]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    document.documentElement.style.setProperty(
      "--sk-offline-bar-h",
      mounted ? `${BAR_HEIGHT}px` : "0px",
    );
    return () => {
      document.documentElement.style.setProperty("--sk-offline-bar-h", "0px");
    };
  }, [mounted]);

  if (!mounted) return null;

  const topPad = Platform.OS === "web" ? 0 : insets.top;

  const barNode = (
    <Animated.View
      testID="offline-status-bar"
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      pointerEvents="none"
      style={[
        styles.bar,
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
                    outputRange: [-10, 0],
                  }),
                },
              ],
        },
      ]}
    >
      <View style={styles.inner}>
        <WifiOffIcon />
        <Text style={styles.text} numberOfLines={1}>
          {NETWORK_COPY.barOffline}
        </Text>
      </View>
    </Animated.View>
  );

  if (Platform.OS === "web") {
    const portal = renderAboveModals(barNode);
    if (portal) {
      return (
        <>
          <View style={styles.webSpacer} pointerEvents="none" accessible={false} />
          {portal}
        </>
      );
    }
  }

  return barNode;
}

const styles = StyleSheet.create({
  webSpacer: {
    width: "100%",
    height: BAR_HEIGHT,
    flexShrink: 0,
    backgroundColor: "#141414",
  },
  bar: {
    width: "100%",
    backgroundColor: "#141414",
    zIndex: 99999,
    elevation: 99999,
    flexShrink: 0,
  },
  barWebFixed: {
    position: "fixed" as unknown as "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: MAX_WEB_Z_INDEX,
  } as ViewStyle,
  inner: {
    height: BAR_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  text: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 13,
    lineHeight: 18,
    color: "#FFFFFF",
    letterSpacing: -0.1,
  },
});
