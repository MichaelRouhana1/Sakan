import { StyleSheet } from "react-native";
import { Studently } from "@/constants/theme";

/**
 * Shared listing-detail section chrome:
 * - Mobile ("card"): containerless sections on a continuous surface, separated
 *   by hairline dividers from the mobile scroll container.
 * - Desktop ("web"): un-carded sections with 24px horizontal gutter.
 */
export type ListingDetailVariant = "card" | "web";

export const listingDetailChrome = StyleSheet.create({
  card: {
    backgroundColor: "transparent",
    paddingVertical: 22,
  },
  web: {
    paddingHorizontal: 24,
  },
  cardHeading: {
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.3,
    fontFamily: Studently.type.bodyBold,
    color: Studently.color.ink,
  },
  webHeading: {
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.3,
    fontFamily: Studently.type.bodyBold,
  },
});
