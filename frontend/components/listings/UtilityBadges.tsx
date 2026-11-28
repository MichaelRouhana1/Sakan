import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";
import { LText } from "@/components/lister/Typography";
import { Studently } from "@/constants/theme";
import { labelElectricity, labelWater } from "@/lib/listingLabels";
import type { Listing } from "@/types/listing";

type Props = {
  listing: Pick<
    Listing,
    | "electricity"
    | "water"
    | "wifiIncluded"
    | "routerUps"
    | "elevator24_7"
    | "hasElevator"
    | "waterBillIncluded"
    | "buildingFeesIncluded"
    | "parkingIncludedInRent"
    | "amenities"
    | "cardBadges"
  >;
  compact?: boolean;
  variant?: "default" | "detail";
};

function Badge({
  icon,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
}) {
  return (
    <View style={styles.badge}>
      <Ionicons name={icon} size={13} color={Studently.color.primaryDeep} />
      <LText variant="caption" style={styles.label} numberOfLines={1}>
        {label}
      </LText>
    </View>
  );
}

export function UtilityBadges({ listing, compact, variant = "default" }: Props) {
  const savedOrder = listing.cardBadges;
  const sortByCardBadges = <T extends { keys: string[] }>(list: T[]): T[] => {
    if (!savedOrder || savedOrder.length === 0) return list;
    const rankOf = (item: T): number => {
      let best = Number.POSITIVE_INFINITY;
      for (const k of item.keys) {
        const idx = savedOrder.indexOf(k);
        if (idx >= 0 && idx < best) best = idx;
      }
      return best;
    };
    return [...list].sort((a, b) => rankOf(a) - rankOf(b));
  };

  const items: {
    keys: string[];
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
  }[] = [
    { keys: ["power_24", "solar", "cuts"], icon: "flash-outline", label: labelElectricity(listing.electricity) },
    { keys: ["water_24", "tank"], icon: "water-outline", label: labelWater(listing.water) },
    {
      keys: ["wifi", "ups_wifi"],
      icon: "wifi-outline",
      label: listing.wifiIncluded ? "Wi‑Fi" : "Ask about Wi‑Fi",
    },
  ];
  if (listing.routerUps) {
    items.push({ keys: ["ups_wifi"], icon: "battery-charging-outline", label: "UPS" });
  }
  if (listing.elevator24_7) {
    items.push({ keys: ["elevator", "has_elevator"], icon: "swap-vertical-outline", label: "Elevator" });
  }
  if (listing.waterBillIncluded) {
    items.push({ keys: ["water_in_rent"], icon: "water-outline", label: "Water in rent" });
  }
  if (listing.buildingFeesIncluded) {
    items.push({ keys: ["fees_in_rent"], icon: "business-outline", label: "Fees in rent" });
  }
  if (
    listing.parkingIncludedInRent &&
    (listing.amenities ?? []).includes("parking")
  ) {
    items.push({ keys: ["parking_in_rent"], icon: "car-outline", label: "Parking in rent" });
  }

  const detailItems: typeof items = [];
  if (listing.electricity === "generator_24_7") {
    detailItems.push({ keys: ["power_24"], icon: "flash-outline", label: "24/7 power" });
  }
  if (listing.wifiIncluded) {
    detailItems.push({ keys: ["wifi", "ups_wifi"], icon: "wifi-outline", label: "Wi-Fi included" });
  }
  if (listing.water === "state_well_24_7") {
    detailItems.push({ keys: ["water_24"], icon: "water-outline", label: "24/7 water" });
  }
  if (listing.hasElevator !== false && listing.elevator24_7) {
    detailItems.push({ keys: ["elevator"], icon: "swap-vertical-outline", label: "24/7 elevator" });
  }
  if (listing.routerUps) {
    detailItems.push({ keys: ["ups_wifi"], icon: "battery-charging-outline", label: "Router backup" });
  }
  const detail = variant === "detail";
  const orderedDetail = sortByCardBadges(detailItems);
  const orderedItems = sortByCardBadges(items);
  const shown = detail ? orderedDetail.slice(0, 3) : compact ? orderedItems.slice(0, 3) : orderedItems;
  if (!shown.length) return null;

  return (
    <View style={styles.row} testID={detail ? "detail-utility-badges" : undefined}>
      {shown.map((item) => (
        <Badge key={item.label} icon={item.icon} label={item.label} />
      ))}
      {!detail && compact && items.length > 3 ? (
        <View style={styles.badge}>
          <LText variant="caption" tone="muted">
            +{items.length - 3}
          </LText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: Studently.radius.sm,
    backgroundColor: Studently.color.surfaceMuted,
    borderWidth: 1,
    borderColor: Studently.color.border,
    maxWidth: "100%",
  },
  label: {
    fontFamily: Studently.type.bodyMedium,
    color: Studently.color.ink,
  },
});
