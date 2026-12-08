import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { router, usePathname } from "expo-router";
import { MapPin } from "lucide-react-native";
import React, {
  startTransition,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  BackHandler,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  runOnUI,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaFrame, useSafeAreaInsets } from "react-native-safe-area-context";
import { ListingAmberPillView } from "@/components/listings/ListingAmberPill";
import { ListingAvailabilityBadge } from "@/components/listings/ListingAvailabilityBadge";
import { ListingMapThumbButton } from "@/components/listings/ListingMapThumbButton";
import {
  ListingFeatureBadge,
  ListingGridRatingBadge,
  listingImageCornerBadge,
} from "@/components/listings/ListingRatingBadge";
import { ListingDetailMobile } from "@/components/listings/detail/ListingDetailMobile";
import { splitIntoTwoBadgeRows } from "@/components/web/ListingResultCard";
import { FavoriteButton } from "@/components/ui/FavoriteButton";
import { Studently } from "@/constants/theme";
import { studentlyShadow } from "@/lib/studentlyShadow";
import { useIsSaved } from "@/features/saved/useSavedListings";
import { listingKeys } from "@/features/listings/keys";
import {
  popListingHistory,
  pushListingHistory,
} from "@/features/listings/mobileListingTransitionQueue";
import {
  clearPendingMobileListingRequests,
  consumeMobileListingCloseRequest,
  consumeMobileListingOpenRequest,
  findCardAnchor,
  getHiddenTransitionCardOpacitySV,
  getHiddenTransitionCardSV,
  isMobileListingTransitionViewport,
  registerMobileTransitionHost,
  setHiddenTransitionCard,
  setMobileTransitionOverlayOpen,
  useMobileTransitionHostRequests,
  type CardAnchor,
  type CardRect,
  type HiddenCardTarget,
  type RegisteredCardAnchor,
} from "@/features/listings/mobileListingTransitionStore";
import { formatFreshUsd } from "@/lib/format";
import {
  formatCampusWalkLine,
  isHighlightCardBadge,
  listingAmberPillGroups,
  listingCardSubtitle,
  listingCardTitle,
  listingDisplayCardPills,
} from "@/lib/listingCardMeta";
import { labelListingType } from "@/lib/listingLabels";
import { SEARCH_PHOTO_ASPECT } from "@/lib/listingPhotoFrames";
import { queryClient } from "@/lib/queryClient";
import { useReducedMotion } from "@/lib/useReducedMotion";
import type { Listing } from "@/types/listing";

/**
 * Critically damped UI-thread springs matched directly to same-speed side-by-side
 * Airbnb iOS recordings (~23 slow-mo frames, 0.765 per-frame decay ratio):
 * - Open & Close share the same velvety zeta = 1.0 curve (stiffness 220, damping 29.66)
 * - energyThreshold 2e-5 settles to < 0.6px remaining (zero final jump)
 */
const OPEN_SPRING = {
  mass: 1,
  stiffness: 220,
  damping: 29.66,
  overshootClamping: true,
  energyThreshold: 1e-5,
};

const CLOSE_SPRING = {
  mass: 1,
  stiffness: 220,
  damping: 29.66,
  overshootClamping: true,
  energyThreshold: 1e-6,
};

const SNAP_BACK_SPRING = {
  mass: 1,
  stiffness: 240,
  damping: 30.98,
  overshootClamping: true,
  energyThreshold: 4e-5,
};

const REDUCED_OPEN_MS = 185;
const REDUCED_CLOSE_MS = 160;
const FALLBACK_CLOSE_MS = 210;
const BELOW_FOLD_QUIET_MS = 350;
const SCREEN_FLIGHT_RADIUS = 38;
const CARD_CORNER_RADIUS = 16;

// Phase enum stored in SharedValue
const PHASE_IDLE = -1;
const PHASE_OPENING = 0;
const PHASE_OPEN = 1;
const PHASE_CLOSING_CARD = 2;
const PHASE_CLOSING_FALLBACK = 3;

type ActiveSession = {
  openNonce: number;
  listing: Listing;
  history: Listing[];
  instanceId?: string;
  scopeKey: string;
  cardPhotoAspectHeight?: number;
  cardWidthPx?: number;
  cardHeightPx?: number;
  cardBodyHeightPx?: number;
  cardPhotoInsetX?: number;
  cardPhotoInsetTop?: number;
  cardPhotoWidthPx?: number;
};

type PendingOpenPayload = {
  nonce: number;
  listing: Listing;
  instanceId?: string;
  scopeKey: string;
  measured: CardAnchor | null;
  anchorEntry: RegisteredCardAnchor | null;
  launchCard: CardRect;
  launchPhoto: CardRect;
};

function lightHaptic(reduced: boolean) {
  if (reduced || Platform.OS === "web") return;
  try {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  } catch {
    // Ignore unsupported devices.
  }
}

function CardPhotoTopChromeGhost({
  listing,
  cardWidth,
  photoWidth,
  insetTop,
  winWidth,
}: {
  listing: Listing;
  cardWidth: number;
  photoWidth: number;
  insetTop: number;
  winWidth: number;
}) {
  const { data: isSaved = false } = useIsSaved(listing.id);
  const invS = cardWidth > 40 ? winWidth / cardWidth : 1;
  return (
    <View
      pointerEvents="none"
      style={[
        styles.ghostHeartBar,
        {
          width: photoWidth,
          transform: [
            { translateY: insetTop * invS + 32 * (invS - 1) },
            { scale: invS },
          ],
        },
      ]}
    >
      <View style={styles.ghostHeartWrap}>
        <FavoriteButton
          saved={isSaved}
          onPress={() => {}}
          style={styles.ghostHeartBtn}
        />
      </View>
    </View>
  );
}

function CardPhotoBottomChromeGhost({
  listing,
  scopeKey,
  cardWidth,
  photoWidth,
  winWidth,
}: {
  listing: Listing;
  scopeKey: string;
  cardWidth: number;
  photoWidth: number;
  winWidth: number;
}) {
  const badge = listingImageCornerBadge(listing, "grid");
  const photoCount = Math.min(
    5,
    listing.photos?.length || (listing.coverUrl ? 1 : 0),
  );
  const showMapThumb =
    scopeKey !== "native-home" &&
    listing.lat != null &&
    listing.lng != null &&
    Number.isFinite(listing.lat) &&
    Number.isFinite(listing.lng);
  const invS = cardWidth > 40 ? winWidth / cardWidth : 1;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.ghostPhotoBottomFill,
        {
          width: photoWidth,
          transform: [{ translateY: -32 * (invS - 1) }, { scale: invS }],
        },
      ]}
    >
      {badge ? (
        badge.kind === "rating" ? (
          <ListingGridRatingBadge
            rating={badge.rating!}
            reviewCount={badge.reviewCount!}
          />
        ) : (
          <ListingFeatureBadge label={badge.label!} />
        )
      ) : null}

      {photoCount > 1 ? (
        <View style={styles.ghostDotsRow}>
          {Array.from({ length: photoCount }).map((_, i) => (
            <View
              key={i}
              style={[styles.ghostDot, i === 0 && styles.ghostDotActive]}
            />
          ))}
        </View>
      ) : null}

      {showMapThumb ? (
        <ListingMapThumbButton
          onPress={() => {}}
          style={styles.ghostMapThumb}
        />
      ) : null}
    </View>
  );
}

function estimateBadgeRowWidth(
  row: Array<{ pill: { label: string; icon?: unknown } }>,
): number {
  let w = 0;
  for (let i = 0; i < row.length; i += 1) {
    const pill = row[i]!.pill;
    w += (i > 0 ? 5 : 0) + 18 + (pill.icon ? 14 : 0) + pill.label.length * 5.2;
  }
  return w;
}

