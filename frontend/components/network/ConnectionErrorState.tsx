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
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Rect, Stop } from "react-native-svg";
import { NETWORK_COPY, SERVICE_STATUS_COPY } from "@/features/network/networkConfig";
import { useServiceStatus } from "@/features/network/ServiceStatusProvider";
import { Studently } from "@/constants/theme";

type Props = {
  variant: "offline" | "server_error";
  onAction: () => void;
  busy?: boolean;
  compact?: boolean;
  style?: ViewStyle;
};

/**
 * Standard height budget cleared below the action button on native/mobile so
 * the persistent bottom connection toast (~130px) + tab bar (~56px) + breathing
 * room never overlap the Refresh button, on top of dynamic `insets.bottom`.
 */
const MOBILE_TOAST_AND_TAB_CLEARANCE = 216;

/**
 * Original Studently Wi-Fi signal illustration in our madder palette.
 * Subtle layered depth on the concentric arcs + neutral ceramic base dot.
 */
function OfflineWifiIllustration() {
  return (
    <Svg width={72} height={60} viewBox="0 0 72 60" fill="none">
      <Defs>
        <SvgGradient id="skWifiArc" x1="12" y1="6" x2="60" y2="42" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#EA3F4A" />
          <Stop offset="1" stopColor="#C0343D" />
        </SvgGradient>
        <SvgGradient id="skWifiBase" x1="36" y1="42" x2="36" y2="54" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#F3F4F6" />
          <Stop offset="1" stopColor="#D1D5DB" />
        </SvgGradient>
      </Defs>
      {/* Outer arc */}
      <Path
        d="M11 22.5C18 15.5 26.6 12 36 12C45.4 12 54 15.5 61 22.5"
        stroke="url(#skWifiArc)"
        strokeWidth={6}
        strokeLinecap="round"
      />
      {/* Middle arc */}
      <Path
        d="M19.5 31C24 26.6 29.7 24.4 36 24.4C42.3 24.4 48 26.6 52.5 31"
        stroke="url(#skWifiArc)"
        strokeWidth={6}
        strokeLinecap="round"
      />
      {/* Inner arc */}
      <Path
        d="M27.8 39.2C30.1 37 32.9 35.9 36 35.9C39.1 35.9 41.9 37 44.2 39.2"
        stroke="url(#skWifiArc)"
        strokeWidth={6}
        strokeLinecap="round"
      />
      {/* Soft contact shadow beneath base */}
      <Rect x="27" y="51" width="18" height="4" rx="2" fill="rgba(26,26,26,0.12)" />
      {/* Receiver puck */}
      <Circle cx="36" cy="48" r="6" fill="url(#skWifiBase)" stroke="#C8CDD5" strokeWidth={1.2} />
      <Circle cx="34.5" cy="46.5" r="1.8" fill="#FFFFFF" opacity={0.85} />
    </Svg>
  );
}

/** Calm server-side issue illustration (distinct from device offline). */
function ServerErrorIllustration() {
  return (
    <Svg width={68} height={60} viewBox="0 0 68 60" fill="none">
      <Rect
        x="14"
        y="10"
        width="40"
        height="16"
        rx="5"
        fill="#F3F4F6"
        stroke="#D1D5DB"
        strokeWidth={1.6}
      />
      <Circle cx="22" cy="18" r="2.2" fill="#8A847C" />
      <Rect x="29" y="16.5" width="17" height="3" rx="1.5" fill="#D1D5DB" />
      <Rect
        x="14"
        y="31"
        width="40"
        height="16"
        rx="5"
        fill="#F3F4F6"
        stroke="#D1D5DB"
        strokeWidth={1.6}
      />
      <Circle cx="22" cy="39" r="2.2" fill="#8A847C" />
      <Rect x="29" y="37.5" width="14" height="3" rx="1.5" fill="#D1D5DB" />
      {/* Small status dot indicating server error */}
      <Circle cx="52" cy="44" r="9" fill="#EA3F4A" />
      <Rect x="50.8" y="38.8" width="2.4" height="6.2" rx="1.2" fill="#FFFFFF" />
      <Circle cx="52" cy="48.2" r="1.4" fill="#FFFFFF" />
    </Svg>
  );
}

/**
 * Full-page content-area error state.
 * Replaces ONLY the listings/content region while keeping search bar, filter
 * chips, tab bar, and DesktopScaleToggle mounted and visible.
 */
