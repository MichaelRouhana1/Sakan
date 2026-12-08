import { BlurView } from "expo-blur";
import type { ReactNode } from "react";
import {
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Studently } from "@/constants/theme";

/** True on iPhone / iPad — native UIVisualEffectView via expo-blur. */
export const isAppleGlass = Platform.OS === "ios";

type Intensity = "soft" | "regular" | "chrome";

const INTENSITY: Record<Intensity, number> = {
  soft: 45,
  regular: 72,
  chrome: 95,
};

type Props = {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  intensity?: Intensity;
  /** Extra translucent wash over the blur */
  tintColor?: string;
};

/**
 * Frosted glass on Apple devices; solid surface fallback elsewhere.
 */
export function GlassSurface({
  children,
  style,
  intensity = "regular",
  tintColor = "rgba(255,255,255,0.38)",
}: Props) {
  if (!isAppleGlass) {
    return <View style={[styles.fallback, style]}>{children}</View>;
  }

  return (
    <BlurView
      intensity={INTENSITY[intensity]}
      tint="systemUltraThinMaterialLight"
      style={[styles.glass, style]}
    >
      <View style={[styles.wash, { backgroundColor: tintColor, pointerEvents: "none" }]} />
      <View style={styles.content}>{children}</View>
    </BlurView>
  );
}

/** Absolute-fill glass for tab bars / sticky chrome. */
export function GlassChrome({ intensity = "chrome" as Intensity }) {
  if (!isAppleGlass) {
    return (
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: Studently.color.surface },
        ]}
      />
    );
  }

  return (
    <BlurView
      intensity={INTENSITY[intensity]}
      tint="systemChromeMaterialLight"
      style={StyleSheet.absoluteFill}
    >
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: "rgba(238,241,246,0.28)", pointerEvents: "none" },
        ]}
      />
    </BlurView>
  );
}

export const appleTabBarStyle = isAppleGlass
  ? ({
      position: "absolute" as const,
      backgroundColor: "transparent",
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: "rgba(197,205,216,0.45)",
      elevation: 0,
      height: 64,
      paddingTop: 6,
      paddingBottom: 8,
    } as const)
  : ({
      backgroundColor: Studently.color.surface,
      borderTopColor: Studently.color.border,
      height: 64,
      paddingTop: 6,
      paddingBottom: 8,
    } as const);

/** Bottom inset so scroll content clears the floating native / glass tab bar. */
export const appleTabScrollInset =
  isAppleGlass || Platform.OS === "android" ? 96 : 80;

const styles = StyleSheet.create({
  glass: {
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.65)",
    backgroundColor: "transparent",
  },
  wash: {
    ...StyleSheet.absoluteFill,
  },
  content: {
    position: "relative",
    zIndex: 1,
  },
  fallback: {
    backgroundColor: Studently.color.surface,
    borderWidth: 1,
    borderColor: Studently.color.border,
  },
});
