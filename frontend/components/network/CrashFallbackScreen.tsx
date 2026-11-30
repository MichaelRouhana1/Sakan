import React from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { StudentlyLogo } from "@/components/common/StudentlyLogo";
import { DesktopDesignProvider } from "@/components/ui/DesktopDesign";
import { DesktopScaleToggle } from "@/components/ui/DesktopScaleToggle";
import { DesktopDesign, Studently } from "@/constants/theme";
import { CRASH_COPY } from "@/features/network/networkConfig";

type Props = {
  onReload: () => void;
  onGoHome: () => void;
  boundary?: string;
};

/** Calm ceramic page-snag mark in the same family as ConnectionErrorState. */
function PageSnagIllustration() {
  return (
    <Svg width={72} height={64} viewBox="0 0 72 64" fill="none">
      {/* Subtle ground shadow */}
      <Rect x="20" y="56" width="32" height="4" rx="2" fill="rgba(26,26,26,0.10)" />
      {/* Page frame */}
      <Rect
        x="16"
        y="8"
        width="40"
        height="44"
        rx="8"
        fill="#F7F6F3"
        stroke="#D4D0C8"
        strokeWidth={1.8}
      />
      {/* Top chrome lines */}
      <Circle cx="23.5" cy="15.5" r="1.8" fill="#C4BFB6" />
      <Circle cx="29.5" cy="15.5" r="1.8" fill="#C4BFB6" />
      <Path d="M16 21.5H56" stroke="#E6E2DC" strokeWidth={1.4} />
      {/* Quiet break zig-zag across content */}
      <Path
        d="M25 34L31 30L37 36L43 31L47 34"
        stroke="#B7B1A7"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Madder accent badge */}
      <Circle cx="52" cy="46" r="10" fill={Studently.color.primary} />
      <Rect x="50.8" y="40.5" width="2.4" height="6.8" rx="1.2" fill="#FFFFFF" />
      <Circle cx="52" cy="50.4" r="1.4" fill="#FFFFFF" />
    </Svg>
  );
}

/**
 * Calm recovery screen rendered by root and per-route-group error boundaries.
 * Keeps DesktopScaleToggle visible on desktop (even on root crashes outside
 * page shells) and never mounts the robot chat FAB.
 */
export function CrashFallbackScreen({ onReload, onGoHome, boundary }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isDesktopWeb =
    Platform.OS === "web" && width >= DesktopDesign.layout.minWidth;

  return (
    <DesktopDesignProvider enabled={isDesktopWeb}>
      <View
        testID="crash-fallback-screen"
        accessibilityRole="alert"
        style={[
          styles.root,
          {
            paddingTop: Platform.OS === "web" ? 0 : insets.top,
            paddingBottom: Platform.OS === "web" ? 24 : Math.max(insets.bottom, 24),
          },
        ]}
        {...(Platform.OS === "web" && boundary
          ? ({ dataSet: { crashBoundary: boundary } } as object)
          : {})}
      >
        {/* Minimal recovery header with real Studently logo + desktop Scale toggle */}
        <View style={styles.header}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Studently home"
            onPress={onGoHome}
            style={styles.brandBtn}
          >
            <StudentlyLogo size={isDesktopWeb ? 40 : 34} />
            <Text
              style={[
                styles.brandText,
                !isDesktopWeb && styles.brandTextCompact,
              ]}
            >
              Studently
            </Text>
          </Pressable>
          <DesktopScaleToggle />
        </View>

        <View
          style={[
            styles.content,
            isDesktopWeb ? styles.contentDesktop : styles.contentMobile,
          ]}
        >
          <View
            style={styles.art}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <PageSnagIllustration />
          </View>
          <Text style={styles.title}>{CRASH_COPY.title}</Text>
          <Text style={styles.body}>{CRASH_COPY.body}</Text>
          <View style={styles.actions}>
            <Pressable
              testID="crash-reload-button"
              accessibilityRole="button"
              accessibilityLabel={CRASH_COPY.reloadAction}
              onPress={onReload}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.primaryBtn,
                hovered && styles.primaryBtnHover,
                pressed && styles.btnPressed,
              ]}
            >
              <Text style={styles.primaryBtnText}>{CRASH_COPY.reloadAction}</Text>
            </Pressable>
            <Pressable
              testID="crash-home-button"
              accessibilityRole="button"
              accessibilityLabel={CRASH_COPY.homeAction}
              onPress={onGoHome}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.secondaryBtn,
                hovered && styles.secondaryBtnHover,
                pressed && styles.btnPressed,
              ]}
            >
              <Text style={styles.secondaryBtnText}>{CRASH_COPY.homeAction}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </DesktopDesignProvider>
  );
}

const webPointer = Platform.OS === "web" ? ({ cursor: "pointer" } as ViewStyle) : {};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: "100%",
    minHeight: Platform.OS === "web" ? ("100%" as unknown as number) : undefined,
    backgroundColor: Studently.color.bg,
  },
  header: {
    width: "100%",
    height: 68,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    backgroundColor: Studently.color.surface,
  },
  brandBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 4,
    paddingRight: 8,
    ...webPointer,
  },
  brandText: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.6,
    color: Studently.color.primary,
  },
  brandTextCompact: {
    fontSize: 20,
    lineHeight: 24,
  },
  content: {
    flex: 1,
    width: "100%",
    paddingHorizontal: 24,
    alignItems: "center",
  },
  contentMobile: {
    justifyContent: "flex-start",
    paddingTop: 72,
  },
  contentDesktop: {
    justifyContent: "center",
    paddingBottom: 64,
  },
  art: {
    marginBottom: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 21,
    lineHeight: 28,
    letterSpacing: -0.35,
    color: Studently.color.ink,
    textAlign: "center",
    marginBottom: 8,
  },
  body: {
    fontFamily: Studently.type.body,
    fontSize: 15,
    lineHeight: 22,
    color: Studently.color.inkMuted,
    textAlign: "center",
    maxWidth: 340,
    marginBottom: 26,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  primaryBtn: {
    minHeight: 44,
    minWidth: 118,
    paddingHorizontal: 24,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: Studently.color.ink,
    alignItems: "center",
    justifyContent: "center",
    ...webPointer,
  },
  primaryBtnHover: {
    backgroundColor: "#2E2E2E",
  },
  primaryBtnText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    lineHeight: 20,
    color: "#FFFFFF",
  },
  secondaryBtn: {
    minHeight: 44,
    minWidth: 118,
    paddingHorizontal: 24,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: Studently.color.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
    ...webPointer,
  },
  secondaryBtnHover: {
    backgroundColor: "#E6E8EC",
  },
  secondaryBtnText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    lineHeight: 20,
    color: Studently.color.ink,
  },
  btnPressed: {
    opacity: 0.84,
  },
});
