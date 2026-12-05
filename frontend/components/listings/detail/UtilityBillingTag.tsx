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
  /** "pill" (default) for desktop columns; "inline" for quiet, borderless mobile ledger rows. */
  variant?: "pill" | "inline";
  testID?: string;
};

/**
 * Consistent billing indicator:
 * - "pill" (desktop): green check pill for "Included in rent", crisp neutral grey pill for "Billed separately".
 * - "inline" (mobile): quiet borderless check text for "Included in rent", subtle neutral capsule for "Billed separately"
 *   so extra costs stand out without pill fatigue.
 */
export function UtilityBillingTag({
  status,
  context,
  variant = "pill",
  testID,
}: TagProps) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);

  if (status == null) return null;

  const included = status === "included";
  const inline = variant === "inline";
  const label = included ? "Included in rent" : "Billed separately";
  const a11yLabel = context ? `${context}: ${label}` : label;

  return (
    <View
      testID={testID}
      accessibilityLabel={a11yLabel}
      style={
        inline
          ? [styles.inlineTag, !included && styles.inlineTagSeparate]
          : [styles.tag, included ? styles.tagIncluded : styles.tagSeparate]
      }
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
        style={
          inline
            ? [
                styles.inlineTagText,
                included
                  ? styles.inlineTagTextIncluded
                  : styles.inlineTagTextSeparate,
              ]
            : [
                styles.tagText,
                included ? styles.tagTextIncluded : styles.tagTextSeparate,
              ]
        }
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
      <LText variant="label" tone="muted" style={styles.mobileLabel}>
        Other costs
      </LText>
      <View style={styles.mobileItems}>
        {items.map((item, idx) => (
          <View
            key={item.key}
            style={[styles.mobileItem, idx > 0 && styles.mobileItemDivider]}
          >
            <LText variant="caption" style={styles.costName}>
              {item.label}
            </LText>
            <UtilityBillingTag
              status={item.included ? "included" : "separate"}
              context={item.label}
              variant="inline"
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
  inlineTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flexShrink: 0,
  },
  inlineTagSeparate: {
    backgroundColor: "rgba(26, 26, 26, 0.055)",
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    gap: 5,
  },
  icon: {
    flexShrink: 0,
    marginLeft: -1,
  },
  separateDot: {
    width: 5,
    height: 5,
    borderRadius: 999,
    backgroundColor: "#8A847C",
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
  inlineTagText: {
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.05,
    flexShrink: 0,
  },
  inlineTagTextIncluded: {
    fontFamily: Studently.type.bodyMedium,
    color: "#166534",
  },
  inlineTagTextSeparate: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: Studently.type.bodySemi,
    color: "#52504C",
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
    marginTop: 10,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 6,
    borderRadius: Studently.radius.md,
    backgroundColor: "#F6F7F8",
  },
  mobileLabel: {
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.5,
    fontFamily: Studently.type.bodySemi,
    color: Studently.color.inkMuted,
    marginBottom: 2,
  },
  mobileItems: {
    gap: 0,
  },
  mobileItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 7,
  },
  mobileItemDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(26, 26, 26, 0.08)",
  },
  costName: {
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: Studently.type.bodyMedium,
    color: Studently.color.ink,
    flexShrink: 1,
  },
});
