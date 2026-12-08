import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { usePathname, useRouter } from "expo-router";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import {
  AccessibilityInfo,
  Image,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  CAMPUS_MOBILE_DEFAULT_HREF,
  CAMPUS_MOBILE_TABS,
  MOBILE_FOOTER_BAR_HEIGHT,
  androidGlassDockBottom,
  computeMobileTabWidth,
  resolveMobileNavTarget,
  resolveTabLabel,
  type MobileNavIconKey,
  type MobileNavTabDef,
} from "@/constants/mobileNavConfig";
import { Studently } from "@/constants/theme";
import { useReducedMotion } from "@/lib/useReducedMotion";

type IoniconName = ComponentProps<typeof Ionicons>["name"];

export interface AndroidGlassDetachedAction {
  iconSource: ImageSourcePropType;
  accessibilityLabel: string;
  onPress: () => void;
}

export interface AndroidGlassBarItem {
  key: string;
  label: string;
  icon: MobileNavIconKey;
  accessibilityLabel?: string;
}

/** Structural subset of Expo Router SDK 58's BottomTabBarProps passed by `<Tabs>`. */
export interface AndroidTabsBarAdapterProps {
  state: {
    index: number;
    routes: readonly { key: string; name: string }[];
  };
  emitter: {
    emit: (event: {
      type: "tabPress";
      target: string;
      canPreventDefault: true;
    }) => { defaultPrevented: boolean };
  };
  navigateToTab: (routeKey: string) => void;
}

const LENS_SPRING = {
  mass: 0.85,
  stiffness: 380,
  damping: 30,
};

const LIFT_SPRING = {
  mass: 0.7,
  stiffness: 420,
  damping: 26,
};

const BAR_INSET = 4;
const SLOT_HEIGHT = MOBILE_FOOTER_BAR_HEIGHT - BAR_INSET * 2; // 52px

function ioniconFor(icon: MobileNavIconKey, active: boolean): IoniconName {
  switch (icon) {
    case "search":
      return active ? "search" : "search-outline";
    case "heart":
      return active ? "heart" : "heart-outline";
    case "person":
      return active ? "person" : "person-outline";
    case "home":
      return active ? "home" : "home-outline";
    case "chart":
      return active ? "stats-chart" : "stats-chart-outline";
    case "wallet":
      return active ? "wallet" : "wallet-outline";
    case "calculator":
      return active ? "calculator" : "calculator-outline";
    case "calendar":
      return active ? "calendar" : "calendar-outline";
    case "time":
      return active ? "time" : "time-outline";
    case "gift":
      return active ? "gift" : "gift-outline";
  }
}

function triggerSelectionHaptic() {
  try {
    void Haptics.selectionAsync().catch(() => undefined);
  } catch {
    // Ignore on devices without haptics.
  }
}

function triggerLightHaptic() {
  try {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
      () => undefined,
    );
  } catch {
    // Ignore on devices without haptics.
  }
}

function useReduceTransparency(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceTransparencyEnabled?.()
      .then((val) => {
        if (active) setReduced(Boolean(val));
      })
      .catch(() => undefined);

    const sub = AccessibilityInfo.addEventListener?.(
      "reduceTransparencyChanged",
      (val) => setReduced(Boolean(val)),
    );
    return () => {
      active = false;
      sub?.remove?.();
    };
  }, []);

  return reduced;
}

