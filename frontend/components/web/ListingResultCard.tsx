import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { FavoriteButton } from '@/components/ui/FavoriteButton';
import { recordFeaturedImpression, rememberPlacement } from "@/features/promotions/activity";
import { BestMatchBadge } from "@/components/matcher/BestMatchBadge";
import { BestMatchBeam } from "@/components/matcher/BestMatchBeam";
import type { MatchPresentation } from "@/features/matcher/types";
import { Ionicons } from "@expo/vector-icons";
import { MapPin } from "lucide-react-native";
import { usePathname, useRouter } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import {
  isMobileListingTransitionViewport,
  useMobileCardTransitionAnchor,
} from "@/features/listings/mobileListingTransitionStore";
import { LinearGradient } from "expo-linear-gradient";
import { FeaturedBorderSweep } from "@/components/listings/FeaturedBorderSweep";
import { FEATURED_CARD_BORDER, FeaturedCardPill } from "@/components/listings/FeaturedCardPill";
import { ListingAmberPillView } from "@/components/listings/ListingAmberPill";
import { ListingAvailabilityBadge } from "@/components/listings/ListingAvailabilityBadge";
import { ListingCardCarousel } from "@/components/listings/ListingCardCarousel";
import { ListingMapThumbButton } from "@/components/listings/ListingMapThumbButton";
import { useCarouselListScroll } from "@/components/listings/carouselListScroll";
import {
  ListingFeatureBadge,
  ListingGridRatingBadge,
  ListingListRatingDisplay,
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
  type ListingAmberPill,
} from "@/lib/listingCardMeta";
import { GRID_TAG_LIMIT } from "@/lib/listingCardBadges";
import { labelListingType } from "@/lib/listingLabels";
import { resolveMediaUrls } from "@/lib/mediaUrl";
import { useCoarsePointer } from "@/lib/useCoarsePointer";
import type { Listing } from "@/types/listing";

type HoverPoint = { x: number; y: number };

type Props = {
  match?: MatchPresentation;
  listing: Listing;
  variant?: "grid" | "list";
  /** Featured visual variant; defaults to `Boolean(listing.isFeatured)`. */
  featured?: boolean;
  onHoverListing?: (id: string | null, point?: HoverPoint) => void;
  /** When false, card is a preview: no navigation, no save. */
  interactive?: boolean;
  /** Wizard editor replaces only the grid's badge area. */
  renderGridBadges?: (pills: ListingAmberPill[]) => ReactNode;
  /** Wizard list preview replaces the list badge rows. Explore leaves this unset. */
  renderListBadges?: (pills: ListingAmberPill[]) => ReactNode;
  /** Grid badge row. Explore wraps; the wizard grid preview scrolls sideways. */
  badgeOverflow?: "wrap" | "scroll-x";
  /**
   * Grid only. Omit to keep the browse cap. Pass null to show the full ordered set.
   */
  badgeLimit?: number | null;
  /** Wrap badges, then stop the band after this many rows. Further badges scroll inside it. */
  badgeMaxRows?: number;
  /** Grid title clamp. Homepage desktop uses 2; other surfaces stay on one line. */
  titleLines?: number;
  /** Mobile browse only: opens the map with this listing selected. */
  onOpenMap?: (listing: Listing) => void;
};

/** Matches the list and compact grid pill metrics, including the row gap. */
export function badgeBandMaxHeight(rows: number, compact = false): number {
  const row = compact ? 26 : 30;
  const gap = compact ? 5 : 6;
  return row * rows + gap * Math.max(0, rows - 1);
}

/**
 * Splits ordered badges into 2 horizontally scrolling rows so the first screen
 * fills Row 1 then Row 2 in reading order, and overflow badges stay balanced
 * across both rows as the user scrolls right.
 */
export function splitIntoTwoBadgeRows<T extends { label: string; icon?: unknown }>(
  pills: T[],
  containerWidth: number,
): [Array<{ pill: T; index: number }>, Array<{ pill: T; index: number }>] {
  const row1: Array<{ pill: T; index: number }> = [];
  const row2: Array<{ pill: T; index: number }> = [];
  const budget = Math.max(240, containerWidth > 0 ? containerWidth : 303);
  const gap = 5;
  let w1 = 0;
  let w2 = 0;
  let fillingRow1 = true;

  pills.forEach((pill, index) => {
    const est = 18 + (pill.icon ? 14 : 0) + pill.label.length * 5.2;
    if (fillingRow1) {
      if (row1.length === 0 || w1 + gap + est <= budget) {
        row1.push({ pill, index });
        w1 += (row1.length > 1 ? gap : 0) + est;
        return;
      }
      fillingRow1 = false;
    }
    if (w2 <= w1) {
      row2.push({ pill, index });
      w2 += (row2.length > 1 ? gap : 0) + est;
    } else {
      row1.push({ pill, index });
      w1 += (row1.length > 1 ? gap : 0) + est;
    }
  });

  return [row1, row2];
}

