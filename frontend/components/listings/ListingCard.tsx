import { FavoriteButton } from '@/components/ui/FavoriteButton';
import { NATIVE_CARD_PHOTO_WIDTH, NATIVE_CARD_PHOTO_MIN_HEIGHT } from "@/lib/listingPhotoFrames";
import { Ionicons } from "@expo/vector-icons";
import { usePathname } from "expo-router";
import { MapPin } from "lucide-react-native";
import { useRef } from "react";
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import {
  isMobileListingTransitionViewport,
  useMobileCardTransitionAnchor,
} from "@/features/listings/mobileListingTransitionStore";
import { FeaturedBorderSweep } from "@/components/listings/FeaturedBorderSweep";
import { FEATURED_CARD_BORDER, FeaturedCardPill } from "@/components/listings/FeaturedCardPill";
import { ListingAmberPillView } from "@/components/listings/ListingAmberPill";
import { ListingAvailabilityBadge } from "@/components/listings/ListingAvailabilityBadge";
import { ListingCardCarousel } from "@/components/listings/ListingCardCarousel";
import {
  ListingFeatureBadge,
  ListingRatingBadge,
  listingImageCornerBadge,
} from "@/components/listings/ListingRatingBadge";
import {
  useIsSaved,
  useToggleSaved,
} from "@/features/saved/useSavedListings";
import { Studently } from "@/constants/theme";
import { formatFreshUsd } from "@/lib/format";
import {
  formatCampusWalkLine,
  isHighlightCardBadge,
  listingAmberPillGroups,
  listingDisplayCardPills,
  listingCardSubtitle,
  listingCardTitle,
} from "@/lib/listingCardMeta";
import { labelListingType } from "@/lib/listingLabels";
import { resolveMediaUrls } from "@/lib/mediaUrl";
import type { Listing } from "@/types/listing";

type Props = {
  listing: Listing;
  index?: number;
  onPress?: () => void;
  showDistance?: boolean;
  /** Featured visual variant; defaults to `Boolean(listing.isFeatured)`. */
  featured?: boolean;
};

const CARD_BORDER = "#E2E8F0";

function photoUrls(listing: Listing): string[] {
  const fromPhotos = (listing.photos ?? [])
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((p) => p.url)
    .filter(Boolean);
  if (fromPhotos.length > 0) return resolveMediaUrls(fromPhotos);
  return resolveMediaUrls(listing.coverUrl ? [listing.coverUrl] : []);
}

function ImageCornerBadge({
  listing,
  suppressFeaturedLabel = false,
}: {
  listing: Listing;
  suppressFeaturedLabel?: boolean;
}) {
  const badge = listingImageCornerBadge(listing);
  if (!badge) return null;
  if (badge.kind === "rating") {
    return (
      <ListingRatingBadge
        rating={badge.rating!}
        reviewCount={badge.reviewCount!}
      />
    );
  }
  if (suppressFeaturedLabel && badge.label === "Featured") return null;
  return <ListingFeatureBadge label={badge.label!} />;
}

