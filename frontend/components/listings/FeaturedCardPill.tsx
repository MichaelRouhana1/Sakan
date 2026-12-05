import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Image, Platform, StyleSheet, Text, View } from "react-native";
import { studentlyShadow } from "@/lib/studentlyShadow";

export const FEATURED_CARD_GOLD = "#F5B400";
export const FEATURED_CARD_BORDER = "#D49B00";

const FEATURED_GEM_ASSET = require("@/assets/images/featured-pin-gem.png");

type Props = {
  /** Compact sizing for tighter list thumbnails (e.g. native Saved list). */
  compact?: boolean;
};

/**
 * Small jewel-like top-left photo pill marking featured listings.
 * Reuses the map pin gem PNG asset and keeps high contrast over any photo.
 */
export function FeaturedCardPill({ compact = false }: Props) {
  const { styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);

  return (
    <View
      testID="featured-card-pill"
      accessibilityLabel="Featured listing"
      style={[
        styles.pill,
        compact && styles.pillCompact,
        Platform.OS === "web" ? (webPillSurface as object) : null,
        { pointerEvents: "none" },
      ]}
    >
      <Image
        source={FEATURED_GEM_ASSET}
        style={[styles.gem, compact && styles.gemCompact]}
        resizeMode="contain"
        fadeDuration={0}
        accessibilityElementsHidden
      />
      <Text style={[styles.label, compact && styles.labelCompact]} numberOfLines={1}>
        Featured
      </Text>
    </View>
  );
}

const webPillSurface = {
  backdropFilter: "blur(8px)",
  WebkitBackdropFilter: "blur(8px)",
};

const baseStyles = StyleSheet.create({
  pill: {
    position: "absolute",
    top: 10,
    left: 10,
    zIndex: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
    paddingLeft: 6,
    paddingRight: 8,
    borderRadius: 999,
    backgroundColor: "rgba(255, 253, 246, 0.94)",
    borderWidth: 1,
    borderColor: "rgba(212, 155, 0, 0.62)",
    ...studentlyShadow({ color: "#121826", y: 2, blur: 6, opacity: 0.14, elevation: 3 }),
  },
  pillCompact: {
    top: 8,
    left: 8,
    paddingVertical: 3,
    paddingLeft: 5,
    paddingRight: 7,
    gap: 3,
  },
  gem: {
    width: 11,
    height: 14,
  },
  gemCompact: {
    width: 10,
    height: 12,
  },
  label: {
    fontSize: 11,
    lineHeight: 13,
    fontWeight: "700",
    letterSpacing: 0.15,
    color: "#5C3D00",
  },
  labelCompact: {
    fontSize: 10,
    lineHeight: 12,
  },
});