function hoverPointFromEvent(e: { nativeEvent?: { clientX?: number; clientY?: number }; clientX?: number; clientY?: number }): HoverPoint | undefined {
  const src = e.nativeEvent ?? e;
  if (typeof src.clientX !== "number" || typeof src.clientY !== "number") {
    return undefined;
  }
  return { x: src.clientX, y: src.clientY };
}

const CARD_BORDER = "#E2E8F0";
/** Minimum grid body height; badges fit in two rows. */
const GRID_BODY_HEIGHT = 143;
const GRID_HEADER_MIN_HEIGHT = 38;
const GRID_PROXIMITY_HEIGHT = 15;
const GRID_PILL_SLOT_MIN_HEIGHT = 56;
const GRID_PILL_TWO_ROW_HEIGHT = 58;

function photoUrls(listing: Listing): string[] {
  const fromPhotos = (listing.photos ?? [])
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((p) => p.url)
    .filter(Boolean);
  if (fromPhotos.length > 0) return resolveMediaUrls(fromPhotos);
  return resolveMediaUrls(listing.coverUrl ? [listing.coverUrl] : []);
}

function PillChips({
  pills,
  highlight,
  compact,
  mixedHighlight,
  nowrap,
}: {
  pills: ListingAmberPill[];
  highlight?: boolean;
  compact?: boolean;
  mixedHighlight?: boolean;
  nowrap?: boolean;
}) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  return pills.map((pill) => (
    <ListingAmberPillView
      key={pill.key}
      pill={pill}
      highlight={mixedHighlight ? isHighlightCardBadge(pill.key) : highlight}
      compact={compact}
      style={[
        compact ? styles.tagCompactOverride : styles.tagOverride,
        nowrap && styles.tagNoShrink,
      ]}
      textStyle={compact ? styles.tagTextCompact : styles.tagText}
    />
  ));
}

function ScrollBadgeRow({
  pills,
  highlight,
  compact,
  mixedHighlight,
}: {
  pills: ListingAmberPill[];
  highlight?: boolean;
  compact?: boolean;
  mixedHighlight?: boolean;
}) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const { lockListScroll, unlockListScroll } = useCarouselListScroll();
  const lockedRef = useRef(false);
  const width = useRef(0);
  const contentWidth = useRef(0);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [overflows, setOverflows] = useState(false);

  const setParentLocked = (next: boolean) => {
    if (lockedRef.current === next) return;
    lockedRef.current = next;
    if (next) lockListScroll();
    else unlockListScroll();
  };

  useEffect(
    () => () => {
      if (lockedRef.current) {
        lockedRef.current = false;
        unlockListScroll();
      }
    },
    [unlockListScroll],
  );

  function check(nextWidth = width.current, nextContent = contentWidth.current) {
    if (nextWidth > 0 && nextWidth !== width.current) {
      setViewportWidth(nextWidth);
    }
    width.current = nextWidth;
    contentWidth.current = nextContent;
    setOverflows(nextContent > nextWidth + 1);
  }

  const [row1, row2] = splitIntoTwoBadgeRows(pills, viewportWidth);

  return (
    <View style={[styles.scrollClip, Platform.OS === "web" ? ({ touchAction: "pan-x" } as object) : null]}>
      <ScrollView
        horizontal
        testID="grid-badge-scroller"
        showsHorizontalScrollIndicator={false}
        nestedScrollEnabled
        directionalLockEnabled
        keyboardShouldPersistTaps="handled"
        bounces={overflows}
        style={styles.badgeScroller}
        contentContainerStyle={[
          styles.badgeScrollerContent,
          overflows && styles.badgeScrollerOverflow,
        ]}
        onLayout={(event) => check(event.nativeEvent.layout.width, contentWidth.current)}
        onContentSizeChange={(w) => check(width.current, w)}
        onScrollBeginDrag={() => {
          if (overflows) setParentLocked(true);
        }}
        onScrollEndDrag={() => setParentLocked(false)}
        onMomentumScrollEnd={() => setParentLocked(false)}
      >
        <View style={styles.badgeTwoRows}>
          <View style={styles.badgeRowNowrap}>
            <PillChips
              pills={row1.map((entry) => entry.pill)}
              highlight={highlight}
              compact={compact}
              mixedHighlight={mixedHighlight}
              nowrap
            />
          </View>
          {row2.length > 0 ? (
            <View style={styles.badgeRowNowrap}>
              <PillChips
                pills={row2.map((entry) => entry.pill)}
                highlight={highlight}
                compact={compact}
                mixedHighlight={mixedHighlight}
                nowrap
              />
            </View>
          ) : null}
        </View>
      </ScrollView>
      {overflows ? (
        <LinearGradient
          colors={["rgba(255,255,255,0)", "#FFFFFF"]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.scrollFade}
        />
      ) : null}
    </View>
  );
}