function useKeyboardHidden(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const showSub = Keyboard.addListener("keyboardDidShow", () => setOpen(true));
    const hideSub = Keyboard.addListener("keyboardDidHide", () => setOpen(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return open;
}

interface CoreGlassDockProps {
  items: readonly AndroidGlassBarItem[];
  activeIndex: number;
  accentColor: string;
  onSelectIndex: (index: number) => void;
  detachedAction?: AndroidGlassDetachedAction;
  hidden?: boolean;
}

function AndroidLiquidGlassDockCore({
  items,
  activeIndex,
  accentColor,
  onSelectIndex,
  detachedAction,
  hidden = false,
}: CoreGlassDockProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const reduceTransparency = useReduceTransparency();
  const keyboardOpen = useKeyboardHidden();

  const isHidden = hidden || keyboardOpen || items.length === 0;
  const safeIndex = Math.max(0, Math.min(items.length - 1, activeIndex));
  const hasDetached = Boolean(detachedAction);

  const slotWidth = useMemo(
    () => computeMobileTabWidth(width, items.length, hasDetached),
    [width, items.length, hasDetached],
  );
  const pillWidth = slotWidth * items.length + BAR_INSET * 2;

  // Android 12+ (API 31+) supports live hardware blur via dimezisBlurView.
  const useLiveBlur =
    Platform.OS === "android" &&
    Number(Platform.Version) >= 31 &&
    !reduceTransparency;

  const lensX = useSharedValue(safeIndex * slotWidth);
  const lensScale = useSharedValue(1);
  const lensLift = useSharedValue(0);
  const dockTranslateY = useSharedValue(isHidden ? 130 : 0);
  const dockOpacity = useSharedValue(isHidden ? 0 : 1);
  const lastHapticIndex = useSharedValue(safeIndex);
  const dragging = useSharedValue(false);

  const actionScale = useSharedValue(1);

  const onSelectRef = useRef(onSelectIndex);
  onSelectRef.current = onSelectIndex;

  const commitIndex = useCallback((index: number) => {
    triggerLightHaptic();
    onSelectRef.current(index);
  }, []);

  useEffect(() => {
    const targetX = safeIndex * slotWidth;
    if (reducedMotion) {
      lensX.value = targetX;
    } else {
      lensX.value = withSpring(targetX, LENS_SPRING);
    }
    lastHapticIndex.value = safeIndex;
  }, [safeIndex, slotWidth, reducedMotion, lensX, lastHapticIndex]);

  useEffect(() => {
    if (reducedMotion) {
      dockTranslateY.value = isHidden ? 130 : 0;
      dockOpacity.value = isHidden ? 0 : 1;
      return;
    }
    dockTranslateY.value = withTiming(isHidden ? 130 : 0, { duration: 220 });
    dockOpacity.value = withTiming(isHidden ? 0 : 1, { duration: 180 });
  }, [isHidden, reducedMotion, dockTranslateY, dockOpacity]);

  const count = items.length;
  const maxOffset = Math.max(0, (count - 1) * slotWidth);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(6)
        .onBegin(() => {
          "worklet";
          dragging.value = true;
          lensScale.value = reducedMotion ? 1 : withSpring(1.06, LIFT_SPRING);
          lensLift.value = reducedMotion ? 1 : withTiming(1, { duration: 120 });
        })
        .onUpdate((e) => {
          "worklet";
          const localX = e.x - BAR_INSET - slotWidth / 2;
          const clamped = Math.max(0, Math.min(maxOffset, localX));
          lensX.value = clamped;
          const hoveredIdx = Math.max(
            0,
            Math.min(count - 1, Math.round(clamped / slotWidth)),
          );
          if (hoveredIdx !== lastHapticIndex.value) {
            lastHapticIndex.value = hoveredIdx;
            runOnJS(triggerSelectionHaptic)();
          }
        })
        .onEnd((e) => {
          "worklet";
          const localX = e.x - BAR_INSET - slotWidth / 2;
          const clamped = Math.max(0, Math.min(maxOffset, localX));
          const targetIdx = Math.max(
            0,
            Math.min(count - 1, Math.round(clamped / slotWidth)),
          );
          lensX.value = reducedMotion
            ? targetIdx * slotWidth
            : withSpring(targetIdx * slotWidth, LENS_SPRING);
          runOnJS(commitIndex)(targetIdx);
        })
        .onFinalize(() => {
          "worklet";
          dragging.value = false;
          lensScale.value = reducedMotion ? 1 : withSpring(1, LIFT_SPRING);
          lensLift.value = reducedMotion ? 0 : withTiming(0, { duration: 150 });
        }),
    [
      count,
      maxOffset,
      slotWidth,
      reducedMotion,
      commitIndex,
      dragging,
      lensX,
      lensScale,
      lensLift,
      lastHapticIndex,
    ],
  );

  const tapGesture = useMemo(
    () =>
      Gesture.Tap()
        .maxDistance(12)
        .onEnd((e, success) => {
          "worklet";
          if (!success) return;
          const localX = e.x - BAR_INSET;
          const targetIdx = Math.max(
            0,
            Math.min(count - 1, Math.floor(localX / slotWidth)),
          );
          lensX.value = reducedMotion
            ? targetIdx * slotWidth
            : withSpring(targetIdx * slotWidth, LENS_SPRING);
          runOnJS(commitIndex)(targetIdx);
        }),
    [count, slotWidth, reducedMotion, commitIndex, lensX],
  );

  const composedGesture = useMemo(
    () => Gesture.Exclusive(panGesture, tapGesture),
    [panGesture, tapGesture],
  );

  const dockAnimatedStyle = useAnimatedStyle(() => ({
    opacity: dockOpacity.value,
    transform: [{ translateY: dockTranslateY.value }],
  }));

  const lensAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: lensX.value },
      { scale: lensScale.value },
    ],
    backgroundColor:
      lensLift.value > 0.35
        ? "rgba(255, 255, 255, 0.78)"
        : "rgba(18, 24, 38, 0.085)",
    borderColor:
      lensLift.value > 0.35
        ? "rgba(255, 255, 255, 0.95)"
        : "rgba(255, 255, 255, 0.55)",
  }));

  const actionAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: actionScale.value }],
  }));

  const bottomOffset = androidGlassDockBottom(insets.bottom);

  return (
    <Animated.View
      pointerEvents={isHidden ? "none" : "box-none"}
      accessibilityElementsHidden={isHidden}
      importantForAccessibility={isHidden ? "no-hide-descendants" : "auto"}
      style={[styles.dockHost, { bottom: bottomOffset }, dockAnimatedStyle]}
    >
      {/* Main Liquid Glass Tab Pill */}
      <View style={[styles.pillShadowWrap, { width: pillWidth }]}>
        <GestureDetector gesture={composedGesture}>
          <View
            accessibilityRole="tablist"
            style={[
              styles.pillClip,
              !useLiveBlur && styles.frostedFallbackSurface,
            ]}
          >
            {useLiveBlur ? (
              <BlurView
                intensity={68}
                tint="light"
                experimentalBlurMethod="dimezisBlurView"
                style={styles.blurFill}
              />
            ) : null}

            {/* Specular top/bottom Liquid Glass sheen */}
            <LinearGradient
              pointerEvents="none"
              colors={
                useLiveBlur
                  ? [
                      "rgba(255, 255, 255, 0.72)",
                      "rgba(255, 255, 255, 0.44)",
                      "rgba(248, 250, 252, 0.62)",
                    ]
                  : [
                      "rgba(255, 255, 255, 0.96)",
                      "rgba(255, 255, 255, 0.88)",
                      "rgba(246, 248, 251, 0.94)",
                    ]
              }
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={StyleSheet.absoluteFill}
            />

            {/* Sliding Liquid Lens Capsule */}
            <Animated.View
              pointerEvents="none"
              style={[
                styles.lensPill,
                { width: slotWidth },
                lensAnimatedStyle,
              ]}
            />

            {/* Tab Slots */}
            <View style={styles.tabRow}>
              {items.map((item, idx) => {
                const active = idx === safeIndex;
                const color = active ? accentColor : Studently.color.ink;
                return (
                  <View
                    key={item.key}
                    accessible
                    accessibilityRole="tab"
                    accessibilityLabel={item.accessibilityLabel ?? item.label}
                    accessibilityState={{ selected: active }}
                    style={[styles.tabSlot, { width: slotWidth }]}
                  >
                    <Ionicons
                      name={ioniconFor(item.icon, active)}
                      size={21}
                      color={color}
                    />
                    <Text
                      numberOfLines={1}
                      ellipsizeMode="tail"
                      style={[
                        styles.tabLabel,
                        { color: active ? accentColor : Studently.color.inkMuted },
                        active && styles.tabLabelActive,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        </GestureDetector>
      </View>

      {/* Detached Circular Liquid Glass Action Button (Find my place) */}
      {detachedAction ? (
        <Animated.View style={[styles.actionShadowWrap, actionAnimatedStyle]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={detachedAction.accessibilityLabel}
            onPressIn={() => {
              actionScale.value = reducedMotion
                ? 0.96
                : withSpring(0.92, LIFT_SPRING);
            }}
            onPressOut={() => {
              actionScale.value = reducedMotion
                ? 1
                : withSpring(1, LIFT_SPRING);
            }}
            onPress={() => {
              triggerLightHaptic();
              detachedAction.onPress();
            }}
            style={[
              styles.actionClip,
              !useLiveBlur && styles.frostedFallbackSurface,
            ]}
          >
            {useLiveBlur ? (
              <BlurView
                intensity={68}
                tint="light"
                experimentalBlurMethod="dimezisBlurView"
                style={styles.blurFill}
              />
            ) : null}
            <LinearGradient
              pointerEvents="none"
              colors={
                useLiveBlur
                  ? [
                      "rgba(255, 255, 255, 0.74)",
                      "rgba(255, 255, 255, 0.46)",
                      "rgba(248, 250, 252, 0.64)",
                    ]
                  : [
                      "rgba(255, 255, 255, 0.96)",
                      "rgba(255, 255, 255, 0.9)",
                      "rgba(246, 248, 251, 0.95)",
                    ]
              }
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <Image
              source={detachedAction.iconSource}
              resizeMode="contain"
              style={styles.actionBotImg}
            />
          </Pressable>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

/**
 * Expo Router `<Tabs tabBar={...} />` adapter for Native Android.
 */
export function AndroidLiquidGlassTabBar({
  state,
  emitter,
  navigateToTab,
  tabs,
  accentColor = Studently.color.primary,
  detachedAction,
}: AndroidTabsBarAdapterProps & {
  tabs: readonly MobileNavTabDef[];
  accentColor?: string;
  detachedAction?: AndroidGlassDetachedAction;
}) {
  const { width } = useWindowDimensions();

  const visibleEntries = useMemo(() => {
    const out: {
      routeKey: string;
      routeName: string;
      routeIndex: number;
      def: MobileNavTabDef;
    }[] = [];

    for (const def of tabs) {
      const routeIndex = state.routes.findIndex(
        (r) => r.name === def.nativeRouteName,
      );
      if (routeIndex >= 0) {
        const route = state.routes[routeIndex]!;
        out.push({
          routeKey: route.key,
          routeName: route.name,
          routeIndex,
          def,
        });
      }
    }
    return out;
  }, [state.routes, tabs]);

  const activeVisibleIndex = Math.max(
    0,
    visibleEntries.findIndex((entry) => entry.routeIndex === state.index),
  );

  const items = useMemo<AndroidGlassBarItem[]>(
    () =>
      visibleEntries.map((entry) => ({
        key: entry.routeKey,
        label: resolveTabLabel(entry.def, width),
        icon: entry.def.icon,
        accessibilityLabel: entry.def.label,
      })),
    [visibleEntries, width],
  );

  const handleSelect = useCallback(
    (visibleIndex: number) => {
      const target = visibleEntries[visibleIndex];
      if (!target) return;
      const isFocused = state.index === target.routeIndex;
      const event = emitter.emit({
        type: "tabPress",
        target: target.routeKey,
        canPreventDefault: true,
      });
      if (!isFocused && !event.defaultPrevented) {
        navigateToTab(target.routeKey);
      }
    },
    [emitter, navigateToTab, state.index, visibleEntries],
  );

  return (
    <AndroidLiquidGlassDockCore
      items={items}
      activeIndex={activeVisibleIndex}
      accentColor={accentColor}
      onSelectIndex={handleSelect}
      detachedAction={detachedAction}
    />
  );
}

/**
 * Stack-preserving floating Liquid Glass dock for Campus on Native Android.
 * Auto-hides on `/campus/benefits/[id]` detail routes.
 */
export function AndroidCampusGlassBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { width } = useWindowDimensions();

  const resolution = useMemo(() => resolveMobileNavTarget(pathname), [pathname]);
  const visible = resolution?.section === "campus";

  const activeIndex = useMemo(() => {
    if (!visible || !resolution) return 0;
    const idx = CAMPUS_MOBILE_TABS.findIndex(
      (t) => t.value === resolution.activeTab,
    );
    return idx >= 0 ? idx : 0;
  }, [resolution, visible]);

  const items = useMemo<AndroidGlassBarItem[]>(
    () =>
      CAMPUS_MOBILE_TABS.map((tab) => ({
        key: tab.value,
        label: resolveTabLabel(tab, width),
        icon: tab.icon,
        accessibilityLabel: tab.label,
      })),
    [width],
  );

  const handleSelect = useCallback(
    (index: number) => {
      const tab = CAMPUS_MOBILE_TABS[index];
      if (!tab) return;
      const normalized = pathname.replace(/\/+$/, "") || "/";
      if (normalized === tab.href) return;
      if (tab.href === CAMPUS_MOBILE_DEFAULT_HREF && router.canGoBack()) {
        router.dismissTo(CAMPUS_MOBILE_DEFAULT_HREF as never);
        return;
      }
      router.navigate(tab.href as never);
    },
    [pathname, router],
  );

  return (
    <AndroidLiquidGlassDockCore
      items={items}
      activeIndex={activeIndex}
      accentColor={Studently.color.primary}
      onSelectIndex={handleSelect}
      hidden={!visible}
    />
  );
}

const styles = StyleSheet.create({
  dockHost: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 55,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 12,
  },
  pillShadowWrap: {
    height: MOBILE_FOOTER_BAR_HEIGHT,
    borderRadius: 999,
    shadowColor: "#121826",
    shadowOpacity: 0.16,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  // Explicit overflow: "hidden" + borderRadius: 999 prevents Android 12+
  // dimezisBlurView from bleeding square corners outside the pill.
  pillClip: {
    flex: 1,
    borderRadius: 999,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.82)",
    padding: BAR_INSET,
    justifyContent: "center",
  },
  frostedFallbackSurface: {
    backgroundColor: "rgba(255, 255, 255, 0.9)",
  },
  blurFill: {
    ...StyleSheet.absoluteFill,
    borderRadius: 999,
    overflow: "hidden",
  },
  lensPill: {
    position: "absolute",
    top: BAR_INSET,
    left: BAR_INSET,
    height: SLOT_HEIGHT,
    borderRadius: 999,
    borderWidth: 1,
  },
  tabRow: {
    flexDirection: "row",
    alignItems: "center",
    height: SLOT_HEIGHT,
  },
  tabSlot: {
    height: SLOT_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingHorizontal: 4,
  },
  tabLabel: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 10.5,
    lineHeight: 13,
    letterSpacing: -0.1,
  },
  tabLabelActive: {
    fontFamily: Studently.type.bodySemi,
  },
  actionShadowWrap: {
    width: MOBILE_FOOTER_BAR_HEIGHT,
    height: MOBILE_FOOTER_BAR_HEIGHT,
    borderRadius: 999,
    shadowColor: "#121826",
    shadowOpacity: 0.16,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  // Explicit overflow: "hidden" + borderRadius: 999 prevents Android 12+
  // dimezisBlurView from bleeding square corners outside the circle.
  actionClip: {
    width: MOBILE_FOOTER_BAR_HEIGHT,
    height: MOBILE_FOOTER_BAR_HEIGHT,
    borderRadius: 999,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.82)",
    alignItems: "center",
    justifyContent: "center",
  },
  actionBotImg: {
    width: 34,
    height: 34,
  },
});
