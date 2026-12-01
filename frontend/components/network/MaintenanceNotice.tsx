import React from "react";
import { StyleSheet, Text, View, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Studently } from "@/constants/theme";
import { SERVICE_STATUS_COPY } from "@/features/network/networkConfig";

type Props = {
  message?: string;
  compact?: boolean;
  style?: ViewStyle;
  testID?: string;
};

/**
 * Calm inline notice shown inside posting/editing forms and write surfaces
 * while Studently is in maintenance mode. Full hairline border + slate tint
 * (never a one-sided accent bar).
 */
export function MaintenanceReadOnlyNotice({
  message = SERVICE_STATUS_COPY.maintenanceFormNote,
  compact = false,
  style,
  testID = "maintenance-readonly-notice",
}: Props) {
  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.box, compact && styles.boxCompact, style]}
    >
      <View style={styles.iconWrap} accessibilityElementsHidden>
        <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
          <Path
            d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z"
            stroke="#334155"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>
      <Text style={[styles.text, compact && styles.textCompact]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: "#EEF2F7",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  boxCompact: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  iconWrap: {
    marginTop: 2,
    flexShrink: 0,
  },
  text: {
    flex: 1,
    minWidth: 0,
    fontFamily: Studently.type.bodyMedium,
    fontSize: 13.5,
    lineHeight: 19,
    color: "#1E293B",
  },
  textCompact: {
    fontSize: 12.5,
    lineHeight: 17,
  },
});