function CardMetadataGhost({
  listing,
  cardWidth,
  cardBodyHeight,
  winWidth,
}: {
  listing: Listing;
  cardWidth: number;
  cardBodyHeight: number;
  winWidth: number;
}) {
  const title = listingCardTitle(listing);
  const subtitle = listingCardSubtitle(listing);
  const rentLabel = formatFreshUsd(listing.monthlyRentUsd);
  const typeBadge = labelListingType(listing.listingType);
  const proximity = formatCampusWalkLine(
    listing.distanceMeters,
    listing.nearestCampusName,
  );
  const groups = listingAmberPillGroups(listing);
  const customized = listing.cardBadges != null;
  const allPills = customized ? listingDisplayCardPills(listing) : groups.amenities;
  const innerBadgeWidth = Math.max(160, cardWidth - 26);
  const [row1, row2] = splitIntoTwoBadgeRows(allPills, innerBadgeWidth);
  const badgesOverflow =
    Math.max(estimateBadgeRowWidth(row1), estimateBadgeRowWidth(row2)) >
    innerBadgeWidth + 1;
  const metaLine = [
    subtitle,
    typeBadge,
    ...groups.highlights.map((p) => p.label),
  ]
    .filter(Boolean)
    .join(" · ");
  const invS = cardWidth > 40 ? winWidth / cardWidth : 1;
  const bodyH = Math.max(143, cardBodyHeight);

  return (
    <View style={[styles.ghostBodyBackdrop, { minHeight: Math.ceil(bodyH * invS) + 24 }]}>
      <View
        style={[
          styles.ghostBody,
          {
            width: cardWidth,
            height: bodyH,
            transform: [{ translateY: (bodyH * (invS - 1)) / 2 }, { scale: invS }],
          },
        ]}
      >
        <View style={styles.ghostHeader}>
          <View style={styles.ghostHeaderLeft}>
            <Text style={styles.ghostTitle} numberOfLines={1}>
              {title}
            </Text>
            <ListingAvailabilityBadge availability={listing.availability} />
            <Text style={styles.ghostMeta} numberOfLines={1}>
              {metaLine}
            </Text>
          </View>
          <View style={styles.ghostPriceCol}>
            <Text style={styles.ghostFrom}>From</Text>
            <Text style={styles.ghostPrice}>
              {rentLabel}
              <Text style={styles.ghostPriceUnit}>/month</Text>
            </Text>
          </View>
        </View>

        <View style={styles.ghostProximitySlot}>
          {proximity ? (
            <View style={styles.ghostProximityRow}>
              <MapPin size={11} color={Studently.color.inkMuted} strokeWidth={2} />
              <Text style={styles.ghostProximityText} numberOfLines={1}>
                {proximity}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.ghostDivider} />

        <View style={styles.ghostPillSlotFixed}>
          {row1.length > 0 ? (
            <View style={styles.ghostBadgeTwoRows}>
              <View style={styles.ghostPillsRow}>
                {row1.map(({ pill }) => (
                  <ListingAmberPillView
                    key={pill.key}
                    pill={pill}
                    compact
                    highlight={isHighlightCardBadge(pill.key)}
                    style={[styles.ghostPillOverride, styles.ghostPillNoShrink]}
                    textStyle={styles.ghostPillText}
                  />
                ))}
              </View>
              {row2.length > 0 ? (
                <View style={styles.ghostPillsRow}>
                  {row2.map(({ pill }) => (
                    <ListingAmberPillView
                      key={pill.key}
                      pill={pill}
                      compact
                      highlight={isHighlightCardBadge(pill.key)}
                      style={[styles.ghostPillOverride, styles.ghostPillNoShrink]}
                      textStyle={styles.ghostPillText}
                    />
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}
          {badgesOverflow ? (
            <LinearGradient
              colors={["rgba(255,255,255,0)", "#FFFFFF"]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.ghostScrollFade}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}

export function MobileListingTransitionHost({
  children,
}: {
  children: React.ReactNode;
}) {
  const { width: rawWidth, height: rawHeight } = useWindowDimensions();
  const safeFrame = useSafeAreaFrame();
  const [stageSize, setStageSize] = useState<{ width: number; height: number } | null>(null);
  const handleStageLayout = useCallback((event: LayoutChangeEvent) => {
    if (Platform.OS === "web") return;
    const { width: nextW, height: nextH } = event.nativeEvent.layout;
    if (nextW <= 0 || nextH <= 0) return;
    setStageSize((prev) =>
      prev && Math.abs(prev.width - nextW) < 0.5 && Math.abs(prev.height - nextH) < 0.5
        ? prev
        : { width: nextW, height: nextH },
    );
  }, []);
  const fallbackWidth =
    Platform.OS !== "web" && safeFrame.width > 0
      ? safeFrame.width
      : rawWidth > 0
        ? rawWidth
        : Platform.OS === "web" && typeof window !== "undefined"
          ? window.innerWidth || 390
          : 390;
  const fallbackHeight =
    Platform.OS !== "web" && safeFrame.height > 0
      ? safeFrame.height
      : rawHeight > 0
        ? rawHeight
        : Platform.OS === "web" && typeof window !== "undefined"
          ? window.innerHeight || 844
          : 844;
  const width =
    Platform.OS !== "web" && stageSize && stageSize.width > 0
      ? stageSize.width
      : fallbackWidth;
  const height =
    Platform.OS !== "web" && stageSize && stageSize.height > 0
      ? stageSize.height
      : fallbackHeight;

  const hostId = useId();
  const pathname = usePathname();
  const prevPathnameRef = useRef(pathname);
  const isMobile = isMobileListingTransitionViewport(width);
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const requests = useMobileTransitionHostRequests();
  const hiddenCardSV = getHiddenTransitionCardSV();
  const hiddenCardOpacitySV = getHiddenTransitionCardOpacitySV();

  const [session, setSession] = useState<ActiveSession | null>(null);
  const [deferBelowFold, setDeferBelowFold] = useState(false);
  const nativeStatusBarRef = useRef<{
    entry: ReturnType<typeof StatusBar.pushStackEntry>;
    light: boolean;
  } | null>(null);
  const setStatusBarLight = useCallback((light: boolean) => {
    const current = nativeStatusBarRef.current;
    if (!current || current.light === light) return;
    nativeStatusBarRef.current = {
      entry: StatusBar.replaceStackEntry(current.entry, {
        barStyle: light ? "light-content" : "dark-content",
        animated: true,
      }),
      light,
    };
  }, []);
  const ownsNativeStatusBar = Boolean(session) && Platform.OS !== "web" && !reducedMotion;
  useEffect(() => {
    if (!ownsNativeStatusBar) return;
    nativeStatusBarRef.current = {
      entry: StatusBar.pushStackEntry({ barStyle: "dark-content", animated: true }),
      light: false,
    };
    return () => {
      if (nativeStatusBarRef.current) StatusBar.popStackEntry(nativeStatusBarRef.current.entry);
      nativeStatusBarRef.current = null;
    };
  }, [ownsNativeStatusBar]);
  const sessionRef = useRef<ActiveSession | null>(null);
  sessionRef.current = session;

  const closingRef = useRef(false);
  const closeSafetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const earlyMeasureTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const postSettleMeasureTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const belowFoldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openReadyFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusBarTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingOpenRef = useRef<PendingOpenPayload | null>(null);
  const openReadyFlagsRef = useRef<{
    nonce: number;
    layout: boolean;
    hero: boolean;
  }>({ nonce: 0, layout: false, hero: false });
  const startedOpenNonceRef = useRef(0);
  const targetFreshRef = useRef(false);
  const lastHandledOpenNonceRef = useRef(0);
  const lastHandledCloseNonceRef = useRef(0);
  const scrollNodeRef = useRef<ScrollView | null>(null);
  const overlaySheetDomRef = useRef<View | null>(null);

  // Mobile web history synchronization refs
  const pushedHistoryRef = useRef(false);
  const poppedByBrowserRef = useRef(false);
  const ignoringOwnPopRef = useRef(false);

  // ── UI-thread SharedValues ───────────────────────────────────────
  const winW = useSharedValue(width);
  const winH = useSharedValue(height);
  const topInsetSV = useSharedValue(insets.top);
  const reducedSV = useSharedValue(reducedMotion ? 1 : 0);

  const phaseSV = useSharedValue<number>(PHASE_IDLE);
  const flightSV = useSharedValue(0);
  const closeStartOpennessSV = useSharedValue(1);
  const backdropSV = useSharedValue(0);
  const overlayVisibleSV = useSharedValue(0);
  const closingSV = useSharedValue(0);

  const fromX = useSharedValue(16);
  const fromY = useSharedValue(180);
  const fromW = useSharedValue(Math.max(200, width - 32));
  const fromH = useSharedValue(360);
  const toX = useSharedValue(0);
  const toY = useSharedValue(0);
  const toW = useSharedValue(width);
  const toH = useSharedValue(height);
  const cardPhotoInnerHeightSV = useSharedValue(width / SEARCH_PHOTO_ASPECT);

  // Pre-cached resting close destination on UI thread so swipe release & back close
  // start on the very next 16ms VSync frame with zero async measure() stall.
  const targetCardX = useSharedValue(16);
  const targetCardY = useSharedValue(180);
  const targetCardW = useSharedValue(Math.max(200, width - 32));
  const targetCardH = useSharedValue(360);
  const targetPhotoInnerH = useSharedValue(width / SEARCH_PHOTO_ASPECT);
  const hasTargetCardSV = useSharedValue(0);
  const targetCardKeySV = useSharedValue<HiddenCardTarget>(null);

  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const isDraggingSV = useSharedValue(0);
  const panOriginX = useSharedValue(0);
  const panOriginY = useSharedValue(0);
  const panEngagedSV = useSharedValue(0);
  const panIgnoreHeaderSV = useSharedValue(0);
  const detailScrollYSV = useSharedValue(0);

  const cancelBelowFoldLoad = useCallback(() => {
    if (!belowFoldTimerRef.current) return;
    clearTimeout(belowFoldTimerRef.current);
    belowFoldTimerRef.current = null;
  }, []);

  const revealBelowFold = useCallback(() => {
    if (closingRef.current || closingSV.value > 0.5) return;
    cancelBelowFoldLoad();
    startTransition(() => setDeferBelowFold(false));
  }, [cancelBelowFoldLoad, closingSV]);

  useEffect(() => {
    winW.value = width;
    winH.value = height;
    if (phaseSV.value === PHASE_OPENING || phaseSV.value === PHASE_OPEN) {
      toW.value = width;
      toH.value = height;
    }
    topInsetSV.value = insets.top;
    reducedSV.value = reducedMotion ? 1 : 0;
  }, [width, height, insets.top, reducedMotion, winW, winH, toW, toH, phaseSV, topInsetSV, reducedSV]);

  useEffect(() => {
    if (!isMobile) return;
    return registerMobileTransitionHost(hostId);
  }, [isMobile, hostId]);

  useEffect(() => {
    setMobileTransitionOverlayOpen(Boolean(session));
    if (!session) {
      // Reset phase ONLY AFTER React has completely unmounted ListingDetailMobile
      // so transitionOpenness can never flip back to 1 while the card-sized sheet is mounted.
      phaseSV.value = PHASE_IDLE;
      backdropSV.value = 0;
      overlayVisibleSV.value = 0;
      closingSV.value = 0;
      dragX.value = 0;
      dragY.value = 0;
      isDraggingSV.value = 0;
    }
    return () => {
      if (!sessionRef.current) {
        setMobileTransitionOverlayOpen(false);
      }
    };
  }, [
    session,
    backdropSV,
    closingSV,
    dragX,
    dragY,
    isDraggingSV,
    overlayVisibleSV,
    phaseSV,
  ]);

  useEffect(() => {
    return () => {
      if (closeSafetyTimerRef.current) {
        clearTimeout(closeSafetyTimerRef.current);
      }
      if (earlyMeasureTimerRef.current) {
        clearTimeout(earlyMeasureTimerRef.current);
      }
      if (postSettleMeasureTimerRef.current) {
        clearTimeout(postSettleMeasureTimerRef.current);
      }
      cancelBelowFoldLoad();
      if (openReadyFallbackTimerRef.current) {
        clearTimeout(openReadyFallbackTimerRef.current);
      }
      if (statusBarTimerRef.current) {
        clearTimeout(statusBarTimerRef.current);
      }
      setHiddenTransitionCard(null);
      setMobileTransitionOverlayOpen(false);
      clearPendingMobileListingRequests();
    };
  }, [cancelBelowFoldLoad]);

  // Desktop resize handoff: if mobile web resizes >= 900px while a listing is open,
  // hand cleanly over to the desktop listing route.
  useEffect(() => {
    if (Platform.OS !== "web" || isMobile || !sessionRef.current) return;
    const activeId = sessionRef.current.listing.id;
    setHiddenTransitionCard(null);
    closingRef.current = false;
    closingSV.value = 0;
    overlayVisibleSV.value = 0;
    phaseSV.value = PHASE_IDLE;
    backdropSV.value = 0;
    setDeferBelowFold(false);
    setSession(null);
    router.push(`/(renter)/listing/${activeId}` as never);
  }, [isMobile, backdropSV, closingSV, overlayVisibleSV, phaseSV]);

  const effectiveBackdropProgress = useDerivedValue(() => {
    if (phaseSV.value === PHASE_IDLE) return 0;
    const opening = phaseSV.value === PHASE_OPENING;
    if ((phaseSV.value === PHASE_OPEN || opening) && reducedSV.value < 0.5) {
      const dist = Math.max(Math.max(0, dragY.value), Math.abs(dragX.value) * 0.85);
      const dragFactor = interpolate(
        dist,
        [0, Math.max(1, winH.value * 0.45)],
        [1, 0.68],
        Extrapolation.CLAMP,
      );
      return opening ? backdropSV.value * dragFactor : dragFactor;
    }
    return backdropSV.value;
  });

  const applyTargetAnchorToSharedValues = useCallback(
    (
      card: CardRect | null,
      photo: CardRect | null,
      hideTarget: HiddenCardTarget,
    ) => {
      const resolvedPhoto = photo ?? card;
      const isVisible = Boolean(
        card &&
          resolvedPhoto &&
          card.width > 24 &&
          card.height > 24 &&
          card.y + card.height > 28 &&
          card.y < height - 28 &&
          card.x + card.width > 8 &&
          card.x < width - 8,
      );
      if (isVisible && card && resolvedPhoto) {
        const usePhotoOnly = resolvedPhoto.width < card.width * 0.65;
        const destRect = usePhotoOnly ? resolvedPhoto : card;
        const sxAtDest = Math.max(0.15, destRect.width / width);
        const topInsetAtDest = Math.max(0, Math.min(2, resolvedPhoto.y - card.y));
        targetCardX.value = destRect.x;
        targetCardY.value = destRect.y;
        targetCardW.value = destRect.width;
        targetCardH.value = destRect.height;
        targetPhotoInnerH.value = (topInsetAtDest + resolvedPhoto.height) / sxAtDest;
        hasTargetCardSV.value = 1;
        targetCardKeySV.value = hideTarget;
      } else {
        hasTargetCardSV.value = 0;
        targetCardKeySV.value = null;
      }
    },
    [
      hasTargetCardSV,
      height,
      targetCardH,
      targetCardKeySV,
      targetCardW,
      targetCardX,
      targetCardY,
      targetPhotoInnerH,
      width,
    ],
  );

  const unprojectRecededRect = useCallback(
    (r: CardRect, expectedRestingWidth?: number): CardRect => {
      const curB = reducedSV.value > 0.5 ? 0 : effectiveBackdropProgress.value;
      if (curB <= 0.001) return r;
      const curScale = 1 + (0.954 - 1) * curB;
      // On Fabric + Reanimated 4 native, `transform` on `feedContainer` is a
      // synchronous UI-thread prop that may not be committed into the C++
      // ShadowNode read by `measure()`. Only unproject when the measured rect
      // actually carries the receded scale (~0.954); otherwise it is already
      // in resting coordinates and unprojecting would shift it ~30dp upward.
      if (
        Platform.OS !== "web" &&
        expectedRestingWidth != null &&
        expectedRestingWidth > 40 &&
        r.width / expectedRestingWidth > (1 + curScale) * 0.5
      ) {
        return r;
      }
      const curY = Math.max(insets.top * 0.55, 20) * curB;
      return {
        x: width / 2 + (r.x - width / 2) / curScale,
        y: height / 2 + (r.y - curY - height / 2) / curScale,
        width: r.width / curScale,
        height: r.height / curScale,
      };
    },
    [effectiveBackdropProgress, height, insets.top, reducedSV, width],
  );

  const refreshCachedCloseTarget = useCallback(async () => {
    const current = sessionRef.current;
    if (!current || closingRef.current) return;
    const anchorEntry = findCardAnchor(
      current.listing.id,
      current.instanceId,
      current.scopeKey,
    );
    const live = anchorEntry ? await anchorEntry.measure() : null;
    if (closingRef.current || closingSV.value > 0.5 || sessionRef.current?.openNonce !== current.openNonce) {
      return;
    }
    const card = live?.cardRect
      ? unprojectRecededRect(live.cardRect, current.cardWidthPx)
      : null;
    const photo = live?.photoRect
      ? unprojectRecededRect(
          live.photoRect,
          current.cardPhotoWidthPx ?? current.cardWidthPx,
        )
      : card;
    applyTargetAnchorToSharedValues(
      card,
      photo,
      live
        ? {
            scopeKey: current.scopeKey,
            listingId: current.listing.id,
            instanceId: anchorEntry?.instanceId ?? current.instanceId,
          }
        : null,
    );
    targetFreshRef.current = true;
  }, [applyTargetAnchorToSharedValues, closingSV, unprojectRecededRect]);

  const handleOpenSettledJS = useCallback(
    (openNonce: number) => {
      if (sessionRef.current?.openNonce !== openNonce || closingRef.current) return;
      if (Platform.OS === "web") {
        revealBelowFold();
      } else {
        cancelBelowFoldLoad();
        const loadWhenStill = () => {
          belowFoldTimerRef.current = null;
          if (sessionRef.current?.openNonce !== openNonce || closingRef.current || closingSV.value > 0.5) return;
          if (isDraggingSV.value > 0.5) {
            belowFoldTimerRef.current = setTimeout(loadWhenStill, BELOW_FOLD_QUIET_MS);
            return;
          }
          revealBelowFold();
        };
        // Mounting lower sections competes with native drawing if the user closes
        // immediately after the opening spring settles.
        belowFoldTimerRef.current = setTimeout(loadWhenStill, BELOW_FOLD_QUIET_MS);
      }
      if (postSettleMeasureTimerRef.current) {
        clearTimeout(postSettleMeasureTimerRef.current);
      }
      postSettleMeasureTimerRef.current = setTimeout(
        () => {
          void refreshCachedCloseTarget();
        },
        Platform.OS === "web" ? 280 : 120,
      );
    },
    [cancelBelowFoldLoad, closingSV, isDraggingSV, refreshCachedCloseTarget, revealBelowFold],
  );

  const finishCloseUnmount = useCallback(() => {
    cancelBelowFoldLoad();
    if (closeSafetyTimerRef.current) {
      clearTimeout(closeSafetyTimerRef.current);
      closeSafetyTimerRef.current = null;
    }
    if (earlyMeasureTimerRef.current) {
      clearTimeout(earlyMeasureTimerRef.current);
      earlyMeasureTimerRef.current = null;
    }
    if (postSettleMeasureTimerRef.current) {
      clearTimeout(postSettleMeasureTimerRef.current);
      postSettleMeasureTimerRef.current = null;
    }
    if (openReadyFallbackTimerRef.current) {
      clearTimeout(openReadyFallbackTimerRef.current);
      openReadyFallbackTimerRef.current = null;
    }
    if (statusBarTimerRef.current) {
      clearTimeout(statusBarTimerRef.current);
      statusBarTimerRef.current = null;
    }
    overlayVisibleSV.value = 0;
    setStatusBarLight(false);
    setHiddenTransitionCard(null);

    if (
      Platform.OS === "web" &&
      typeof window !== "undefined" &&
      pushedHistoryRef.current &&
      !poppedByBrowserRef.current
    ) {
      pushedHistoryRef.current = false;
      ignoringOwnPopRef.current = true;
      window.history.back();
    } else {
      pushedHistoryRef.current = false;
      poppedByBrowserRef.current = false;
    }

    closingRef.current = false;
    pendingOpenRef.current = null;
    clearPendingMobileListingRequests();
    setDeferBelowFold(false);
    setSession(null);
  }, [cancelBelowFoldLoad, overlayVisibleSV, setStatusBarLight]);

  // If an external navigation changes the route while the overlay is open,
  // dismiss cleanly without popping browser history over the new route.
  useEffect(() => {
    const prev = prevPathnameRef.current;
    prevPathnameRef.current = pathname;
    if (prev === pathname || !sessionRef.current) return;
    pushedHistoryRef.current = false;
    poppedByBrowserRef.current = false;
    finishCloseUnmount();
  }, [pathname, finishCloseUnmount]);

  const armCloseSafetyTimer = useCallback(
    (ms: number) => {
      if (closeSafetyTimerRef.current) clearTimeout(closeSafetyTimerRef.current);
      closeSafetyTimerRef.current = setTimeout(finishCloseUnmount, ms);
    },
    [finishCloseUnmount],
  );

  const markNativeSwipeClosingJS = useCallback(() => {
    cancelBelowFoldLoad();
    closingRef.current = true;
    if (statusBarTimerRef.current) {
      clearTimeout(statusBarTimerRef.current);
      statusBarTimerRef.current = null;
    }
    setStatusBarLight(false);
    if (earlyMeasureTimerRef.current) {
      clearTimeout(earlyMeasureTimerRef.current);
      earlyMeasureTimerRef.current = null;
    }
    if (postSettleMeasureTimerRef.current) {
      clearTimeout(postSettleMeasureTimerRef.current);
      postSettleMeasureTimerRef.current = null;
    }
    armCloseSafetyTimer(1100);
  }, [armCloseSafetyTimer, cancelBelowFoldLoad, setStatusBarLight]);

  const computeCurrentScreenRect = useCallback((): CardRect => {
    "worklet";
    const p = flightSV.value;
    const ph = phaseSV.value;
    const W = Math.max(1, winW.value);
    const H = Math.max(1, winH.value);
    const base =
      ph === PHASE_OPENING || ph === PHASE_CLOSING_CARD
        ? {
            x: fromX.value + (toX.value - fromX.value) * p,
            y: fromY.value + (toY.value - fromY.value) * p,
            width: Math.max(1, fromW.value + (toW.value - fromW.value) * p),
            height: Math.max(1, fromH.value + (toH.value - fromH.value) * p),
          }
        : { x: 0, y: 0, width: W, height: H };
    if (ph === PHASE_CLOSING_CARD) return base;

    const dy = Math.max(0, dragY.value);
    const dx = dragX.value;
    if (dx === 0 && dy === 0) return base;

    const dist = Math.max(dy, Math.abs(dx) * 0.85);
    const scale = interpolate(dist, [0, H * 0.42], [1, 0.82], Extrapolation.CLAMP);
    const width = base.width * scale;
    const height = base.height * scale;
    return {
      x: base.x + (base.width - width) / 2 + dx * (dy > 4 ? 0.48 : 0.82),
      y: base.y + (base.height - height) / 2 + dy * 0.86,
      width,
      height,
    };
  }, [dragX, dragY, flightSV, fromH, fromW, fromX, fromY, phaseSV, toH, toW, toX, toY, winH, winW]);

  const launchCloseFromPreparedTarget = useCallback(
    (releaseSpeedPxPerSec = 0) => {
      if (Platform.OS !== "web") {
        runOnUI(() => {
          "worklet";
          const startRect = computeCurrentScreenRect();
          closeStartOpennessSV.value = phaseSV.value === PHASE_OPENING ? flightSV.value : 1;
          backdropSV.value = effectiveBackdropProgress.value;
          fromX.value = startRect.x;
          fromY.value = startRect.y;
          fromW.value = startRect.width;
          fromH.value = startRect.height;
          flightSV.value = 0;
          dragX.value = 0;
          dragY.value = 0;
          isDraggingSV.value = 0;

          if (hasTargetCardSV.value > 0.5) {
            toX.value = targetCardX.value;
            toY.value = targetCardY.value;
            toW.value = targetCardW.value;
            toH.value = targetCardH.value;
            cardPhotoInnerHeightSV.value = targetPhotoInnerH.value;
            if (hiddenCardOpacitySV) {
              hiddenCardOpacitySV.value = 0;
            }
            if (hiddenCardSV) {
              hiddenCardSV.value = targetCardKeySV.value;
            }
            phaseSV.value = PHASE_CLOSING_CARD;
            backdropSV.value = withSpring(0, CLOSE_SPRING);
            flightSV.value = withSpring(
              1,
              CLOSE_SPRING,
              (finished) => {
                if (finished) {
                  overlayVisibleSV.value = 0;
                  if (hiddenCardOpacitySV) hiddenCardOpacitySV.value = 1;
                  if (hiddenCardSV) hiddenCardSV.value = null;
                  backdropSV.value = 0;
                  runOnJS(finishCloseUnmount)();
                }
              },
            );
          } else {
            if (hiddenCardSV) hiddenCardSV.value = null;
            phaseSV.value = PHASE_CLOSING_FALLBACK;
            backdropSV.value = withTiming(0, {
              duration: FALLBACK_CLOSE_MS,
              easing: Easing.out(Easing.cubic),
            });
            flightSV.value = withTiming(
              1,
              { duration: FALLBACK_CLOSE_MS, easing: Easing.out(Easing.cubic) },
              (finished) => {
                if (finished) {
                  overlayVisibleSV.value = 0;
                  backdropSV.value = 0;
                  runOnJS(finishCloseUnmount)();
                }
              },
            );
          }
        })();
        return;
      }

      // Web path (synchronous DOM card visibility + Reanimated web spring)
      const startRect = computeCurrentScreenRect();
      const span = Math.max(
        220,
        Math.abs(startRect.height - targetCardH.value) +
          Math.abs(startRect.y - targetCardY.value) * 0.6,
      );
      const velocity = releaseSpeedPxPerSec > 40
        ? Math.min(1.5, Math.max(0.15, (releaseSpeedPxPerSec * 0.45) / span))
        : 0;
      closeStartOpennessSV.value = phaseSV.value === PHASE_OPENING ? flightSV.value : 1;
      backdropSV.value = effectiveBackdropProgress.value;
      fromX.value = startRect.x;
      fromY.value = startRect.y;
      fromW.value = startRect.width;
      fromH.value = startRect.height;
      flightSV.value = 0;
      dragX.value = 0;
      dragY.value = 0;
      isDraggingSV.value = 0;

      if (hasTargetCardSV.value > 0.5) {
        toX.value = targetCardX.value;
        toY.value = targetCardY.value;
        toW.value = targetCardW.value;
        toH.value = targetCardH.value;
        cardPhotoInnerHeightSV.value = targetPhotoInnerH.value;
        setHiddenTransitionCard(targetCardKeySV.value);
        phaseSV.value = PHASE_CLOSING_CARD;
        backdropSV.value = withSpring(0, CLOSE_SPRING);
        flightSV.value = withSpring(
          1,
          velocity > 0 ? { ...CLOSE_SPRING, velocity } : CLOSE_SPRING,
          (finished) => {
            if (finished) {
              overlayVisibleSV.value = 0;
              backdropSV.value = 0;
              runOnJS(finishCloseUnmount)();
            }
          },
        );
      } else {
        setHiddenTransitionCard(null);
        phaseSV.value = PHASE_CLOSING_FALLBACK;
        backdropSV.value = withTiming(0, {
          duration: FALLBACK_CLOSE_MS,
          easing: Easing.out(Easing.cubic),
        });
        flightSV.value = withTiming(
          1,
          { duration: FALLBACK_CLOSE_MS, easing: Easing.out(Easing.cubic) },
          (finished) => {
            if (finished) {
              overlayVisibleSV.value = 0;
              backdropSV.value = 0;
              runOnJS(finishCloseUnmount)();
            }
          },
        );
      }
    },
    [
      backdropSV,
      cardPhotoInnerHeightSV,
      closeStartOpennessSV,
      computeCurrentScreenRect,
      dragX,
      dragY,
      effectiveBackdropProgress,
      finishCloseUnmount,
      flightSV,
      fromH,
      fromW,
      fromX,
      fromY,
      hasTargetCardSV,
      hiddenCardOpacitySV,
      hiddenCardSV,
      isDraggingSV,
      overlayVisibleSV,
      phaseSV,
      targetCardH,
      targetCardKeySV,
      targetCardW,
      targetCardX,
      targetCardY,
      targetPhotoInnerH,
      toH,
      toW,
      toX,
      toY,
    ],
  );

  const beginClose = useCallback(
    async (
      reason: "swipe" | "back" | "hardware" | "popstate" = "back",
      releaseSpeedPxPerSec = 0,
    ) => {
      const current = sessionRef.current;
      if (!current || closingRef.current || closingSV.value > 0.5) return;
      closingRef.current = true;
      closingSV.value = 1;
      cancelBelowFoldLoad();
      if (statusBarTimerRef.current) {
        clearTimeout(statusBarTimerRef.current);
        statusBarTimerRef.current = null;
      }
      setStatusBarLight(false);
      if (reason === "popstate") {
        poppedByBrowserRef.current = true;
      }
      if (earlyMeasureTimerRef.current) {
        clearTimeout(earlyMeasureTimerRef.current);
        earlyMeasureTimerRef.current = null;
      }
      if (postSettleMeasureTimerRef.current) {
        clearTimeout(postSettleMeasureTimerRef.current);
        postSettleMeasureTimerRef.current = null;
      }

      if (!reducedMotion && startedOpenNonceRef.current !== current.openNonce) {
        finishCloseUnmount();
        return;
      }

      armCloseSafetyTimer(reducedMotion ? REDUCED_CLOSE_MS + 140 : 1100);

      if (reducedMotion) {
        setHiddenTransitionCard(null);
        backdropSV.value = withTiming(
          0,
          { duration: REDUCED_CLOSE_MS, easing: Easing.out(Easing.quad) },
          (finished) => {
            if (finished) {
              overlayVisibleSV.value = 0;
              runOnJS(finishCloseUnmount)();
            }
          },
        );
        return;
      }

      // During opening the feed can still be scrolling toward the prepared target.
      // Use its destination so an early close does not land on a mid-scroll position.
      if (Platform.OS !== "web" && (
        targetFreshRef.current ||
        (phaseSV.value === PHASE_OPENING && hasTargetCardSV.value > 0.5)
      )) {
        launchCloseFromPreparedTarget(releaseSpeedPxPerSec);
        return;
      }

      const anchorEntry = findCardAnchor(
        current.listing.id,
        current.instanceId,
        current.scopeKey,
      );
      const liveAnchor = anchorEntry ? await anchorEntry.measure() : null;
      const targetCard = liveAnchor?.cardRect
        ? unprojectRecededRect(liveAnchor.cardRect, current.cardWidthPx)
        : null;
      const targetPhoto = liveAnchor?.photoRect
        ? unprojectRecededRect(
            liveAnchor.photoRect,
            current.cardPhotoWidthPx ?? current.cardWidthPx,
          )
        : targetCard;

      applyTargetAnchorToSharedValues(
        targetCard,
        targetPhoto,
        liveAnchor
          ? {
              scopeKey: current.scopeKey,
              listingId: current.listing.id,
              instanceId: anchorEntry?.instanceId ?? current.instanceId,
            }
          : null,
      );
      targetFreshRef.current = true;
      launchCloseFromPreparedTarget(releaseSpeedPxPerSec);
    },
    [
      applyTargetAnchorToSharedValues,
      armCloseSafetyTimer,
      backdropSV,
      cancelBelowFoldLoad,
      closingSV,
      finishCloseUnmount,
      hasTargetCardSV,
      launchCloseFromPreparedTarget,
      overlayVisibleSV,
      phaseSV,
      reducedMotion,
      setStatusBarLight,
      unprojectRecededRect,
    ],
  );

  const startOpenFlight = useCallback(
    (openNonce: number) => {
      const pending = pendingOpenRef.current;
      if (!pending || pending.nonce !== openNonce) return;
      if (startedOpenNonceRef.current === openNonce) return;
      startedOpenNonceRef.current = openNonce;

      if (openReadyFallbackTimerRef.current) {
        clearTimeout(openReadyFallbackTimerRef.current);
        openReadyFallbackTimerRef.current = null;
      }

      const {
        measured,
        anchorEntry,
        launchCard,
        launchPhoto,
        scopeKey,
        listing,
        instanceId,
      } = pending;

      // Scroll underlying feed during the open animation (matching Video 1 f0735..f0742)
      // so low cards are parked near the vertical center before dismissal.
      const scrollDelta =
        measured && anchorEntry
          ? anchorEntry.centerInFeed(launchCard, { animated: true })
          : 0;

      const hideTarget: HiddenCardTarget = measured
        ? {
            scopeKey,
            listingId: listing.id,
            instanceId,
          }
        : null;

      applyTargetAnchorToSharedValues(
        measured ? { ...launchCard, y: launchCard.y - scrollDelta } : null,
        measured ? { ...launchPhoto, y: launchPhoto.y - scrollDelta } : null,
        hideTarget,
      );
      // If the card required 0px scroll centering (e.g. a top card), its close target
      // is already 100% exact right now! Otherwise refresh live target ~360ms after
      // scrollToOffset completes without waiting for OPEN_SPRING's 1e-5 tail.
      targetFreshRef.current = Boolean(measured) && Math.abs(scrollDelta) <= 2;
      if (earlyMeasureTimerRef.current) {
        clearTimeout(earlyMeasureTimerRef.current);
        earlyMeasureTimerRef.current = null;
      }
      if (measured && Math.abs(scrollDelta) > 2) {
        earlyMeasureTimerRef.current = setTimeout(() => {
          if (!closingRef.current && sessionRef.current?.openNonce === openNonce) {
            void refreshCachedCloseTarget();
          }
        }, 360);
      }

      if (Platform.OS !== "web") {
        if (statusBarTimerRef.current) clearTimeout(statusBarTimerRef.current);
        statusBarTimerRef.current = setTimeout(() => {
          if (!closingRef.current && sessionRef.current?.openNonce === openNonce) {
            setStatusBarLight(true);
          }
        }, 70);
        runOnUI(() => {
          "worklet";
          if (hiddenCardOpacitySV && hideTarget) {
            hiddenCardOpacitySV.value = 0;
          }
          if (hiddenCardSV && hideTarget) {
            hiddenCardSV.value = hideTarget;
          }
          overlayVisibleSV.value = 1;
          backdropSV.value = withSpring(1, OPEN_SPRING);
          flightSV.value = withSpring(1, OPEN_SPRING, (finished) => {
            if (finished && phaseSV.value === PHASE_OPENING) {
              phaseSV.value = PHASE_OPEN;
              runOnJS(handleOpenSettledJS)(openNonce);
            }
          });
        })();
      } else {
        if (hideTarget) {
          setHiddenTransitionCard(hideTarget);
        }
        overlayVisibleSV.value = 1;
        backdropSV.value = withSpring(1, OPEN_SPRING);
        flightSV.value = withSpring(1, OPEN_SPRING, (finished) => {
          if (finished && phaseSV.value === PHASE_OPENING) {
            phaseSV.value = PHASE_OPEN;
            runOnJS(handleOpenSettledJS)(openNonce);
          }
        });
      }
    },
    [
      applyTargetAnchorToSharedValues,
      backdropSV,
      flightSV,
      handleOpenSettledJS,
      hiddenCardOpacitySV,
      hiddenCardSV,
      overlayVisibleSV,
      phaseSV,
      refreshCachedCloseTarget,
      setStatusBarLight,
    ],
  );

  const pushListingInSession = useCallback(
    (next: Listing) => {
      const current = sessionRef.current;
      if (!current || closingRef.current) return;
      const detailKey = listingKeys.detail(next.id);
      if (!queryClient.getQueryData(detailKey)) {
        queryClient.setQueryData(detailKey, next);
      }
      detailScrollYSV.value = 0;
      scrollNodeRef.current?.scrollTo({ y: 0, animated: false });
      hasTargetCardSV.value = 0;
      targetCardKeySV.value = null;
      targetFreshRef.current = true;
      setHiddenTransitionCard(null);
      setDeferBelowFold(false);
      setSession((prev) => {
        if (!prev) return prev;
        const nextHistory = pushListingHistory(prev.history, next);
        return { ...prev, listing: next, history: nextHistory };
      });
      if (Platform.OS === "web" && typeof window !== "undefined") {
        window.history.replaceState(
          { studentlyMobileListing: next.id },
          "",
          `/listing/${next.id}`,
        );
      }
    },
    [detailScrollYSV, hasTargetCardSV, targetCardKeySV],
  );

  const popListingInSession = useCallback((): boolean => {
    const current = sessionRef.current;
    if (!current || closingRef.current) return false;
    const { nextHistory, popped } = popListingHistory(current.history);
    if (!popped) return false;
    const previous = nextHistory[nextHistory.length - 1]!;
    detailScrollYSV.value = 0;
    scrollNodeRef.current?.scrollTo({ y: 0, animated: false });
    setDeferBelowFold(false);
    setSession((prev) =>
      prev ? { ...prev, listing: previous, history: nextHistory } : prev,
    );
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.history.replaceState(
        { studentlyMobileListing: previous.id },
        "",
        `/listing/${previous.id}`,
      );
    }
    if (nextHistory.length === 1) {
      void refreshCachedCloseTarget();
    }
    return true;
  }, [detailScrollYSV, refreshCachedCloseTarget]);

  // Handle open requests from cards (single active host consumes & clears atomically)
  useEffect(() => {
    const pending = requests.open;
    if (!pending || pending.nonce === lastHandledOpenNonceRef.current || !isMobile) return;
    const req = consumeMobileListingOpenRequest(hostId, pending.nonce);
    if (!req) return;
    lastHandledOpenNonceRef.current = req.nonce;

    // If already open and user tapped a related/similar/sibling listing inside the detail sheet:
    if (sessionRef.current && !closingRef.current) {
      pushListingInSession(req.listing);
      return;
    }

    if (closingRef.current) return;

    void (async () => {
      if (earlyMeasureTimerRef.current) {
        clearTimeout(earlyMeasureTimerRef.current);
        earlyMeasureTimerRef.current = null;
      }
      if (postSettleMeasureTimerRef.current) {
        clearTimeout(postSettleMeasureTimerRef.current);
        postSettleMeasureTimerRef.current = null;
      }

      const anchorEntry = findCardAnchor(
        req.listing.id,
        req.instanceId,
        req.scopeKey,
      );
      const measured = anchorEntry ? await anchorEntry.measure() : null;
      const scopeKey = anchorEntry?.scopeKey ?? req.scopeKey ?? "default";
      const resolvedInstanceId = anchorEntry?.instanceId ?? req.instanceId;

      lightHaptic(reducedMotion);

      const fallbackRect: CardRect = {
        x: 16,
        y: Math.round(height * 0.24),
        width: Math.max(200, width - 32),
        height: Math.round(Math.max(200, width - 32) / SEARCH_PHOTO_ASPECT + 140),
      };
      const launchCard = measured?.cardRect ?? fallbackRect;
      const launchPhoto = measured?.photoRect ?? {
        ...launchCard,
        height: Math.round(launchCard.width / SEARCH_PHOTO_ASPECT),
      };
      const usePhotoOnly = launchPhoto.width < launchCard.width * 0.65;
      const startBox = usePhotoOnly ? launchPhoto : launchCard;
      const sx0 = Math.max(0.15, startBox.width / width);

      const topBorderInset = Math.max(0, Math.min(2, launchPhoto.y - launchCard.y));
      const leftBorderInset = Math.max(0, Math.min(2, launchPhoto.x - launchCard.x));
      const resolvedPhotoWidth =
        !usePhotoOnly && launchPhoto.width > 40 && launchPhoto.width <= startBox.width
          ? launchPhoto.width
          : Math.max(40, startBox.width - leftBorderInset * 2);
      const photoBottomFromCardTop = topBorderInset + launchPhoto.height;
      cardPhotoInnerHeightSV.value = photoBottomFromCardTop / sx0;
      detailScrollYSV.value = 0;
      dragX.value = 0;
      dragY.value = 0;
      isDraggingSV.value = 0;
      panEngagedSV.value = 0;
      panIgnoreHeaderSV.value = 0;
      closingSV.value = 0;
      closingRef.current = false;

      if (Platform.OS === "web" && typeof window !== "undefined") {
        poppedByBrowserRef.current = false;
        ignoringOwnPopRef.current = false;
        if (!window.location.pathname.startsWith("/listing/")) {
          pushedHistoryRef.current = true;
          window.history.pushState(
            { studentlyMobileListing: req.listing.id },
            "",
            `/listing/${req.listing.id}`,
          );
        }
      }

      if (reducedMotion) {
        fromX.value = 0;
        fromY.value = 0;
        fromW.value = width;
        fromH.value = height;
        toX.value = 0;
        toY.value = 0;
        toW.value = width;
        toH.value = height;
        flightSV.value = 1;
        backdropSV.value = 0;
        overlayVisibleSV.value = 1;
        phaseSV.value = PHASE_OPEN;

        const delta =
          measured && anchorEntry
            ? anchorEntry.centerInFeed(launchCard, { animated: false })
            : 0;

        applyTargetAnchorToSharedValues(
          measured ? { ...launchCard, y: launchCard.y - delta } : null,
          measured ? { ...launchPhoto, y: launchPhoto.y - delta } : null,
          null,
        );
        targetFreshRef.current = true;
        setDeferBelowFold(false);
        setSession({
          openNonce: req.nonce,
          listing: req.listing,
          history: [req.listing],
          instanceId: resolvedInstanceId,
          scopeKey,
        });

        requestAnimationFrame(() => {
          backdropSV.value = withTiming(1, {
            duration: REDUCED_OPEN_MS,
            easing: Easing.out(Easing.quad),
          });
        });
        return;
      }

      fromX.value = startBox.x;
      fromY.value = startBox.y;
      fromW.value = startBox.width;
      fromH.value = startBox.height;
      toX.value = 0;
      toY.value = 0;
      toW.value = width;
      toH.value = height;
      flightSV.value = 0;
      backdropSV.value = 0;
      // Keep overlay hidden at opacity 0 & source card visible until the mounted
      // sheet completes its first layout pass so zero grey/frozen frames ever paint.
      overlayVisibleSV.value = 0;
      phaseSV.value = PHASE_OPENING;

      pendingOpenRef.current = {
        nonce: req.nonce,
        listing: req.listing,
        instanceId: resolvedInstanceId,
        scopeKey,
        measured,
        anchorEntry,
        launchCard,
        launchPhoto,
      };
      openReadyFlagsRef.current = {
        nonce: req.nonce,
        layout: false,
        hero: Platform.OS === "web",
      };

      setStatusBarLight(false);
      setDeferBelowFold(true);
      setSession({
        openNonce: req.nonce,
        listing: req.listing,
        history: [req.listing],
        instanceId: resolvedInstanceId,
        scopeKey,
        cardPhotoAspectHeight: photoBottomFromCardTop / sx0,
        cardWidthPx: startBox.width,
        cardHeightPx: startBox.height,
        cardBodyHeightPx: Math.max(143, startBox.height - photoBottomFromCardTop),
        cardPhotoInsetX: usePhotoOnly ? 0 : leftBorderInset,
        cardPhotoInsetTop: usePhotoOnly ? 0 : topBorderInset,
        cardPhotoWidthPx: resolvedPhotoWidth,
      });

      // Fallback safety trigger so open never hangs even if a remote image fails;
      // allow enough decode headroom on Android so the hero bitmap paints before flight starts.
      if (openReadyFallbackTimerRef.current) {
        clearTimeout(openReadyFallbackTimerRef.current);
      }
      openReadyFallbackTimerRef.current = setTimeout(() => {
        startOpenFlight(req.nonce);
      }, Platform.OS === "web" ? 32 : Platform.OS === "android" ? 180 : 64);
    })();
  }, [
    requests.open,
    hostId,
    isMobile,
    reducedMotion,
    width,
    height,
    applyTargetAnchorToSharedValues,
    backdropSV,
    cardPhotoInnerHeightSV,
    closingSV,
    detailScrollYSV,
    dragX,
    dragY,
    flightSV,
    fromH,
    fromW,
    fromX,
    fromY,
    hasTargetCardSV,
    isDraggingSV,
    overlayVisibleSV,
    panEngagedSV,
    panIgnoreHeaderSV,
    phaseSV,
    pushListingInSession,
    setStatusBarLight,
    startOpenFlight,
    targetCardKeySV,
    toH,
    toW,
    toX,
    toY,
  ]);

  // Handle external close requests (single active host consumes & clears atomically)
  useEffect(() => {
    const pending = requests.close;
    if (!pending || pending.nonce === lastHandledCloseNonceRef.current) return;
    const req = consumeMobileListingCloseRequest(hostId, pending.nonce);
    if (!req) return;
    lastHandledCloseNonceRef.current = req.nonce;
    void beginClose(req.reason);
  }, [requests.close, hostId, beginClose]);

  // Android hardware back handler
  useEffect(() => {
    if (Platform.OS !== "android" || !session) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (popListingInSession()) return true;
      void beginClose("hardware");
      return true;
    });
    return () => sub.remove();
  }, [session, beginClose, popListingInSession]);

  // Mobile web browser back (`popstate`)
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const onPopState = () => {
      if (ignoringOwnPopRef.current) {
        ignoringOwnPopRef.current = false;
        return;
      }
      if (sessionRef.current && !closingRef.current) {
        void beginClose("popstate");
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [beginClose]);

  // ── Mobile Web Touch & Pointer Swipe-Down Dismiss Coordination ───
  useEffect(() => {
    if (Platform.OS !== "web" || !session || typeof window === "undefined") return;
    const sheetEl = overlaySheetDomRef.current as unknown as HTMLElement | null;
    if (!sheetEl) return;

    let tracking = false;
    let engaged = false;
    let startClientX = 0;
    let startClientY = 0;
    let lastClientY = 0;
    let lastTime = 0;
    let velocityY = 0;

    const getScrollTop = (): number => {
      const scroller = scrollNodeRef.current as unknown as {
        getScrollableNode?: () => HTMLElement | null;
        scrollTop?: number;
      } | null;
      const domNode =
        scroller?.getScrollableNode?.() ??
        (sheetEl.querySelector('[data-testid="listing-detail-scroll"]') as HTMLElement | null);
      return domNode ? domNode.scrollTop : detailScrollYSV.value;
    };

    const isInteractiveControl = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      return Boolean(
        target.closest(
          'button, a, input, textarea, [role="button"], [role="tab"], [data-testid="listing-header-back"]',
        ),
      );
    };

    const canStartDrag = () =>
      phaseSV.value === PHASE_OPEN ||
      (phaseSV.value === PHASE_OPENING && flightSV.value > 0.65);

    const startTrack = (cx: number, cy: number, target: EventTarget | null) => {
      if (closingRef.current || !canStartDrag()) return;
      if (isInteractiveControl(target)) return;
      tracking = true;
      engaged = false;
      startClientX = cx;
      startClientY = cy;
      lastClientY = cy;
      lastTime = performance.now();
      velocityY = 0;
    };

    const moveTrack = (cx: number, cy: number, cancelableEvent?: Event) => {
      if (!tracking || closingRef.current) return;
      const now = performance.now();
      const dt = Math.max(1, now - lastTime);
      const instantVy = ((cy - lastClientY) / dt) * 1000;
      velocityY = velocityY * 0.6 + instantVy * 0.4;
      lastClientY = cy;
      lastTime = now;

      const scrollTop = getScrollTop();
      if (!engaged) {
        if (scrollTop > 2) {
          startClientX = cx;
          startClientY = cy;
          return;
        }
        const dx = cx - startClientX;
        const dy = cy - startClientY;
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10) {
          tracking = false;
          return;
        }
        if (dy < -8) {
          tracking = false;
          return;
        }
        if (dy > 8 && Math.abs(dy) > Math.abs(dx) * 1.15) {
          engaged = true;
          startClientX = cx;
          startClientY = cy;
          isDraggingSV.value = 1;
        } else {
          return;
        }
      }

      if (engaged) {
        if (cancelableEvent?.cancelable) {
          cancelableEvent.preventDefault();
        }
        dragX.value = cx - startClientX;
        dragY.value = Math.max(0, cy - startClientY);
      }
    };

    const endTrack = () => {
      if (!tracking) return;
      tracking = false;
      if (!engaged) return;
      engaged = false;

      const dy = dragY.value;
      const shouldClose =
        (dy > Math.min(130, height * 0.16) && velocityY > -180) ||
        (dy > 36 && velocityY > 520);

      if (shouldClose) {
        void beginClose("swipe", Math.max(0, velocityY));
      } else {
        dragX.value = withSpring(0, SNAP_BACK_SPRING);
        dragY.value = withSpring(0, SNAP_BACK_SPRING, () => {
          isDraggingSV.value = 0;
        });
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      startTrack(e.touches[0]!.clientX, e.touches[0]!.clientY, e.target);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      moveTrack(e.touches[0]!.clientX, e.touches[0]!.clientY, e);
    };
    const onTouchEnd = () => endTrack();

    let mouseDown = false;
    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      mouseDown = true;
      startTrack(e.clientX, e.clientY, e.target);
    };
    const onMouseMove = (e: MouseEvent) => {
      if (!mouseDown) return;
      moveTrack(e.clientX, e.clientY, e);
    };
    const onMouseUp = () => {
      if (!mouseDown) return;
      mouseDown = false;
      endTrack();
    };

    const onDragStart = (e: DragEvent) => {
      e.preventDefault();
    };

    sheetEl.addEventListener("dragstart", onDragStart);
    sheetEl.addEventListener("touchstart", onTouchStart, { passive: true });
    sheetEl.addEventListener("touchmove", onTouchMove, { passive: false });
    sheetEl.addEventListener("touchend", onTouchEnd);
    sheetEl.addEventListener("touchcancel", onTouchEnd);
    sheetEl.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);

    return () => {
      sheetEl.removeEventListener("dragstart", onDragStart);
      sheetEl.removeEventListener("touchstart", onTouchStart);
      sheetEl.removeEventListener("touchmove", onTouchMove);
      sheetEl.removeEventListener("touchend", onTouchEnd);
      sheetEl.removeEventListener("touchcancel", onTouchEnd);
      sheetEl.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [
    session,
    height,
    beginClose,
    detailScrollYSV,
    dragX,
    dragY,
    flightSV,
    isDraggingSV,
    phaseSV,
  ]);

  // ── Native Gesture Handlers (100% UI Thread on iOS & Android) ────
  const nativeScrollGesture = useMemo(() => Gesture.Native(), []);

  const triggerReducedCloseJS = useCallback(() => {
    void beginClose("swipe");
  }, [beginClose]);

  const dismissPanGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(Platform.OS !== "web")
        .simultaneousWithExternalGesture(nativeScrollGesture)
        .failOffsetX([-22, 22])
        .onBegin((e) => {
          panOriginX.value = 0;
          panOriginY.value = 0;
          panEngagedSV.value = 0;
          // Guard top header action buttons (Back, Share, Favorite) from accidental drag
          panIgnoreHeaderSV.value = e.y < topInsetSV.value + 56 ? 1 : 0;
        })
        .onUpdate((e) => {
          if (
            reducedSV.value > 0.5 ||
            closingSV.value > 0.5 ||
            panIgnoreHeaderSV.value === 1
          ) {
            return;
          }
          const canDrag =
            phaseSV.value === PHASE_OPEN ||
            (phaseSV.value === PHASE_OPENING && flightSV.value > 0.65);
          if (!canDrag) return;

          if (panEngagedSV.value === 0) {
            if (detailScrollYSV.value > 2) {
              panOriginX.value = e.translationX;
              panOriginY.value = e.translationY;
              return;
            }
            const dy = e.translationY - panOriginY.value;
            const dx = e.translationX - panOriginX.value;
            if (dy > 8 && Math.abs(dy) > Math.abs(dx) * 1.15) {
              panEngagedSV.value = 1;
              panOriginX.value = e.translationX;
              panOriginY.value = e.translationY;
              isDraggingSV.value = 1;
            } else {
              return;
            }
          }

          dragX.value = e.translationX - panOriginX.value;
          dragY.value = Math.max(0, e.translationY - panOriginY.value);
        })
        .onFinalize((e) => {
          if (panEngagedSV.value === 0 || closingSV.value > 0.5) return;
          panEngagedSV.value = 0;
          const dy = dragY.value;
          const dx = dragX.value;
          const shouldClose =
            (dy > Math.min(130, winH.value * 0.16) && e.velocityY > -180) ||
            (dy > 36 && e.velocityY > 520);

          if (!shouldClose) {
            dragX.value = withSpring(0, SNAP_BACK_SPRING);
            dragY.value = withSpring(0, SNAP_BACK_SPRING, () => {
              isDraggingSV.value = 0;
            });
            return;
          }

          // Launch close spring IMMEDIATELY on the UI thread with preserved finger velocity
          // (0ms bridge stall, zero mid-air freeze on release).
          closingSV.value = 1;
          const { x: rx, y: ry, width: rw, height: rh } = computeCurrentScreenRect();
          closeStartOpennessSV.value = phaseSV.value === PHASE_OPENING ? flightSV.value : 1;
          backdropSV.value = effectiveBackdropProgress.value;

          fromX.value = rx;
          fromY.value = ry;
          fromW.value = rw;
          fromH.value = rh;
          flightSV.value = 0;
          dragX.value = 0;
          dragY.value = 0;
          isDraggingSV.value = 0;

          const fingerSpeed = Math.sqrt(
            e.velocityX * e.velocityX + e.velocityY * e.velocityY,
          );
          const span = Math.max(
            220,
            Math.abs(rh - targetCardH.value) + Math.abs(ry - targetCardY.value) * 0.6,
          );
          const v0 = Math.min(1.5, Math.max(0.15, (fingerSpeed * 0.45) / span));

          if (hasTargetCardSV.value > 0.5) {
            toX.value = targetCardX.value;
            toY.value = targetCardY.value;
            toW.value = targetCardW.value;
            toH.value = targetCardH.value;
            cardPhotoInnerHeightSV.value = targetPhotoInnerH.value;
            if (hiddenCardOpacitySV) {
              hiddenCardOpacitySV.value = 0;
            }
            if (hiddenCardSV) {
              hiddenCardSV.value = targetCardKeySV.value;
            }
            phaseSV.value = PHASE_CLOSING_CARD;
            backdropSV.value = withSpring(0, CLOSE_SPRING);
            flightSV.value = withSpring(
              1,
              { ...CLOSE_SPRING, velocity: v0 },
              (finished) => {
                if (finished) {
                  overlayVisibleSV.value = 0;
                  if (hiddenCardOpacitySV) hiddenCardOpacitySV.value = 1;
                  if (hiddenCardSV) hiddenCardSV.value = null;
                  backdropSV.value = 0;
                  runOnJS(finishCloseUnmount)();
                }
              },
            );
          } else {
            if (hiddenCardSV) hiddenCardSV.value = null;
            phaseSV.value = PHASE_CLOSING_FALLBACK;
            backdropSV.value = withTiming(0, {
              duration: FALLBACK_CLOSE_MS,
              easing: Easing.out(Easing.cubic),
            });
            flightSV.value = withTiming(
              1,
              { duration: FALLBACK_CLOSE_MS, easing: Easing.out(Easing.cubic) },
              (finished) => {
                if (finished) {
                  overlayVisibleSV.value = 0;
                  backdropSV.value = 0;
                  runOnJS(finishCloseUnmount)();
                }
              },
            );
          }

          runOnJS(markNativeSwipeClosingJS)();
        }),
    [
      backdropSV,
      cardPhotoInnerHeightSV,
      closeStartOpennessSV,
      closingSV,
      computeCurrentScreenRect,
      detailScrollYSV,
      dragX,
      dragY,
      effectiveBackdropProgress,
      finishCloseUnmount,
      flightSV,
      fromH,
      fromW,
      fromX,
      fromY,
      hasTargetCardSV,
      hiddenCardOpacitySV,
      hiddenCardSV,
      isDraggingSV,
      markNativeSwipeClosingJS,
      nativeScrollGesture,
      overlayVisibleSV,
      panEngagedSV,
      panIgnoreHeaderSV,
      panOriginX,
      panOriginY,
      phaseSV,
      reducedSV,
      targetCardH,
      targetCardKeySV,
      targetCardW,
      targetCardX,
      targetCardY,
      targetPhotoInnerH,
      toH,
      toW,
      toX,
      toY,
      topInsetSV,
      winH,
    ],
  );

  const leftEdgeSwipeGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([12, 9999])
        .failOffsetY([-24, 24])
        .onUpdate((e) => {
          if (phaseSV.value !== PHASE_OPEN || closingSV.value > 0.5) return;
          if (reducedSV.value > 0.5) return;
          isDraggingSV.value = 1;
          dragX.value = Math.max(0, e.translationX);
          dragY.value = Math.max(0, e.translationY * 0.3);
        })
        .onFinalize((e) => {
          if (closingSV.value > 0.5) return;
          if (reducedSV.value > 0.5) {
            if (e.translationX > 60 || e.velocityX > 500) {
              runOnJS(triggerReducedCloseJS)();
            }
            return;
          }
          if (isDraggingSV.value === 0) return;
          const dx = dragX.value;
          const shouldClose =
            (dx > 84 && e.velocityX > -150) || (dx > 28 && e.velocityX > 500);
          if (!shouldClose) {
            dragX.value = withSpring(0, SNAP_BACK_SPRING);
            dragY.value = withSpring(0, SNAP_BACK_SPRING, () => {
              isDraggingSV.value = 0;
            });
            return;
          }

          if (Platform.OS === "web") {
            runOnJS(triggerReducedCloseJS)();
            return;
          }

          closingSV.value = 1;
          const { x: rx, y: ry, width: rw, height: rh } = computeCurrentScreenRect();
          closeStartOpennessSV.value = 1;
          backdropSV.value = effectiveBackdropProgress.value;

          fromX.value = rx;
          fromY.value = ry;
          fromW.value = rw;
          fromH.value = rh;
          flightSV.value = 0;
          dragX.value = 0;
          dragY.value = 0;
          isDraggingSV.value = 0;

          const v0 = Math.min(1.5, Math.max(0.15, Math.abs(e.velocityX) / 480));

          if (hasTargetCardSV.value > 0.5) {
            toX.value = targetCardX.value;
            toY.value = targetCardY.value;
            toW.value = targetCardW.value;
            toH.value = targetCardH.value;
            cardPhotoInnerHeightSV.value = targetPhotoInnerH.value;
            if (hiddenCardOpacitySV) {
              hiddenCardOpacitySV.value = 0;
            }
            if (hiddenCardSV) {
              hiddenCardSV.value = targetCardKeySV.value;
            }
            phaseSV.value = PHASE_CLOSING_CARD;
            backdropSV.value = withSpring(0, CLOSE_SPRING);
            flightSV.value = withSpring(
              1,
              { ...CLOSE_SPRING, velocity: v0 },
              (finished) => {
                if (finished) {
                  overlayVisibleSV.value = 0;
                  if (hiddenCardOpacitySV) hiddenCardOpacitySV.value = 1;
                  if (hiddenCardSV) hiddenCardSV.value = null;
                  backdropSV.value = 0;
                  runOnJS(finishCloseUnmount)();
                }
              },
            );
          } else {
            if (hiddenCardSV) hiddenCardSV.value = null;
            phaseSV.value = PHASE_CLOSING_FALLBACK;
            backdropSV.value = withTiming(0, {
              duration: FALLBACK_CLOSE_MS,
              easing: Easing.out(Easing.cubic),
            });
            flightSV.value = withTiming(
              1,
              { duration: FALLBACK_CLOSE_MS, easing: Easing.out(Easing.cubic) },
              (finished) => {
                if (finished) {
                  overlayVisibleSV.value = 0;
                  backdropSV.value = 0;
                  runOnJS(finishCloseUnmount)();
                }
              },
            );
          }

          runOnJS(markNativeSwipeClosingJS)();
        }),
    [
      backdropSV,
      cardPhotoInnerHeightSV,
      closeStartOpennessSV,
      closingSV,
      computeCurrentScreenRect,
      dragX,
      dragY,
      effectiveBackdropProgress,
      finishCloseUnmount,
      flightSV,
      fromH,
      fromW,
      fromX,
      fromY,
      hasTargetCardSV,
      hiddenCardOpacitySV,
      hiddenCardSV,
      isDraggingSV,
      markNativeSwipeClosingJS,
      overlayVisibleSV,
      phaseSV,
      reducedSV,
      targetCardH,
      targetCardKeySV,
      targetCardW,
      targetCardX,
      targetCardY,
      targetPhotoInnerH,
      toH,
      toW,
      toX,
      toY,
      triggerReducedCloseJS,
    ],
  );

  // ── Derived Values & GPU Transform/Opacity Styles ────────────────

  const transitionOpenness = useDerivedValue(() => {
    if (reducedSV.value > 0.5) return 1;
    const ph = phaseSV.value;
    if (ph === PHASE_OPENING) return flightSV.value;
    if (ph === PHASE_CLOSING_CARD) return closeStartOpennessSV.value * (1 - flightSV.value);
    if (ph === PHASE_CLOSING_FALLBACK) return closeStartOpennessSV.value;
    if (ph === PHASE_IDLE) return 0;
    return 1;
  });

  const dismissProgress = useDerivedValue(() => {
    if (phaseSV.value !== PHASE_OPEN) return 0;
    const dist = Math.max(Math.max(0, dragY.value), Math.abs(dragX.value) * 0.85);
    return interpolate(dist, [0, Math.max(1, winH.value * 0.42)], [0, 1], Extrapolation.CLAMP);
  });

  const feedRecedeStyle = useAnimatedStyle(() => {
    const b = effectiveBackdropProgress.value;
    if (reducedSV.value > 0.5 || b <= 0.001) {
      return {
        transform: [{ translateY: 0 }, { scale: 1 }],
        borderTopLeftRadius: 0,
        borderTopRightRadius: 0,
      };
    }
    const maxShift = Math.max(topInsetSV.value * 0.55, 20);
    // Avoid per-frame rounded outline clipping across the entire native stack on Android.
    const topRadius =
      Platform.OS === "android"
        ? 0
        : interpolate(b, [0, 0.2, 1], [0, 12, 16], Extrapolation.CLAMP);
    return {
      transform: [
        { translateY: interpolate(b, [0, 1], [0, maxShift], Extrapolation.CLAMP) },
        { scale: interpolate(b, [0, 1], [1, 0.954], Extrapolation.CLAMP) },
      ],
      borderTopLeftRadius: topRadius,
      borderTopRightRadius: topRadius,
    };
  });

  const scrimStyle = useAnimatedStyle(() => {
    const b = effectiveBackdropProgress.value;
    const maxDim = reducedSV.value > 0.5 ? 0.24 : 0.38;
    return {
      opacity: interpolate(b, [0, 1], [0, maxDim], Extrapolation.CLAMP),
    };
  });

  const cardBorderOverlayStyle = useAnimatedStyle(() => {
    if (reducedSV.value > 0.5 || phaseSV.value === PHASE_OPEN) {
      return { opacity: 0 };
    }
    return {
      opacity: interpolate(
        transitionOpenness.value,
        [0, 0.24],
        [1, 0],
        Extrapolation.CLAMP,
      ),
    };
  });

  const outerClipStyle = useAnimatedStyle(() => {
    const W = Math.max(1, winW.value);
    const H = Math.max(1, winH.value);
    const vis = overlayVisibleSV.value;

    if (reducedSV.value > 0.5) {
      return {
        opacity: backdropSV.value * vis,
        borderRadius: 0,
        transform: [
          { translateX: 0 },
          { translateY: 0 },
          { scaleX: 1 },
          { scaleY: 1 },
        ],
      };
    }

    const ph = phaseSV.value;
    if (ph === PHASE_OPEN) {
      const dy = Math.max(0, dragY.value);
      const dx = dragX.value;
      const dist = Math.max(dy, Math.abs(dx) * 0.85);
      const s = interpolate(dist, [0, H * 0.42], [1, 0.82], Extrapolation.CLAMP);
      const tx = dx * (dy > 4 ? 0.48 : 0.82);
      const ty = dy * 0.86;
      const rad =
        dist > 1
          ? interpolate(dist, [0, 14], [0, SCREEN_FLIGHT_RADIUS], Extrapolation.CLAMP)
          : 0;
      return {
        opacity: vis,
        borderRadius: rad,
        transform: [
          { translateX: tx },
          { translateY: ty },
          { scaleX: s },
          { scaleY: s },
        ],
      };
    }

    if (ph === PHASE_CLOSING_FALLBACK) {
      const p = flightSV.value;
      const rw = Math.max(1, interpolate(p, [0, 1], [fromW.value, fromW.value * 0.92]));
      const rh = Math.max(1, interpolate(p, [0, 1], [fromH.value, fromH.value * 0.92]));
      const rx = interpolate(p, [0, 1], [fromX.value, fromX.value + fromW.value * 0.04]);
      const ry = interpolate(p, [0, 1], [fromY.value, fromY.value + 64]);
      const sx = rw / W;
      const sy = rh / H;
      return {
        opacity: interpolate(p, [0, 1], [1, 0], Extrapolation.CLAMP) * vis,
        borderRadius: SCREEN_FLIGHT_RADIUS,
        transform: [
          { translateX: rx + rw / 2 - W / 2 },
          { translateY: ry + rh / 2 - H / 2 },
          { scaleX: sx },
          { scaleY: sy },
        ],
      };
    }

    // PHASE_OPENING or PHASE_CLOSING_CARD
    const { x: rx, y: ry, width: rw, height: rh } = computeCurrentScreenRect();
    const sx = rw / W;
    const sy = rh / H;

    const rad = interpolate(
      transitionOpenness.value,
      [0, 0.08, 0.26, 0.82, 1],
      [0, 14, SCREEN_FLIGHT_RADIUS, SCREEN_FLIGHT_RADIUS, 0],
      Extrapolation.CLAMP,
    );

    return {
      opacity: vis,
      borderRadius: rad,
      transform: [
        { translateX: rx + rw / 2 - W / 2 },
        { translateY: ry + rh / 2 - H / 2 },
        { scaleX: sx },
        { scaleY: sy },
      ],
    };
  });

  const innerUnstretchStyle = useAnimatedStyle(() => {
    if (reducedSV.value > 0.5 || phaseSV.value === PHASE_OPEN) {
      return {
        transform: [{ translateY: 0 }, { scaleY: 1 }],
      };
    }

    const W = Math.max(1, winW.value);
    const H = Math.max(1, winH.value);
    const p = flightSV.value;

    let rw: number;
    let rh: number;
    if (phaseSV.value === PHASE_CLOSING_FALLBACK) {
      rw = Math.max(1, interpolate(p, [0, 1], [fromW.value, fromW.value * 0.92]));
      rh = Math.max(1, interpolate(p, [0, 1], [fromH.value, fromH.value * 0.92]));
    } else {
      rw = Math.max(1, interpolate(p, [0, 1], [fromW.value, toW.value]));
      rh = Math.max(1, interpolate(p, [0, 1], [fromH.value, toH.value]));
    }

    const sx = rw / W;
    const sy = Math.max(0.05, rh / H);
    const innerSy = sx / sy;
    const innerTy = (H / 2) * (innerSy - 1);

    return {
      transform: [{ translateY: innerTy }, { scaleY: innerSy }],
    };
  });

  if (!isMobile) {
    return <>{children}</>;
  }

  const handleCloseFromHeader = () => {
    if (popListingInSession()) return;
    void beginClose("back");
  };

  const markOpenLayoutReady = (openNonce: number) => {
    const flags = openReadyFlagsRef.current;
    if (flags.nonce !== openNonce) return;
    flags.layout = true;
    if (flags.hero) {
      startOpenFlight(openNonce);
    }
  };

  const markOpenHeroReady = (openNonce: number) => {
    const flags = openReadyFlagsRef.current;
    if (flags.nonce !== openNonce) return;
    flags.hero = true;
    if (flags.layout) {
      startOpenFlight(openNonce);
    }
  };

  const detailContent = session ? (
    <View
      key={session.openNonce}
      ref={overlaySheetDomRef}
      testID="mobile-listing-transition-sheet"
      style={styles.fill}
      onLayout={() => {
        markOpenLayoutReady(session.openNonce);
      }}
    >
      <ListingDetailMobile
        listingId={session.listing.id}
        initialListing={session.listing}
        inTransitionSheet
        deferBelowFold={deferBelowFold}
        onBelowFoldNeeded={Platform.OS !== "web" ? revealBelowFold : undefined}
        cardPhotoAspectHeight={session.cardPhotoAspectHeight}
        cardWidthPx={session.cardWidthPx ?? Math.max(200, width - 32)}
        cardPhotoInsetX={session.cardPhotoInsetX ?? 0}
        cardPhotoInsetTop={session.cardPhotoInsetTop ?? 0}
        onHeroReady={() => {
          markOpenHeroReady(session.openNonce);
        }}
        onClose={handleCloseFromHeader}
        onSelectListing={pushListingInSession}
        transitionOpenness={transitionOpenness}
        dismissProgress={dismissProgress}
        cardPhotoInnerHeight={cardPhotoInnerHeightSV}
        cardMetadataGhost={
          <CardMetadataGhost
            listing={session.listing}
            cardWidth={session.cardWidthPx ?? Math.max(200, width - 32)}
            cardBodyHeight={session.cardBodyHeightPx ?? 143}
            winWidth={width}
          />
        }
        cardPhotoTopChrome={
          <CardPhotoTopChromeGhost
            listing={session.listing}
            cardWidth={session.cardWidthPx ?? Math.max(200, width - 32)}
            photoWidth={
              session.cardPhotoWidthPx ??
              session.cardWidthPx ??
              Math.max(200, width - 32)
            }
            insetTop={session.cardPhotoInsetTop ?? 0}
            winWidth={width}
          />
        }
        cardPhotoBottomChrome={
          <CardPhotoBottomChromeGhost
            listing={session.listing}
            scopeKey={session.scopeKey}
            cardWidth={session.cardWidthPx ?? Math.max(200, width - 32)}
            photoWidth={
              session.cardPhotoWidthPx ??
              session.cardWidthPx ??
              Math.max(200, width - 32)
            }
            winWidth={width}
          />
        }
        detailScrollYSV={detailScrollYSV}
        scrollGesture={Platform.OS !== "web" ? nativeScrollGesture : undefined}
        scrollViewNodeRef={(node) => {
          scrollNodeRef.current = node;
        }}
      />

      {/* iOS / mobile left-edge swipe back target */}
      <GestureDetector gesture={leftEdgeSwipeGesture}>
        <View
          testID="mobile-listing-edge-swipe"
          style={[
            styles.leftEdgeSwipeZone,
            { top: insets.top + 56 },
            Platform.OS === "web" ? ({ touchAction: "pan-y" } as object) : null,
          ]}
        />
      </GestureDetector>
    </View>
  ) : null;

  const overlayFrameStyle =
    Platform.OS !== "web" && !stageSize ? StyleSheet.absoluteFill : { width, height };

  return (
    <View
      style={[styles.stage, session ? styles.stageActive : null]}
      onLayout={handleStageLayout}
    >
      <Animated.View
        style={[
          styles.feedContainer,
          session ? styles.feedClip : null,
          feedRecedeStyle,
        ]}
      >
        {children}
        {session ? (
          <Animated.View
            pointerEvents="none"
            testID="mobile-listing-backdrop-scrim"
            style={[StyleSheet.absoluteFill, styles.scrim, scrimStyle]}
          />
        ) : null}
      </Animated.View>

      {session ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.overlayLayer,
            Platform.OS === "web" ? (styles.overlayLayerWeb as object) : null,
          ]}
        >
          <Animated.View
            style={[
              styles.outerClip,
              overlayFrameStyle,
              outerClipStyle,
            ]}
          >
            <Animated.View
              style={[
                styles.innerFrame,
                overlayFrameStyle,
                innerUnstretchStyle,
              ]}
            >
              {Platform.OS !== "web" ? (
                <GestureDetector gesture={dismissPanGesture}>
                  <View style={styles.fill}>{detailContent}</View>
                </GestureDetector>
              ) : (
                detailContent
              )}
              {(() => {
                const cw = session.cardWidthPx ?? Math.max(200, width - 32);
                const ch = session.cardHeightPx ?? 360;
                const invS = cw > 40 ? width / cw : 1;
                return (
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.innerCardBorderRing,
                      {
                        width: cw,
                        height: ch,
                        transform: [
                          { translateY: (ch * (invS - 1)) / 2 },
                          { scale: invS },
                        ],
                      },
                      cardBorderOverlayStyle,
                    ]}
                  />
                );
              })()}
            </Animated.View>
          </Animated.View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    width: "100%",
    backgroundColor: Studently.color.bg,
    ...(Platform.OS === "web"
      ? ({
          minHeight: "100dvh",
        } as object)
      : null),
  },
  stageActive: {
    backgroundColor: "#000000",
  },
  feedContainer: {
    flex: 1,
    backgroundColor: Studently.color.bg,
  },
  feedClip: {
    overflow: "hidden",
  },
  scrim: {
    backgroundColor: "#000000",
    zIndex: 90,
  },
  overlayLayer: {
    ...StyleSheet.absoluteFill,
    zIndex: 250,
  },
  overlayLayerWeb: {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 250,
  } as Record<string, unknown>,
  outerClip: {
    position: "absolute",
    left: 0,
    top: 0,
    overflow: "hidden",
    backgroundColor: "transparent",
  },
  innerFrame: {
    position: "absolute",
    left: 0,
    top: 0,
    backgroundColor: "transparent",
  },
  innerCardBorderRing: {
    position: "absolute",
    top: 0,
    alignSelf: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: CARD_CORNER_RADIUS,
    zIndex: 60,
  },
  fill: {
    flex: 1,
  },
  leftEdgeSwipeZone: {
    position: "absolute",
    left: 0,
    bottom: 0,
    width: 26,
    zIndex: 45,
  },
  ghostHeartBar: {
    height: 64,
    alignSelf: "center",
    position: "relative",
  },
  ghostHeartWrap: {
    position: "absolute",
    top: 12,
    right: 12,
  },
  ghostHeartBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  ghostPhotoBottomFill: {
    height: 64,
    alignSelf: "center",
    position: "relative",
  },
  ghostDotsRow: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  ghostDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    ...studentlyShadow({ color: "#000000", y: 1, blur: 2, opacity: 0.35, elevation: 2 }),
  },
  ghostDotActive: {
    width: 18,
    backgroundColor: "#FFFFFF",
  },
  ghostMapThumb: {
    position: "absolute",
    right: 12,
    bottom: 12,
    zIndex: 10,
  },
  ghostBodyBackdrop: {
    width: "100%",
    backgroundColor: "transparent",
    alignItems: "center",
  },
  ghostBody: {
    paddingTop: 10,
    paddingBottom: 12,
    paddingHorizontal: 13,
    gap: 6,
    backgroundColor: "#FFFFFF",
    borderBottomLeftRadius: CARD_CORNER_RADIUS,
    borderBottomRightRadius: CARD_CORNER_RADIUS,
    overflow: "hidden",
  },
  ghostHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
    minHeight: 38,
  },
  ghostHeaderLeft: {
    flex: 1,
    minWidth: 0,
    gap: 1,
    paddingRight: 4,
  },
  ghostTitle: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 16,
    lineHeight: 21,
    color: Studently.color.ink,
    letterSpacing: -0.15,
  },
  ghostMeta: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    lineHeight: 16,
    color: Studently.color.inkMuted,
  },
  ghostPriceCol: {
    alignItems: "flex-end",
    flexShrink: 0,
    paddingTop: 1,
  },
  ghostFrom: {
    fontFamily: Studently.type.body,
    fontSize: 11,
    lineHeight: 14,
    color: Studently.color.inkFaint,
  },
  ghostPrice: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 17,
    lineHeight: 21,
    color: Studently.color.ink,
    letterSpacing: -0.2,
  },
  ghostPriceUnit: {
    fontFamily: Studently.type.body,
    fontSize: 11,
    color: Studently.color.inkMuted,
  },
  ghostProximitySlot: {
    height: 15,
    justifyContent: "center",
  },
  ghostProximityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  ghostProximityText: {
    flex: 1,
    fontFamily: Studently.type.body,
    fontSize: 11,
    lineHeight: 15,
    color: Studently.color.inkMuted,
  },
  ghostDivider: {
    borderTopWidth: 1,
    borderStyle: "dashed",
    borderColor: "#E2E8F0",
  },
  ghostPillSlotFixed: {
    height: 58,
    minHeight: 58,
    maxHeight: 58,
    overflow: "hidden",
    justifyContent: "center",
    position: "relative",
  },
  ghostBadgeTwoRows: {
    flexDirection: "column",
    alignItems: "flex-start",
    justifyContent: "center",
    gap: 5,
  },
  ghostPillsRow: {
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    gap: 5,
  },
  ghostPillNoShrink: {
    flexShrink: 0,
  },
  ghostScrollFade: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    width: 28,
    pointerEvents: "none",
  },
  ghostPillOverride: {
    paddingVertical: 3,
    paddingHorizontal: 7,
  },
  ghostPillText: {
    fontSize: 11,
  },
});
