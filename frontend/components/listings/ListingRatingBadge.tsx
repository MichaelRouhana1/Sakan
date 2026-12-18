import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { StyleSheet, Text, View } from "react-native";
import { studentlyShadow } from "@/lib/studentlyShadow";
import type { Listing } from "@/types/listing";

/** Featured / New chip on a listing photo. */
export function ListingFeatureBadge({ label }: { label: string }) {
  const { styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  return (
    <View style={[styles.feature, { pointerEvents: "none" }]}>
      <Text style={styles.featureText}>{label}</Text>
    </View>
  );
}

/** Featured or New chip for a listing photo. */
export function listingImageCornerBadge(
  listing: Listing,
): { kind: "feature"; label: string } | null {
  if (
    listing.promotion?.type === "featured" &&
    Date.parse(listing.promotion.endsAt) > Date.now()
  ) {
    return { kind: "feature", label: "Featured" };
  }

  if (listing.boostedUntil && new Date(listing.boostedUntil) > new Date()) {
    return { kind: "feature", label: "Featured" };
  }

  if (listing.publishedAt) {
    const ageMs = Date.now() - new Date(listing.publishedAt).getTime();
    if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < 1000 * 60 * 60 * 24 * 14) {
      return { kind: "feature", label: "New" };
    }
  }

  return null;
}

const baseStyles = StyleSheet.create({
  feature: {
    position: "absolute",
    left: 8,
    bottom: 8,
    zIndex: 10,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.95)",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    ...studentlyShadow({ y: 1, blur: 4, opacity: 0.1 }),
  },
  featureText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#121826",
  },
});
