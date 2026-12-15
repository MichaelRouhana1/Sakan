import { FavoriteButton } from '@/components/ui/FavoriteButton';
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { ListingAvailabilityBadge } from "@/components/listings/ListingAvailabilityBadge";
import { ListingCardCarousel } from "@/components/listings/ListingCardCarousel";
import { FeaturedMapTag } from "@/components/listings/FeaturedMapTag";
import {
  ListingFeatureBadge,
  ListingGridRatingBadge,
  listingImageCornerBadge,
} from "@/components/listings/ListingRatingBadge";
import {
  useIsSaved,
  useToggleSaved,
} from "@/features/saved/useSavedListings";
import { Studently } from "@/constants/theme";
import { formatFreshUsd } from "@/lib/format";
import { cardPhotoHeight } from "@/lib/listingPhotoFrames";
import { listingCardSubtitle, listingCardTitle } from "@/lib/listingCardMeta";
import { studentlyShadow } from "@/lib/studentlyShadow";
import type { Listing } from "@/types/listing";

const CARD_BORDER = "#E2E8F0";

type Props = {
  listing: Listing;
  width: number;
  onPress: () => void;
};

function photoUrls(listing: Listing): string[] {
  const urls = [...(listing.photos ?? [])]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((photo) => photo.url)
    .filter(Boolean);
  if (!urls.length && listing.coverUrl) urls.push(listing.coverUrl);
  return urls;
}

export const MAP_CAROUSEL_BODY_H = 96;

export function ListingMapCarouselCard({ listing, width, onPress }: Props) {
  const title = listingCardTitle(listing);
  const subtitle = listingCardSubtitle(listing);
  const rentLabel = formatFreshUsd(listing.monthlyRentUsd);
  const { data: isSaved = false } = useIsSaved(listing.id);
  const toggleSaved = useToggleSaved();
  const photoHeight = cardPhotoHeight(width);
  const badge = listingImageCornerBadge(listing, "grid");
  const label = `${listing.isFeatured ? "Featured listing, " : ""}${title}, ${rentLabel} per month. Open listing.`;

  return (
    <View style={[styles.card, { width }]}>
      <View style={[styles.media, { height: photoHeight }]}>
        <ListingCardCarousel
          urls={photoUrls(listing)}
          onPressCard={onPress}
          style={{ height: photoHeight }}
        />

        <FavoriteButton
          saved={isSaved}
          onPress={() => toggleSaved.mutate(listing)}
          iconSize={16}
          style={styles.heart}
        />

        {badge?.kind === "rating" ? (
          <ListingGridRatingBadge
            rating={badge.rating!}
            reviewCount={badge.reviewCount!}
          />
        ) : badge?.kind === "feature" ? (
          <ListingFeatureBadge label={badge.label!} />
        ) : null}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={styles.body}
      >
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          {listing.isFeatured ? <FeaturedMapTag /> : null}
        </View>
        <ListingAvailabilityBadge availability={listing.availability} />
        <Text style={styles.meta} numberOfLines={1}>
          {subtitle}
        </Text>
        <View style={styles.divider} />
        <Text style={styles.priceLine}>
          <Text style={styles.from}>From </Text>
          <Text style={styles.price}>{rentLabel}</Text>
          <Text style={styles.unit}>/month</Text>
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: "relative",
    backgroundColor: Studently.color.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    overflow: "hidden",
    ...(Platform.OS === "web"
      ? { transform: [{ translateZ: 0 }] }
      : null),
  },
  media: {
    position: "relative",
    zIndex: 2,
    width: "100%",
    overflow: "hidden",
    backgroundColor: Studently.color.primaryMist,
    borderTopLeftRadius: 15,
    borderTopRightRadius: 15,
  },
  heart: {
    position: "absolute",
    top: 12,
    right: 12,
    zIndex: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: CARD_BORDER,
    ...studentlyShadow({ y: 2, blur: 6, opacity: 0.12, elevation: 2 }),
  },
  body: {
    zIndex: 1,
    borderBottomLeftRadius: 15,
    borderBottomRightRadius: 15,
    height: MAP_CAROUSEL_BODY_H,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 8,
    backgroundColor: "#FFFFFF",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
  },
  title: {
    flexShrink: 1,
    fontFamily: Studently.type.bodyBold,
    fontSize: 16,
    lineHeight: 21,
    color: Studently.color.ink,
    letterSpacing: -0.15,
  },
  meta: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    lineHeight: 17,
    color: Studently.color.inkMuted,
    marginTop: 1,
  },
  divider: {
    marginTop: 6,
    marginBottom: 4,
    borderTopWidth: 1,
    borderStyle: "dashed",
    borderColor: CARD_BORDER,
  },
  priceLine: {
    fontFamily: Studently.type.body,
  },
  from: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    color: Studently.color.inkMuted,
  },
  price: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 17,
    color: Studently.color.ink,
  },
  unit: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    color: Studently.color.inkMuted,
  },
});
