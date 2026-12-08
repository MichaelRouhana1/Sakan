import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { StyleSheet, View } from "react-native";
import { LText } from "@/components/lister/Typography";
import { listingMoveInRows } from "@/components/listings/detail/listingMoveIn";
import { Studently } from "@/constants/theme";
import type { Listing } from "@/types/listing";

type Props = {
  listing: Listing;
  align?: "start" | "end";
  /** `ledger` = three-cell stub. `stack` = compact stacked facts. */
  layout?: "ledger" | "stack";
};

export function ListingMoneyStack({
  listing,
  align = "start",
  layout,
}: Props) {const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const rows = listingMoveInRows(listing);
  if (rows.length === 0) return null;
  const mode = layout ?? (align === "end" ? "stack" : "ledger");

  if (mode === "ledger") {
    return (
      <View style={styles.ledger}>
        {rows.map((row, i) => {
          const isLast = i === rows.length - 1;
          return (
            <View
              key={row.label}
              style={[
                styles.cell,
                i > 0 && styles.cellRule,
                !isLast && styles.cellPadRight,
              ]}
            >
              <LText variant="caption" style={styles.kicker}>
                {row.label}
              </LText>
              <LText variant="caption" style={styles.amt}>
                {row.value}
              </LText>
            </View>
          );
        })}
      </View>
    );
  }

  return (
    <View style={[styles.stack, align === "end" && styles.end]}>
      {rows.map((row) => (
        <View
          key={row.label}
          style={[styles.stackCell, align === "end" && styles.end]}
        >
          <LText variant="caption" style={styles.kicker}>
            {row.label}
          </LText>
          <LText variant="caption" style={styles.amt}>
            {row.value}
          </LText>
        </View>
      ))}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  ledger: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  cell: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  cellPadRight: {
    paddingRight: 10,
  },
  cellRule: {
    borderLeftWidth: 1,
    borderLeftColor: "rgba(26, 26, 26, 0.10)",
    paddingLeft: 12,
  },
  stack: {
    gap: 8,
    marginTop: 4,
  },
  stackCell: {
    gap: 1,
  },
  end: {
    alignItems: "flex-end",
  },
  kicker: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 0.65,
    textTransform: "uppercase",
    color: Studently.color.inkMuted,
  },
  amt: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13.5,
    lineHeight: 18,
    color: Studently.color.ink,
    fontVariant: ["tabular-nums"],
  },
});