export function ConnectionErrorState({
  variant,
  onAction,
  busy = false,
  compact = false,
  style,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { isUnhealthy, isMaintenance } = useServiceStatus();
  const isMobileLayout = Platform.OS !== "web" || width < 768;
  const isOffline = variant === "offline";
  const suppressedByGlobalBanner = !isOffline && isUnhealthy;

  // When the global degraded/maintenance banner is active, suppress repeated
  // per-page "Something went wrong on our side" server-error blocks so only
  // the single top banner owns the outage message.
  if (suppressedByGlobalBanner) {
    const quietCopy = isMaintenance
      ? SERVICE_STATUS_COPY.maintenancePageNote
      : SERVICE_STATUS_COPY.degradedPageNote;
    return (
      <View
        testID="service-status-suppressed-state"
        role="status"
        style={[
          styles.suppressedWrap,
          compact && styles.suppressedWrapCompact,
          style,
        ]}
      >
        <Text style={styles.suppressedText}>{quietCopy}</Text>
        {!compact ? (
          <Pressable
            testID="connection-error-action"
            accessibilityRole="button"
            accessibilityLabel={NETWORK_COPY.serverAction}
            disabled={busy}
            onPress={onAction}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.button,
              hovered && styles.buttonHover,
              pressed && styles.buttonPressed,
              busy && styles.buttonDisabled,
            ]}
          >
            <Text style={styles.buttonText}>
              {busy ? "Checking…" : NETWORK_COPY.serverAction}
            </Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  const title = isOffline ? NETWORK_COPY.offlineTitle : NETWORK_COPY.serverTitle;
  const body = isOffline ? NETWORK_COPY.offlineBody : NETWORK_COPY.serverBody;
  const actionLabel = isOffline
    ? NETWORK_COPY.offlineAction
    : NETWORK_COPY.serverAction;

  // On mobile / native full-page states, anchor the block in the upper half of
  // the content area (matching the reference layout) and reserve safe-area-aware
  // clearance below so the bottom toast never covers the Refresh button on any
  // iPhone screen size.
  const responsiveLayoutStyle: ViewStyle | undefined = compact
    ? undefined
    : isMobileLayout
      ? {
          justifyContent: "flex-start",
          paddingTop:
            Platform.OS === "web"
              ? 44
              : Math.round(Math.max(insets.top * 0.65, 24) + 12),
          paddingBottom: insets.bottom + MOBILE_TOAST_AND_TAB_CLEARANCE,
        }
      : styles.wrapDesktop;

  return (
    <View
      testID={isOffline ? "unable-to-connect-state" : "server-error-state"}
      accessibilityRole="alert"
      style={[
        styles.wrap,
        responsiveLayoutStyle,
        compact && styles.wrapCompact,
        style,
      ]}
    >
      <View
        style={styles.art}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {isOffline ? <OfflineWifiIllustration /> : <ServerErrorIllustration />}
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>
      <Pressable
        testID="connection-error-action"
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
        disabled={busy}
        onPress={onAction}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
          styles.button,
          hovered && styles.buttonHover,
          pressed && styles.buttonPressed,
          busy && styles.buttonDisabled,
        ]}
      >
        <Text style={styles.buttonText}>{busy ? "Refreshing…" : actionLabel}</Text>
      </Pressable>
    </View>
  );
}

const webPointer = Platform.OS === "web" ? ({ cursor: "pointer" } as ViewStyle) : {};

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
    paddingHorizontal: 24,
    alignItems: "center",
    justifyContent: "flex-start",
  },
  wrapDesktop: {
    paddingTop: 18,
    paddingBottom: 196,
    justifyContent: "flex-start",
  },
  wrapCompact: {
    minHeight: 240,
    paddingVertical: 32,
    justifyContent: "center",
  },
  art: {
    marginBottom: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.3,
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
    maxWidth: 320,
    marginBottom: 24,
  },
  button: {
    minHeight: 44,
    minWidth: 118,
    paddingHorizontal: 26,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: Studently.color.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
    ...webPointer,
  },
  buttonHover: {
    backgroundColor: "#E6E8EC",
  },
  buttonPressed: {
    opacity: 0.84,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    lineHeight: 20,
    color: Studently.color.ink,
  },
  suppressedWrap: {
    width: "100%",
    paddingHorizontal: 24,
    paddingVertical: 48,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  suppressedWrapCompact: {
    paddingVertical: 20,
  },
  suppressedText: {
    fontFamily: Studently.type.body,
    fontSize: 14.5,
    lineHeight: 21,
    color: Studently.color.inkMuted,
    textAlign: "center",
    maxWidth: 360,
  },
});
