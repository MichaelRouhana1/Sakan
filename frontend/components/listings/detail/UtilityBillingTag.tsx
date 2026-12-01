import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";
import { LText } from "@/components/lister/Typography";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Studently } from "@/constants/theme";
import type { UtilityBillingStatus, UtilityOtherCostItem } from "@/lib/rentInclusion";

type TagProps = {
  status: UtilityBillingStatus;
  /** Semantic item name for screen readers (e.g. "Generator fee", "Water bill", "Wi-Fi"). */
  context?: string;
  testID?: string;
};

/**
 * Consistent billing tag matching WaterFactChips / PowerFactChip geometry:
 * green check pill for "Included in rent", crisp neutral grey pill for "Billed separately".
 */
export function UtilityBillingTag({ status, context, testID }: TagProps) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);

  if (status == null) return null;

  const included = status === "included";
  const label = included ? "Included in rent" : "Billed separately";
  const a11yLabel = context ? `${context}: ${label}` : label;

  return (
    <View
      testID={testID}
      accessibilityLabel={a11yLabel}
      style={[styles.tag, included ? styles.tagIncluded : styles.tagSeparate]}
    >
      {included ? (
        <Ionicons
          name="checkmark"
          size={designSize(13)}
          color="#15803D"
          style={styles.icon}
          accessible={false}
          aria-hidden
        />
      ) : (
        <View style={styles.separateDot} aria-hidden />
      )}
      <LText
        variant="caption"
        style={[
          styles.tagText,
          included ? styles.tagTextIncluded : styles.tagTextSeparate,
        ]}
      >
        {label}
      </LText>
    </View>
  );
}

type OtherCostsProps = {
  items: readonly UtilityOtherCostItem[];
  variant: "web" | "mobile";
};

/** Compact row for rent-inclusion items without a dedicated utility column (cooking gas, building fees, parking). */
export function UtilityOtherCostsRow({ items, variant }: OtherCostsProps) {
  const { styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);

  if (!items.length) return null;

  if (variant === "web") {
    return (
      <View testID="utility-other-costs" style={styles.webRow}>
        <LText variant="label" tone="muted" style={styles.webLabel}>
          Other costs
        </LText>
        <View style={styles.webItems}>
          {items.map((item, idx) => (
            <View key={item.key} style={styles.webItem}>
              {idx > 0 ? <View style={styles.webSep} aria-hidden /> : null}
              <LText variant="caption" style={styles.costName}>
                {item.label}
              </LText>
              <UtilityBillingTag
                status={item.included ? "included" : "separate"}
                context={item.label}
                testID={`rent-inclusion-${item.key}`}
              />
            </View>
          ))}
        </View>
      </View>
    );
  }

  return (
    <View testID="utility-other-costs" style={styles.mobileBox}>
      <LText variant="caption" tone="muted" style={styles.mobileLabel}>
        Other costs
      </LText>
      <View style={styles.mobileItems}>
        {items.map((item) => (
          <View key={item.key} style={styles.mobileItem}>
            <LText variant="caption" style={styles.costName}>
              {item.label}
            </LText>
            <UtilityBillingTag
              status={item.included ? "included" : "separate"}
              context={item.label}
              testID={`rent-inclusion-${item.key}`}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  tag: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: "100%",
  },
  tagIncluded: {
    backgroundColor: "#EEF8F1",
    borderColor: "rgba(21, 128, 61, 0.2)",
  },
  tagSeparate: {
    backgroundColor: "rgba(26, 26, 26, 0.04)",
    borderColor: "rgba(26, 26, 26, 0.1)",
  },
  icon: {
    flexShrink: 0,
    marginLeft: -1,
  },
  separateDot: {
    width: 5,
    height: 5,
    borderRadius: 999,
    backgroundColor: "#9A958E",
    flexShrink: 0,
  },
  tagText: {
    fontSize: 11.5,
    lineHeight: 15,
    letterSpacing: 0.1,
    fontFamily: Studently.type.bodySemi,
    flexShrink: 1,
  },
  tagTextIncluded: {
    color: "#14532D",
  },
  tagTextSeparate: {
    color: "#57534E",
  },

  webRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 16,
    rowGap: 8,
    marginHorizontal: 24,
    marginTop: 6,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  webLabel: {
    flexShrink: 0,
  },
  webItems: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 16,
    rowGap: 8,
    flex: 1,
    minWidth: 0,
  },
  webItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  webSep: {
    width: 1,
    height: 12,
    backgroundColor: "rgba(26, 26, 26, 0.12)",
    marginRight: 7,
  },

  mobileBox: {
    gap: 8,
    padding: 12,
    borderRadius: Studently.radius.md,
    backgroundColor: Studently.color.surfaceMuted,
    borderWidth: 1,
    borderColor: Studently.color.border,
  },
  mobileLabel: {
    fontFamily: Studently.type.bodySemi,
  },
  mobileItems: {
    gap: 8,
  },
  mobileItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  costName: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: Studently.type.bodyMedium,
    color: Studently.color.ink,
  },
});