function PillRow({
  pills,
  highlight,
  compact,
  mixedHighlight,
  overflow = "wrap",
  maxRows,
}: {
  pills: ListingAmberPill[];
  highlight?: boolean;
  compact?: boolean;
  mixedHighlight?: boolean;
  overflow?: "wrap" | "scroll-x";
  maxRows?: number;
}) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  if (pills.length === 0) return null;
  const chips = (
    <PillChips
      pills={pills}
      highlight={highlight}
      compact={compact}
      mixedHighlight={mixedHighlight}
    />
  );
  if (maxRows) {
    return (
      <ScrollView
        testID="grid-badge-scroller"
        style={{ maxHeight: designSize(badgeBandMaxHeight(maxRows, !!compact)), width: "100%" }}
        nestedScrollEnabled
      >
        <View style={[styles.tags, compact && styles.tagsCompact]}>{chips}</View>
      </ScrollView>
    );
  }
  if (overflow === "scroll-x") {
    return (
      <ScrollBadgeRow
        pills={pills}
        highlight={highlight}
        compact={compact}
        mixedHighlight={mixedHighlight}
      />
    );
  }
  return (
    <View style={[styles.tags, compact && styles.tagsCompact]}>
      {chips}
    </View>
  );
}

function ImageCornerBadge({
  listing,
  variant = "grid",
  suppressFeaturedLabel = false,
}: {
  listing: Listing;
  variant?: "grid" | "list";
  suppressFeaturedLabel?: boolean;
}) {
  const badge = listingImageCornerBadge(listing, variant);
  if (!badge) return null;
  if (badge.kind === "rating") {
    return (
      <ListingGridRatingBadge
        rating={badge.rating!}
        reviewCount={badge.reviewCount!}
      />
    );
  }
  if (suppressFeaturedLabel && badge.label === "Featured") return null;
  return <ListingFeatureBadge label={badge.label!} />;
}