export function ListingCard({ listing, onPress, showDistance, featured }: Props) {
  const isFeatured = featured ?? Boolean(listing.isFeatured);
  const title = listingCardTitle(listing);
  const subtitle = listingCardSubtitle(listing);
  const rentLabel = formatFreshUsd(listing.monthlyRentUsd);
  const typeBadge = labelListingType(listing.listingType);
  const proximity = showDistance
    ? formatCampusWalkLine(
        listing.distanceMeters,
        listing.nearestCampusName,
      )
    : null;
  const { highlights, amenities } = listingAmberPillGroups(listing);
  const customized = listing.cardBadges != null;
  const orderedPills = listingDisplayCardPills(listing);
  const { data: isSaved = false } = useIsSaved(listing.id);
  const toggleSaved = useToggleSaved();
  const urls = photoUrls(listing);
  const pathname = usePathname();
  const { width: viewportWidth } = useWindowDimensions();
  const cardRef = useRef<View>(null);
  const mediaRef = useRef<View>(null);
  const {
    isHidden: isHiddenForTransition,
    cardTransitionStyle,
    openWithTransition,
  } = useMobileCardTransitionAnchor({
    listing,
    enabled: Boolean(onPress) && isMobileListingTransitionViewport(viewportWidth),
    scopeKey: pathname?.includes("saved") ? "native-saved" : pathname || "native-list",
    cardRef,
    mediaRef,
  });

  const handlePress = onPress
    ? () => {
        if (openWithTransition()) return;
        onPress();
      }
    : undefined;

  return (
    <Animated.View
      ref={cardRef}
      collapsable={false}
      style={[
        styles.card,
        isFeatured && styles.cardFeatured,
        cardTransitionStyle,
        isHiddenForTransition && styles.hiddenForTransition,
      ]}
    >
      <View style={[styles.cardInner, isFeatured && styles.cardInnerFeatured]}>
        <View
          ref={mediaRef}
          collapsable={false}
          style={[{ touchAction: "pan-x" } as any, styles.mediaShell]}
        >
          <ListingCardCarousel
            urls={urls}
            onPressCard={handlePress}
            alwaysShowArrows
            minHeight={NATIVE_CARD_PHOTO_MIN_HEIGHT}
          />
          {isFeatured ? <FeaturedCardPill compact /> : null}
          <ImageCornerBadge listing={listing} suppressFeaturedLabel={isFeatured} />
        </View>

        {/* Column 2 — details */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title}, ${rentLabel} per month`}
          onPress={handlePress}
          style={({ pressed }) => [styles.middle, pressed && styles.pressed]}
        >
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
          <ListingAvailabilityBadge availability={listing.availability} />
          <Text style={styles.meta} numberOfLines={1}>
            {subtitle} · {typeBadge}
          </Text>

          {proximity ? (
            <View style={styles.proximityRow}>
              <MapPin size={11} color={Studently.color.inkMuted} strokeWidth={2} />
              <Text style={styles.proximity} numberOfLines={2}>
                {proximity}
              </Text>
            </View>
          ) : null}

          <View style={styles.divider} />

          {highlights.length > 0 ? (
            <View style={styles.tags}>
              {highlights.map((pill) => (
                <ListingAmberPillView key={pill.key} pill={pill} highlight />
              ))}
            </View>
          ) : null}

          {(customized ? orderedPills : amenities).length > 0 ? (
            <View style={styles.tags}>
              {(customized ? orderedPills : amenities).map((pill) => (
                <ListingAmberPillView
                  key={pill.key}
                  pill={pill}
                  highlight={isHighlightCardBadge(pill.key)}
                />
              ))}
            </View>
          ) : null}
        </Pressable>

        {/* Column 3 — favorite + price + CTA */}
        <View style={styles.rightCol}>
          <FavoriteButton saved={isSaved} onPress={() => toggleSaved.mutate(listing)} style={styles.heart}/>

          <Pressable onPress={handlePress} style={styles.priceBlock}>
            <Text style={styles.priceFrom}>From</Text>
            <Text style={styles.price}>
              {rentLabel}
              <Text style={styles.priceUnit}> / month</Text>
            </Text>
          </Pressable>
        </View>
      </View>
      <FeaturedBorderSweep active={isFeatured} borderRadius={16} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  hiddenForTransition: {
    opacity: 0,
  },
  card: {
    position: "relative",
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: Studently.color.surface,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    minHeight: NATIVE_CARD_PHOTO_MIN_HEIGHT,
  },
  cardFeatured: {
    borderWidth: 1.5,
    borderColor: FEATURED_CARD_BORDER,
    overflow: "visible",
    ...(Platform.OS === "web"
      ? ({
          boxShadow:
            "0 4px 18px -2px rgba(245, 180, 0, 0.16), 0 1px 4px rgba(180, 125, 0, 0.10)",
        } as object)
      : {
          shadowColor: FEATURED_CARD_BORDER,
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.18,
          shadowRadius: 14,
          elevation: 4,
        }),
  },
  cardInner: {
    flex: 1,
    flexDirection: "row",
    alignItems: "stretch",
    overflow: "hidden",
    borderRadius: 15,
    minHeight: NATIVE_CARD_PHOTO_MIN_HEIGHT,
  },
  cardInnerFeatured: {
    borderRadius: 14.5,
  },
  detailsContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "stretch",
  },
  pressed: { opacity: 0.94 },
  mediaShell: {
    position: "relative",
    width: NATIVE_CARD_PHOTO_WIDTH,
    alignSelf: "stretch",
    flexShrink: 0,
    overflow: "hidden",
    minHeight: NATIVE_CARD_PHOTO_MIN_HEIGHT,
    ...(Platform.OS === "web" ? ({ touchAction: "pan-x" } as any) : {}),
  },
  middle: {
    backgroundColor: "#FFFFFF",
    flex: 1,
    minWidth: 0,
    paddingVertical: 12,
    paddingHorizontal: 10,
    gap: 4,
  },
  title: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 14,
    color: Studently.color.ink,
    letterSpacing: -0.2,
  },
  meta: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    color: Studently.color.inkMuted,
  },
  proximityRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 4,
    marginTop: 2,
  },
  proximity: {
    flex: 1,
    fontFamily: Studently.type.body,
    fontSize: 11,
    color: Studently.color.inkMuted,
    lineHeight: 15,
  },
  divider: {
    marginTop: 6,
    marginBottom: 2,
    borderTopWidth: 1,
    borderStyle: "dashed",
    borderColor: CARD_BORDER,
  },
  tags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    marginTop: 2,
  },
  rightCol: {
    backgroundColor: "#FFFFFF",
    width: 112,
    flexShrink: 0,
    borderLeftWidth: 1,
    borderLeftColor: CARD_BORDER,
    paddingVertical: 10,
    paddingHorizontal: 8,
    justifyContent: "space-between",
    alignItems: "stretch",
  },
  heart: {
    alignSelf: "flex-end",
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: CARD_BORDER,
  },
  heartGlyph: {
    fontSize: 14,
    color: Studently.color.inkMuted,
  },
  heartOn: {
    color: Studently.color.primary,
  },
  priceBlock: {
    gap: 2,
  },
  priceFrom: {
    fontFamily: Studently.type.body,
    fontSize: 11,
    color: Studently.color.inkFaint,
  },
  price: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 16,
    color: Studently.color.ink,
    letterSpacing: -0.3,
  },
  priceUnit: {
    fontSize: 11,
    fontFamily: Studently.type.bodyMedium,
    color: Studently.color.inkMuted,
  },
});
