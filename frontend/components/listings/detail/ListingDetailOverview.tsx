import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";
import { LText } from "@/components/lister/Typography";
import {
  availabilityLabel,
  ListingAvailabilityBadge,
} from "@/components/listings/ListingAvailabilityBadge";
import { ListingListRatingDisplay } from "@/components/listings/ListingRatingBadge";
import { ListingMoneyStack } from "@/components/listings/detail/ListingMoneyStack";
import { listingMoveInRows } from "@/components/listings/detail/listingMoveIn";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Studently } from "@/constants/theme";
import { formatFreshUsd } from "@/lib/format";
import { rentPriceType } from "@/lib/rentPriceType";
import type { Listing } from "@/types/listing";

type Props = {
  listing: Listing;
};

export function ListingDetailOverview({ listing }: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);

  const title =
    listing.title?.trim() ||
    listing.pbsaBuildingName?.trim() ||
    listing.area;
  const locationText = listing.landmark
    ? `${listing.landmark}, ${listing.area}`
    : listing.area;
  const hasAvailabilityBadge = Boolean(availabilityLabel(listing.availability));
  const rating = listing.rating;
  const reviewCount = listing.reviewCount ?? 0;
  const hasRating = reviewCount >= 1 && rating != null && Number.isFinite(rating);
  const hasMoveIn = listingMoveInRows(listing).length > 0;

  const isMultiUnit = Boolean(listing.placeContext?.isMultiUnit);
  const priceUnit = isMultiUnit
    ? `/ ${
        listing.unitType === "shared_bed"
          ? "bed"
          : listing.unitType === "private_room"
            ? "room"
            : "apt"
      } · mo`
    : "/ month";

  return (
    <View testID="listing-detail-overview" style={styles.card}>
      <View style={styles.headerBlock}>
        {hasAvailabilityBadge ? (
          <ListingAvailabilityBadge availability={listing.availability} />
        ) : null}

        <LText variant="display" accessibilityRole="header" style={styles.title}>
          {title}
        </LText>

        <View style={styles.locationRow}>
          <Ionicons
            name="location-outline"
            size={designSize(14)}
            color={Studently.color.inkMuted}
            style={styles.locationIcon}
            accessible={false}
            aria-hidden
          />
          <LText variant="caption" tone="muted" style={styles.address}>
            {locationText}
          </LText>
        </View>
      </View>

      <View style={styles.priceRatingRow}>
        <View style={styles.priceGroup}>
          <LText variant="display" style={[rentPriceType, styles.price]}>
            {formatFreshUsd(listing.monthlyRentUsd)}
          </LText>
          <LText variant="caption" tone="muted" style={styles.priceUnit}>
            {priceUnit}
          </LText>
        </View>

        {hasRating ? (
          <View style={styles.ratingWrap}>
            <ListingListRatingDisplay rating={rating} reviewCount={reviewCount} />
          </View>
        ) : null}
      </View>

      {hasMoveIn ? (
        <View testID="listing-overview-ledger" style={styles.ledgerWrap}>
          <ListingMoneyStack listing={listing} layout="ledger" />
        </View>
      ) : null}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  card: {
    backgroundColor: Studently.color.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    marginTop: -24,
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 14,
    gap: 14,
  },
  headerBlock: {
    gap: 6,
  },
  title: {
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.45,
    color: Studently.color.ink,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 5,
  },
  locationIcon: {
    marginTop: 2,
    flexShrink: 0,
  },
  address: {
    flex: 1,
    minWidth: 0,
    fontSize: 13.5,
    lineHeight: 19,
  },
  priceRatingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    columnGap: 12,
    rowGap: 8,
  },
  priceGroup: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 4,
  },
  price: {
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: -0.4,
    color: Studently.color.ink,
  },
  priceUnit: {
    fontSize: 13,
    lineHeight: 18,
  },
  ratingWrap: {
    flexShrink: 0,
  },
  ledgerWrap: {
    borderTopWidth: 1,
    borderTopColor: "rgba(26, 26, 26, 0.10)",
    paddingTop: 14,
  },
});