function GridCardBody({ interactive, onOpen, label, footer, children }: {
  interactive: boolean;
  onOpen: () => void;
  label: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  // Preview controls must not be nested inside a clickable card body.
  if (!interactive) {
    return (
      <View style={styles.gridBody}>
        {children}
        {footer}
      </View>
    );
  }
  // Horizontal badge rails must sit outside Pressable so touch swipes scroll
  // the rail on iOS/Android instead of being captured by Pressable.
  if (footer) {
    return (
      <View style={styles.gridBody}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={label}
          onPress={onOpen}
          style={({ hovered, pressed }) => [
            styles.gridBodyLink,
            Platform.OS === "web" && (hovered || pressed) && styles.cardHover,
          ]}
        >
          {children}
        </Pressable>
        {footer}
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={onOpen}
      style={({ hovered, pressed }) => [
        styles.gridBody,
        Platform.OS === "web" && (hovered || pressed) && styles.cardHover,
      ]}>
      {children}
    </Pressable>
  );
}

export function ListingResultCard({
  listing,
  variant = "grid",
  featured,
  onHoverListing,
  interactive = true,
  renderGridBadges,
  renderListBadges,
  badgeOverflow = "wrap",
  badgeLimit,
  badgeMaxRows,
  match,
  titleLines = 1,
  onOpenMap,
}: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const router = useRouter();
  const pathname = usePathname();
  const { width: viewportWidth } = useWindowDimensions();
  const impressionRef = useRef<View>(null);
  const mediaRef = useRef<View>(null);
  const mobileTransitionEnabled =
    interactive && isMobileListingTransitionViewport(viewportWidth);
  const {
    isHidden: isHiddenForTransition,
    cardTransitionStyle,
    openWithTransition,
  } = useMobileCardTransitionAnchor({
    listing,
    enabled: mobileTransitionEnabled,
    scopeKey:
      Platform.OS === "web"
        ? pathname || "web-browse"
        : pathname?.includes("saved")
          ? "native-saved"
          : "native-search",
    cardRef: impressionRef,
    mediaRef,
  });
  const CardRoot = (
    Platform.OS === "web" ? View : Animated.View
  ) as unknown as typeof Animated.View;
  useEffect(() => {
    if (Platform.OS !== 'web' || !interactive || listing.promotion?.type !== 'featured' || typeof IntersectionObserver === 'undefined') return;
    const node = impressionRef.current as unknown as Element | null;
    if (!node) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (timer) clearTimeout(timer);
      if (entry.isIntersecting && entry.intersectionRatio >= 0.5) timer = setTimeout(() => { if (document.visibilityState === 'visible') void recordFeaturedImpression(listing, 'web_viewable'); }, 1000);
    }, { threshold: [0, 0.5] });
    observer.observe(node);
    return () => { observer.disconnect(); if (timer) clearTimeout(timer); };
  }, [listing.id, listing.promotion?.token, interactive]);
  const isList = variant === "list";
  const isFeatured = featured ?? Boolean(listing.isFeatured);
  const showFeaturedSweep = isFeatured && !match?.top;
  const coarsePointer = useCoarsePointer();
  const [listHovered, setListHovered] = useState(false);
  const [explainOpen, setExplainOpen] = useState(false);
  const [cardWidth, setCardWidth] = useState(0);
  const touchPanX =
    Platform.OS === "web" && coarsePointer
      ? ({ touchAction: "pan-x" } as object)
      : null;
  const mapHoverHandlers =
    onHoverListing && Platform.OS === "web"
      ? {
          onMouseEnter: (e: { nativeEvent?: { clientX?: number; clientY?: number }; clientX?: number; clientY?: number }) =>
            onHoverListing(listing.id, hoverPointFromEvent(e)),
          onMouseLeave: () => onHoverListing(null),
        }
      : {};
  const title = listingCardTitle(listing);
  const subtitle = listingCardSubtitle(listing);
  const rentLabel = formatFreshUsd(listing.monthlyRentUsd);
  const proximity = formatCampusWalkLine(
    listing.distanceMeters,
    listing.nearestCampusName,
  );
  const allowedPill = (pill: ListingAmberPill) => !match || !['solar','power_24','cuts','wifi','ups_wifi','water_24','tank','elevator'].includes(pill.key) || !!listing.matchFacts?.reportedUtilityKeys?.includes(pill.key);
  const badgeListing = match ? {...listing, routerUps: !!listing.matchFacts?.reportedUtilityKeys?.includes("ups_wifi")} : listing;
  const groups = listingAmberPillGroups(badgeListing);
  const highlights = groups.highlights.filter(allowedPill);
  const amenities = groups.amenities.filter(allowedPill);
  const customized = listing.cardBadges != null;
  const orderedPills = listingDisplayCardPills(badgeListing).filter(allowedPill);
  const typeBadge = labelListingType(listing.listingType);
  const { data: isSaved = false } = useIsSaved(listing.id);
  const toggleSaved = useToggleSaved();
  const urls = photoUrls(listing);
  const onOpen = () => {
    if (!interactive) return;
    rememberPlacement(listing);
    if (openWithTransition()) return;
    router.push(`/(renter)/listing/${listing.id}`);
  };
  const onToggleSave = () => {
    if (!interactive) return;
    toggleSaved.mutate(listing);
  };

  const hasRating =
    (listing.reviewCount ?? 0) > 0 &&
    listing.rating != null &&
    Number.isFinite(listing.rating);
  const canOpenMap = Boolean(
    interactive &&
      onOpenMap &&
      listing.lat != null &&
      listing.lng != null &&
      Number.isFinite(listing.lat) &&
      Number.isFinite(listing.lng),
  );

  const onCardLayout = match?.top
    ? (event: { nativeEvent: { layout: { width: number } } }) => {
        const next = Math.round(event.nativeEvent.layout.width);
        setCardWidth((prev) => (prev === next ? prev : next));
      }
    : undefined;

  const frameMatch = (card: ReactNode) =>
    match?.top ? (
      <BestMatchBeam active raised={explainOpen}>
        {card}
        <BestMatchBadge
          match={match}
          room={cardWidth}
          onOpenChange={setExplainOpen}
        />
      </BestMatchBeam>
    ) : (
      card
    );

  if (isList) {
    const listHoverProps =
      Platform.OS === "web"
        ? ({
            onMouseEnter: (
              e: Parameters<typeof hoverPointFromEvent>[0],
            ) => {
              setListHovered(true);
              onHoverListing?.(listing.id, hoverPointFromEvent(e));
            },
            onMouseLeave: () => {
              setListHovered(false);
              onHoverListing?.(null);
            },
          } as object)
        : mapHoverHandlers;
    const listDetails = (
      <>
        <View style={[styles.middle, styles.middleList]}>
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
          <ListingAvailabilityBadge availability={listing.availability} />
          <Text style={styles.meta} numberOfLines={1}>
            {[subtitle, typeBadge, ...highlights.map((pill) => pill.label)]
              .filter(Boolean)
              .join(" · ")}
          </Text>

          {proximity ? (
            <View style={styles.proximityRow}>
              <MapPin size={designSize(12)} color={Studently.color.inkMuted} strokeWidth={2} />
              <Text style={styles.proximityText} numberOfLines={2}>
                {proximity}
              </Text>
            </View>
          ) : null}

          <View style={styles.divider} />

          {renderListBadges ? (
            renderListBadges(customized ? orderedPills : amenities)
          ) : (
            <PillRow pills={customized ? orderedPills : amenities} highlight={false} mixedHighlight />
          )}
        </View>

        <View style={[styles.rightCol, styles.rightColList]}>
          <View style={styles.listHeaderRow}>
            {hasRating ? (
              <ListingListRatingDisplay
                rating={listing.rating!}
                reviewCount={listing.reviewCount!}
              />
            ) : (
              <View />
            )}
            <FavoriteButton
              saved={interactive && isSaved}
              onPress={onToggleSave}
              style={styles.heart}
              disabled={!interactive}
            />
          </View>
          <View style={styles.priceBlock}>
            <Text style={styles.priceFrom}>From</Text>
            <Text style={styles.price}>
              {rentLabel}
              <Text style={styles.priceUnit}> / month</Text>
            </Text>
          </View>
        </View>
      </>
    );
    return frameMatch(
      <CardRoot
        ref={impressionRef}
        collapsable={false}
        onLayout={onCardLayout}
        style={[
          styles.card,
          styles.cardList,
          isFeatured && styles.cardFeatured,
          isFeatured && Platform.OS === "web" && styles.cardFeaturedWebGlow,
          isFeatured && Platform.OS !== "web" && styles.cardFeaturedNativeGlow,
          Platform.OS !== "web" ? cardTransitionStyle : null,
          isHiddenForTransition && styles.hiddenForTransition,
          Platform.OS === "web" && styles.listHoverShell,
          Platform.OS === "web" && listHovered && styles.listHoverShellActive,
          Platform.OS === "web" && isFeatured && listHovered && styles.cardFeaturedWebGlowHover,
        ]}
        {...listHoverProps}
      >
        {Platform.OS === "web" ? (
          <View
            style={[
              styles.listBottomShadowWindow,
              listHovered && styles.listBottomGlowOn,
              { pointerEvents: "none" },
            ]}
          >
            <View style={styles.listBottomShadowShape} />
          </View>
        ) : null}
        <View style={[styles.listClip, isFeatured && styles.featuredInnerClip]}>
          <View ref={mediaRef} collapsable={false} style={[touchPanX, styles.mediaShell, styles.mediaList]}>
            <ListingCardCarousel
              urls={urls}
              onPressCard={onOpen}
              minHeight={220}
              fill
            />
            {isFeatured ? <FeaturedCardPill /> : null}
            <ImageCornerBadge listing={listing} variant="list" suppressFeaturedLabel={isFeatured} />
            {canOpenMap ? (
              <ListingMapThumbButton
                accessibilityLabel={`Show ${title} on map`}
                onPress={() => onOpenMap?.(listing)}
                style={styles.gridMapThumb}
              />
            ) : null}
          </View>

          {renderListBadges ? (
            <View style={styles.listBodyContent}>{listDetails}</View>
          ) : (
            <Pressable
              accessibilityRole={interactive ? "link" : undefined}
              accessibilityLabel={`${title}, ${rentLabel} per month`}
              disabled={!interactive}
              onPress={onOpen}
              style={styles.listBodyContent}
            >
              {listDetails}
            </Pressable>
          )}
        </View>
        <FeaturedBorderSweep active={showFeaturedSweep} borderRadius={designSize(16)} />
      </CardRoot>
    );
  }

  // ── Grid (vertical Amber card) ───────────────────────────────────
  const gridSource = customized ? orderedPills : amenities;
  const gridPills = badgeLimit === null
    ? gridSource
    : gridSource.slice(0, badgeLimit ?? GRID_TAG_LIMIT);
  const metaLine = [
    subtitle,
    typeBadge,
    ...highlights.map((pill) => pill.label),
  ]
    .filter(Boolean)
    .join(" · ");

  const gridBadgeSlot = (
    <View style={[
      styles.gridPillSlot,
      badgeOverflow === "scroll-x" && !badgeMaxRows && styles.gridPillSlotFixed,
      badgeMaxRows ? { maxHeight: designSize(badgeBandMaxHeight(badgeMaxRows, true)), overflow: "hidden" } : null,
    ]}>
      {renderGridBadges ? renderGridBadges(gridPills) : (
        <PillRow
          pills={gridPills}
          compact
          overflow={badgeOverflow}
          maxRows={badgeMaxRows}
        />
      )}
    </View>
  );

  return frameMatch(
    <CardRoot
      ref={impressionRef}
      collapsable={false}
      onLayout={onCardLayout}
      style={[
        styles.card,
        styles.cardGrid,
        isFeatured && styles.cardFeatured,
        isFeatured && styles.cardFeaturedOverflow,
        isFeatured && Platform.OS === "web" && styles.cardFeaturedWebGlow,
        isFeatured && Platform.OS !== "web" && styles.cardFeaturedNativeGlow,
        Platform.OS !== "web" ? cardTransitionStyle : null,
        isHiddenForTransition && styles.hiddenForTransition,
      ]}
      {...mapHoverHandlers}
    >
      <View style={[styles.gridClip, isFeatured && styles.featuredInnerClip]}>
        <View
          ref={mediaRef}
          collapsable={false}
          testID="listing-grid-media"
          style={[touchPanX, styles.gridMedia]}
        >
          <ListingCardCarousel urls={urls} onPressCard={onOpen} />

          {isFeatured ? <FeaturedCardPill /> : null}

          <FavoriteButton
            saved={interactive && isSaved}
            onPress={onToggleSave}
            style={styles.gridHeart}
            disabled={!interactive}
          />

          <ImageCornerBadge listing={listing} variant="grid" suppressFeaturedLabel={isFeatured} />

          {canOpenMap ? (
            <ListingMapThumbButton
              accessibilityLabel={`Show ${title} on map`}
              onPress={() => onOpenMap?.(listing)}
              style={styles.gridMapThumb}
            />
          ) : null}
        </View>

        <GridCardBody
          interactive={interactive}
          onOpen={onOpen}
          label={`${title}, ${rentLabel} per month`}
          footer={badgeOverflow === "scroll-x" ? gridBadgeSlot : undefined}
        >
          <View style={styles.gridHeader}>
            <View style={styles.gridHeaderLeft}>
              <Text style={styles.gridTitle} numberOfLines={titleLines}>
                {title}
              </Text>
              <ListingAvailabilityBadge availability={listing.availability} />
              <Text style={styles.gridMeta} numberOfLines={1}>
                {metaLine}
              </Text>
            </View>
            <View style={styles.gridPriceCol}>
              <Text style={styles.gridFrom}>From</Text>
              <Text style={styles.gridPrice}>
                {rentLabel}
                <Text style={styles.gridPriceUnit}>/month</Text>
              </Text>
            </View>
          </View>

          <View style={styles.gridProximitySlot}>
            <View
              style={[
                styles.gridProximityRow,
                !proximity && styles.gridProximityHidden,
              ]}
              aria-hidden={!proximity}
              importantForAccessibility={proximity ? "yes" : "no-hide-descendants"}
            >
              {proximity ? (
                <MapPin size={designSize(11)} color={Studently.color.inkMuted} strokeWidth={2} />
              ) : null}
              <Text style={styles.gridProximity} numberOfLines={1}>
                {proximity ?? "\u00A0"}
              </Text>
            </View>
          </View>

          <View style={styles.gridDivider} />

          {badgeOverflow !== "scroll-x" ? gridBadgeSlot : null}
        </GridCardBody>
      </View>
      <FeaturedBorderSweep active={showFeaturedSweep} borderRadius={designSize(16)} />
    </CardRoot>
    );
}

