import React from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import Svg, { Path } from "react-native-svg";
import { Studently } from "@/constants/theme";

type Props = {
  title?: string;
  subtitle?: string;
  primaryLabel?: string;
  secondaryLabel?: string;
  onContinue: () => void;
  onStartOver: () => void;
  style?: ViewStyle;
  testID?: string;
};

/**
 * Compact inline prompt shown when a saved device draft is available on return.
 * Warm Studently tint + full hairline border (never a one-sided accent bar).
 */
export function DraftRestoreBanner({
  title = "Continue where you left off?",
  subtitle = "We saved your unsaved changes on this device.",
  primaryLabel = "Continue",
  secondaryLabel = "Start over",
  onContinue,
  onStartOver,
  style,
  testID = "draft-restore-banner",
}: Props) {
  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.card, style]}
    >
      <View style={styles.row}>
        <View style={styles.iconWrap} accessibilityElementsHidden>
          <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
            <Path
              d="M3 12a9 9 0 1 0 3-6.7L3 8"
              stroke={Studently.color.ink}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Path
              d="M3 3v5h5"
              stroke={Studently.color.ink}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Path
              d="M12 7v5l3 2"
              stroke={Studently.color.primary}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
        <View style={styles.copy}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Pressable
          testID="draft-restore-continue"
          accessibilityRole="button"
          accessibilityLabel={primaryLabel}
          onPress={onContinue}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
            styles.primaryBtn,
            hovered && styles.primaryBtnHover,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.primaryText}>{primaryLabel}</Text>
        </Pressable>
        <Pressable
          testID="draft-restore-discard"
          accessibilityRole="button"
          accessibilityLabel={secondaryLabel}
          onPress={onStartOver}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
            styles.secondaryBtn,
            hovered && styles.secondaryBtnHover,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.secondaryText}>{secondaryLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const webPointer = Platform.OS === "web" ? ({ cursor: "pointer" } as ViewStyle) : {};

const styles = StyleSheet.create({
  card: {
    width: "100%",
    backgroundColor: "#FAF8F5",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5DFD6",
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#EFECE6",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    marginTop: 1,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.2,
    color: Studently.color.ink,
  },
  subtitle: {
    fontFamily: Studently.type.body,
    fontSize: 13.5,
    lineHeight: 19,
    color: Studently.color.inkMuted,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    paddingLeft: 44,
  },
  primaryBtn: {
    minHeight: 36,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: Studently.color.ink,
    alignItems: "center",
    justifyContent: "center",
    ...webPointer,
  },
  primaryBtnHover: {
    backgroundColor: "#2E2E2E",
  },
  primaryText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13.5,
    lineHeight: 18,
    color: "#FFFFFF",
  },
  secondaryBtn: {
    minHeight: 36,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: "#EFECE6",
    alignItems: "center",
    justifyContent: "center",
    ...webPointer,
  },
  secondaryBtnHover: {
    backgroundColor: "#E5DFD6",
  },
  secondaryText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13.5,
    lineHeight: 18,
    color: Studently.color.ink,
  },
  pressed: {
    opacity: 0.84,
  },
});