const baseStyles = StyleSheet.create({
  hiddenForTransition: {
    opacity: 0,
  },
  card: {
    backgroundColor: Studently.color.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    overflow: "hidden",
  },
  cardFeatured: {
    position: "relative",
    borderWidth: 1.5,
    borderColor: FEATURED_CARD_BORDER,
  },
  cardFeaturedOverflow: {
    overflow: "visible",
  },
  cardFeaturedWebGlow: {
    boxShadow: "0 4px 18px -2px rgba(245, 180, 0, 0.16), 0 1px 4px rgba(180, 125, 0, 0.10)",
  },
  cardFeaturedWebGlowHover: {
    boxShadow: "0 8px 24px -2px rgba(245, 180, 0, 0.22), 0 2px 6px rgba(180, 125, 0, 0.14)",
  },
  cardFeaturedNativeGlow: {
    shadowColor: FEATURED_CARD_BORDER,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 4,
  },
  gridClip: {
    flexDirection: "column",
    alignSelf: "stretch",
    overflow: "hidden",
    borderRadius: 15,
  },
  featuredInnerClip: {
    borderRadius: 14.5,
  },
  listBodyContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "stretch",
  },
  cardList: {
    alignSelf: "stretch",
    minHeight: 220,
    overflow: "visible",
  },
  listClip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "stretch",
    minHeight: 220,
    overflow: "hidden",
    borderRadius: 15,
  },
  listHoverShell: {
    position: "relative",
  },
  listHoverShellActive: {
    zIndex: 1,
  },
  listBottomShadowWindow: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: -8,
    height: 24,
    overflow: "hidden",
    opacity: 0,
    transitionProperty: "opacity",
    transitionDuration: "220ms",
    transitionTimingFunction: "ease-in",
  },
  listBottomShadowShape: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 8,
    height: 48,
    borderRadius: 16,
    backgroundColor: Studently.color.surface,
    boxShadow: "0 3px 8px rgba(18, 24, 38, 0.28)",
  },
  listBottomGlowOn: {
    opacity: 1,
  },
  cardGrid: {
    flexDirection: "column",
    alignSelf: "stretch",
  },
  cardHover: {
    boxShadow: "0 6px 12px rgba(18, 24, 38, 0.1)",
  },
  mediaShell: {
    position: "relative",
    flexShrink: 0,
    alignSelf: "stretch",
    alignItems: "stretch",
    overflow: "hidden",
  },
  mediaList: {
    width: 280,
    minHeight: 220,
    alignSelf: "stretch",
  },
  middle: {
    backgroundColor: "#FFFFFF",
    flex: 1,
    minWidth: 0,
    paddingVertical: 16,
    paddingHorizontal: 16,
    gap: 6,
    justifyContent: "flex-start",
  },
  middleList: {
    paddingVertical: 18,
    paddingHorizontal: 18,
  },
  title: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 17,
    color: Studently.color.ink,
    letterSpacing: -0.25,
  },
  meta: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    color: Studently.color.inkMuted,
  },
  proximityRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 4,
    marginTop: 2,
  },
  proximityText: {
    flex: 1,
    fontFamily: Studently.type.body,
    fontSize: 12,
    color: Studently.color.inkMuted,
    lineHeight: 17,
  },
  divider: {
    marginTop: 8,
    marginBottom: 2,
    borderTopWidth: 1,
    borderStyle: "dashed",
    borderColor: CARD_BORDER,
  },
  tags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 4,
  },
  tagsCompact: {
    gap: 5,
    marginTop: 0,
  },
  tagOverride: {
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  tagCompactOverride: {
    paddingVertical: 3,
    paddingHorizontal: 7,
  },
  tagText: {
    fontSize: 12,
  },
  tagTextCompact: {
    fontSize: 11,
  },
  rightCol: {
    backgroundColor: "#FFFFFF",
    width: 148,
    flexShrink: 0,
    borderLeftWidth: 1,
    borderLeftColor: CARD_BORDER,
    paddingVertical: 12,
    paddingHorizontal: 12,
    justifyContent: "space-between",
    alignItems: "stretch",
  },
  rightColList: {
    width: 185,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  listHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    width: "100%",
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
    fontSize: 18,
    color: Studently.color.inkMuted,
  },
  heartOn: {
    color: Studently.color.primary,
  },
  priceBlock: {
    gap: 4,
    alignItems: "stretch",
  },
  priceFrom: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    color: Studently.color.inkFaint,
  },
  price: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 22,
    color: Studently.color.ink,
    letterSpacing: -0.3,
  },
  priceUnit: {
    fontSize: 13,
    fontFamily: Studently.type.bodyMedium,
    color: Studently.color.inkMuted,
  },

  // Grid — Amber density (~40% image, tight body, compact pills)
  gridMedia: {
    position: "relative",
    width: "100%",
    overflow: "hidden",
    backgroundColor: Studently.color.primaryMist,
  },
  gridHeart: {
    position: "absolute",
    top: 12,
    right: 12,
    zIndex: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: CARD_BORDER,
    boxShadow: "0 2px 6px rgba(18, 24, 38, 0.12)",
  },
  gridMapThumb: {
    position: "absolute",
    right: 12,
    bottom: 12,
    zIndex: 10,
  },
  gridBody: {
    backgroundColor: "#FFFFFF",
    minHeight: GRID_BODY_HEIGHT,
    flexShrink: 0,
    paddingTop: 10,
    paddingBottom: 12,
    paddingHorizontal: 12,
    gap: 6,
  },
  gridBodyLink: {
    gap: 6,
  },
  gridHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
    minHeight: GRID_HEADER_MIN_HEIGHT,
  },
  gridHeaderLeft: {
    flex: 1,
    minWidth: 0,
    gap: 1,
    paddingRight: 4,
  },
  gridTitle: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 16,
    lineHeight: 21,
    color: Studently.color.ink,
    letterSpacing: -0.15,
  },
  gridMeta: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    lineHeight: 16,
    color: Studently.color.inkMuted,
  },
  gridPriceCol: {
    alignItems: "flex-end",
    flexShrink: 0,
    paddingTop: 1,
  },
  gridFrom: {
    fontFamily: Studently.type.body,
    fontSize: 11,
    lineHeight: 14,
    color: Studently.color.inkFaint,
  },
  gridPrice: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 17,
    lineHeight: 21,
    color: Studently.color.ink,
    letterSpacing: -0.2,
  },
  gridPriceUnit: {
    fontSize: 11,
    fontFamily: Studently.type.body,
    color: Studently.color.inkMuted,
  },
  gridProximity: {
    flex: 1,
    fontFamily: Studently.type.body,
    fontSize: 11,
    lineHeight: 15,
    color: Studently.color.inkMuted,
  },
  gridProximityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  gridProximitySlot: {
    height: GRID_PROXIMITY_HEIGHT,
    justifyContent: "center",
  },
  gridProximityHidden: {
    opacity: 0,
  },
  gridDivider: {
    borderTopWidth: 1,
    borderStyle: "dashed",
    borderColor: CARD_BORDER,
    alignSelf: "stretch",
  },
  gridPillSlot: {
    minHeight: GRID_PILL_SLOT_MIN_HEIGHT,
    justifyContent: "flex-start",
  },
  gridPillSlotFixed: {
    height: GRID_PILL_TWO_ROW_HEIGHT,
    minHeight: GRID_PILL_TWO_ROW_HEIGHT,
    maxHeight: GRID_PILL_TWO_ROW_HEIGHT,
    overflow: "hidden",
    justifyContent: "center",
  },
  scrollClip: {
    height: GRID_PILL_TWO_ROW_HEIGHT,
    justifyContent: "center",
    position: "relative",
  },
  badgeScroller: {
    flexGrow: 0,
  },
  badgeScrollerContent: {
    alignItems: "flex-start",
    justifyContent: "center",
  },
  badgeScrollerOverflow: {
    paddingRight: 20,
  },
  badgeTwoRows: {
    flexDirection: "column",
    alignItems: "flex-start",
    justifyContent: "center",
    gap: 5,
  },
  badgeRowNowrap: {
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    gap: 5,
  },
  scrollFade: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    width: 28,
    pointerEvents: "none",
  },
  tagNoShrink: {
    flexShrink: 0,
  },
});
