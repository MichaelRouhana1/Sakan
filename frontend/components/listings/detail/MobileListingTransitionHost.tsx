import * as Haptics from "expo-haptics";
import { router, usePathname } from "expo-router";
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
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaFrame, useSafeAreaInsets } from "react-native-safe-area-context";
import { ListingPhotoImage } from "@/components/listings/ListingPhotoImage";
import { ListingDetailMobile } from "@/components/listings/detail/ListingDetailMobile";
import { Studently } from "@/constants/theme";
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
  isMobileListingTransitionViewport,
  registerMobileTransitionHost,
  setMobileTransitionOverlayOpen,
  useMobileTransitionHostRequests,
  type CardAnchor,
  type CardRect,
  type RegisteredCardAnchor,
} from "@/features/listings/mobileListingTransitionStore";
import { mobileHeroHeight, SEARCH_PHOTO_ASPECT } from "@/lib/listingPhotoFrames";
import { queryClient } from "@/lib/queryClient";
import { useReducedMotion } from "@/lib/useReducedMotion";
import type { Listing } from "@/types/listing";

// End on an exact frame so a nearly stationary spring tail never delays handoff.
const OPEN_MS = 420;
const CLOSE_MS = 360;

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
  photo: CardRect;
  photoUri?: string;
};

type PendingOpenPayload = {
  nonce: number;
  measured: CardAnchor | null;
  anchorEntry: RegisteredCardAnchor | null;
};

function lightHaptic(reduced: boolean) {
  if (reduced || Platform.OS === "web") return;
  try {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  } catch {
    // Ignore unsupported devices.
  }
}

// Clip a fixed-size bitmap with two opposing translations. The inner scale
// reproduces contentFit="cover" for every intermediate crop without resizing
// the image or laying out the ScrollView on each frame.
function TransitionPhoto({
  uri, width, startHeight, galleryHeight, openness, onReady,
}: {
  uri: string;
  width: number;
  startHeight: number;
  galleryHeight: number;
  openness: SharedValue<number>;
  onReady: () => void;
}) {
  const aspect = useSharedValue(0);
  const maxHeight = Math.max(startHeight, galleryHeight);
  const crop = useDerivedValue(() => {
    const t = Math.min(1, openness.value / 0.42);
    const progress = t * t * (3 - 2 * t);
    const height = startHeight + (galleryHeight - startHeight) * progress;
    // The rounded overview overlaps the bottom 24 points of the gallery.
    const offset = height - 24 * progress - maxHeight;
    const fittedHeight = Math.min(maxHeight, width / (aspect.value || 1));
    const fittedWidth = fittedHeight * (aspect.value || 1);
    return {
      offset,
      center: (height - maxHeight) / 2 - offset,
      scale: Math.max(width / fittedWidth, height / fittedHeight),
    };
  });
  const maskStyle = useAnimatedStyle(() => ({
    opacity: aspect.value > 0
      ? interpolate(openness.value, [0.38, 0.72], [1, 0], Extrapolation.CLAMP)
      : 0,
    transform: [{ translateY: crop.value.offset }],
  }));
  const imageStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: crop.value.center }, { scale: crop.value.scale }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.flightPhoto, { height: maxHeight }, maskStyle]}
    >
      <Animated.View style={[styles.fill, imageStyle]}>
        <ListingPhotoImage
          uri={uri}
          contentFit="contain"
          style={StyleSheet.absoluteFill}
          cachePolicy="memory-disk"
          transition={0}
          accessible={false}
          onLoad={({ source }) => {
            if (source.width > 0 && source.height > 0) {
              aspect.value = source.width / source.height;
            }
            onReady();
          }}
          onError={onReady}
        />
      </Animated.View>
    </Animated.View>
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

  const fromRect = useSharedValue<CardRect>({ x: 0, y: 0, width, height });
  const targetPhoto = useSharedValue<CardRect | null>(null);
  const closeStartDrag = useSharedValue(0);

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
    topInsetSV.value = insets.top;
    reducedSV.value = reducedMotion ? 1 : 0;
  }, [width, height, insets.top, reducedMotion, winW, winH, topInsetSV, reducedSV]);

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
      setMobileTransitionOverlayOpen(false);
      clearPendingMobileListingRequests();
    };
  }, [cancelBelowFoldLoad]);

  // Desktop resize handoff: if mobile web resizes >= 900px while a listing is open,
  // hand cleanly over to the desktop listing route.
  useEffect(() => {
    if (Platform.OS !== "web" || isMobile || !sessionRef.current) return;
    const activeId = sessionRef.current.listing.id;
    closingRef.current = false;
    closingSV.value = 0;
    overlayVisibleSV.value = 0;
    phaseSV.value = PHASE_IDLE;
    backdropSV.value = 0;
    setDeferBelowFold(false);
    setSession(null);
    router.push(`/(renter)/listing/${activeId}` as never);
  }, [isMobile, backdropSV, closingSV, overlayVisibleSV, phaseSV]);

  const dismissProgress = useDerivedValue(() => {
    const phase = phaseSV.value;
    if (phase === PHASE_CLOSING_CARD || phase === PHASE_CLOSING_FALLBACK) {
      // Keep the bottom bar tucked away and the corners rounded after release.
      return closeStartDrag.value;
    }
    const dist = Math.max(Math.max(0, dragY.value), Math.abs(dragX.value) * 0.85);
    return Math.min(1, dist / Math.max(1, winH.value * 0.42));
  });

  const effectiveBackdropProgress = useDerivedValue(() => {
    if (phaseSV.value === PHASE_IDLE) return 0;
    if (reducedSV.value > 0.5) return backdropSV.value;
    if (phaseSV.value === PHASE_OPENING || phaseSV.value === PHASE_OPEN) {
      return flightSV.value * (1 - 0.32 * dismissProgress.value);
    }
    return backdropSV.value * (1 - flightSV.value);
  });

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

  const measureCloseTarget = useCallback(async (current: ActiveSession) => {
    if (current.history.length > 1) return null;
    const anchor = findCardAnchor(current.listing.id, current.instanceId, current.scopeKey);
    const live = await anchor?.measure();
    if (!live || anchor?.scopeKey !== current.scopeKey) return null;
    const photo = unprojectRecededRect(live.photoRect, current.photo.width);
    if (photo.y + photo.height <= 0 || photo.y >= height ||
        photo.x + photo.width <= 0 || photo.x >= width) return null;
    return photo;
  }, [height, unprojectRecededRect, width]);

  const refreshCachedCloseTarget = useCallback(async () => {
    const current = sessionRef.current;
    if (!current || closingRef.current) return;
    const photo = await measureCloseTarget(current);
    if (closingRef.current || closingSV.value || sessionRef.current !== current) return;
    targetPhoto.value = photo;
    targetFreshRef.current = true;
  }, [closingSV, measureCloseTarget, targetPhoto]);

  const handleOpenSettledJS = useCallback(
    (openNonce: number) => {
      if (sessionRef.current?.openNonce !== openNonce || closingRef.current || closingSV.value) return;
      // Park low cards only once the sheet covers the feed. An immediate reversal
      // goes back to the original position without chasing a moving scroll target.
      const pending = pendingOpenRef.current;
      if (pending?.nonce === openNonce && pending.measured && pending.anchorEntry && !isDraggingSV.value) {
        const { cardRect, photoRect } = pending.measured;
        const delta = pending.anchorEntry.centerInFeed(cardRect, { animated: false });
        if (Math.abs(delta) > 2) {
          targetPhoto.value = { ...photoRect, y: photoRect.y - delta };
        }
      }
      pendingOpenRef.current = null;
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
        // immediately after the opening animation settles.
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
    [cancelBelowFoldLoad, closingSV, isDraggingSV, refreshCachedCloseTarget, revealBelowFold, targetPhoto],
  );

  const finishCloseUnmount = useCallback(() => {
    cancelBelowFoldLoad();
    if (closeSafetyTimerRef.current) {
      clearTimeout(closeSafetyTimerRef.current);
      closeSafetyTimerRef.current = null;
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
    if (postSettleMeasureTimerRef.current) {
      clearTimeout(postSettleMeasureTimerRef.current);
      postSettleMeasureTimerRef.current = null;
    }
    armCloseSafetyTimer(1100);
  }, [armCloseSafetyTimer, cancelBelowFoldLoad, setStatusBarLight]);

  // All routes (back, swipe down, edge swipe) capture the same in-flight pose.
  // Native gestures call this directly without a JS round trip.
  const currentRect = useDerivedValue<CardRect>(() => {
    const W = winW.value;
    const H = winH.value;
    const phase = phaseSV.value;
    const p = flightSV.value;
    const from = fromRect.value;
    if (phase === PHASE_CLOSING_FALLBACK) {
      return {
        x: from.x + from.width * 0.04 * p,
        y: from.y + 64 * p,
        width: from.width * (1 - 0.08 * p),
        height: from.height * (1 - 0.08 * p),
      };
    }
    const closing = phase === PHASE_CLOSING_CARD;
    const to = closing && targetPhoto.value
      ? targetPhoto.value
      : { x: 0, y: 0, width: W, height: H };
    const t = phase === PHASE_OPEN || phase === PHASE_IDLE ? 1 : p;
    const w = from.width + (to.width - from.width) * t;
    const h = from.height + (to.height - from.height) * t;
    const shrink = closing ? 0 : 0.18 * dismissProgress.value;
    const dx = dragX.value;
    const dy = Math.max(0, dragY.value);
    // Blend the horizontal resistance continuously on diagonal drags.
    const resistance = 0.82 - 0.34 * Math.min(1, dy / 48);
    return {
      x: from.x + (to.x - from.x) * t + w * shrink / 2 + dx * resistance,
      y: from.y + (to.y - from.y) * t + h * shrink / 2 + dy * 0.86,
      width: w * (1 - shrink),
      height: h * (1 - shrink),
    };
  });

  const launchCloseFromPreparedTarget = useCallback(
    (speed: number) => {
      "worklet";
      const start = currentRect.value;
      const open = phaseSV.value === PHASE_OPENING ? flightSV.value : 1;
      const target = targetPhoto.value;
      closeStartOpennessSV.value = open;
      closeStartDrag.value = dismissProgress.value;
      backdropSV.value = effectiveBackdropProgress.value;
      fromRect.value = start;
      dragX.value = 0;
      dragY.value = 0;
      isDraggingSV.value = 0;
      phaseSV.value = target ? PHASE_CLOSING_CARD : PHASE_CLOSING_FALLBACK;
      flightSV.value = 0;
      const speedFactor = Math.min(1, Math.max(0, speed) / 1800);
      const duration = target
        ? CLOSE_MS * Math.max(0.45, Math.sqrt(open)) * (1 - 0.25 * speedFactor)
        : FALLBACK_CLOSE_MS;
      flightSV.value = withTiming(1, {
        duration,
        easing: Easing.bezier(0.26, 0.08 + speedFactor * 0.55, 0.24, 1),
      }, (finished) => {
        if (!finished) return;
        overlayVisibleSV.value = 0;
        runOnJS(finishCloseUnmount)();
      });
    },
    [
      backdropSV, closeStartDrag, closeStartOpennessSV, currentRect, dismissProgress,
      dragX, dragY, effectiveBackdropProgress, finishCloseUnmount, flightSV,
      fromRect, isDraggingSV, overlayVisibleSV, phaseSV, targetPhoto,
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

      if (Platform.OS === "web" || !targetFreshRef.current) {
        const photo = await measureCloseTarget(current);
        if (sessionRef.current !== current) return;
        targetPhoto.value = photo;
      }
      if (Platform.OS === "web") launchCloseFromPreparedTarget(releaseSpeedPxPerSec);
      else runOnUI(launchCloseFromPreparedTarget)(releaseSpeedPxPerSec);
    },
    [
      armCloseSafetyTimer, backdropSV, cancelBelowFoldLoad, closingSV, finishCloseUnmount,
      launchCloseFromPreparedTarget, measureCloseTarget, overlayVisibleSV, reducedMotion,
      setStatusBarLight, targetPhoto,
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

      if (Platform.OS !== "web") {
        if (statusBarTimerRef.current) clearTimeout(statusBarTimerRef.current);
        statusBarTimerRef.current = setTimeout(() => {
          if (!closingRef.current && sessionRef.current?.openNonce === openNonce) {
            setStatusBarLight(true);
          }
        }, 70);
      }
      overlayVisibleSV.value = 1;
      flightSV.value = withTiming(1, {
        duration: OPEN_MS,
        easing: Easing.bezier(0.22, 0.12, 0.2, 1),
      }, (finished) => {
        if (finished && phaseSV.value === PHASE_OPENING) {
          phaseSV.value = PHASE_OPEN;
          runOnJS(handleOpenSettledJS)(openNonce);
        }
      });
    },
    [flightSV, handleOpenSettledJS, overlayVisibleSV, phaseSV, setStatusBarLight],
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
      targetPhoto.value = null;
      targetFreshRef.current = true;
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
    [detailScrollYSV, targetPhoto],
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
    return true;
  }, [detailScrollYSV]);

  useEffect(() => {
    if (session?.history.length === 1 && phaseSV.value === PHASE_OPEN) {
      void refreshCachedCloseTarget();
    }
  }, [session, phaseSV, refreshCachedCloseTarget]);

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

      if (lastHandledOpenNonceRef.current !== req.nonce) return;
      lightHaptic(reducedMotion);
      const fallbackWidth = Math.max(1, width - 32);
      const photo = measured?.photoRect ?? {
        x: 16,
        y: Math.round(height * 0.24),
        width: fallbackWidth,
        height: Math.max(1, Math.round(fallbackWidth / SEARCH_PHOTO_ASPECT)),
      };
      targetPhoto.value = measured ? photo : null;
      targetFreshRef.current = Boolean(measured);
      fromRect.value = photo;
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

      flightSV.value = reducedMotion ? 1 : 0;
      backdropSV.value = 0;
      overlayVisibleSV.value = reducedMotion ? 1 : 0;
      phaseSV.value = reducedMotion ? PHASE_OPEN : PHASE_OPENING;
      setStatusBarLight(false);
      setDeferBelowFold(!reducedMotion);
      setSession({
        openNonce: req.nonce,
        listing: req.listing,
        history: [req.listing],
        instanceId: resolvedInstanceId,
        scopeKey,
        photo,
        photoUri: measured?.photoUri,
      });

      if (reducedMotion) {
        backdropSV.value = withTiming(1, {
          duration: REDUCED_OPEN_MS,
          easing: Easing.out(Easing.quad),
        });
        return;
      }

      pendingOpenRef.current = { nonce: req.nonce, measured, anchorEntry };
      openReadyFlagsRef.current = {
        nonce: req.nonce,
        layout: false,
        hero: !measured?.photoUri,
      };
      // A slow or failed decode must never hold up the tap.
      if (openReadyFallbackTimerRef.current) clearTimeout(openReadyFallbackTimerRef.current);
      openReadyFallbackTimerRef.current = setTimeout(() => {
        startOpenFlight(req.nonce);
      }, Platform.OS === "web" ? 48 : 80);
    })();
  }, [
    requests.open, hostId, isMobile, reducedMotion, width, height, backdropSV, closingSV,
    detailScrollYSV, dragX, dragY, flightSV, fromRect, isDraggingSV, overlayVisibleSV,
    panEngagedSV, panIgnoreHeaderSV, phaseSV, pushListingInSession, setStatusBarLight,
    startOpenFlight, targetPhoto,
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
      if (!engaged || closingRef.current) return;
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

          closingSV.value = 1;
          launchCloseFromPreparedTarget(e.velocityY);
          runOnJS(markNativeSwipeClosingJS)();
        }),
    [
      closingSV, detailScrollYSV, dragX, dragY, flightSV, isDraggingSV,
      launchCloseFromPreparedTarget, markNativeSwipeClosingJS, nativeScrollGesture,
      panEngagedSV, panIgnoreHeaderSV, panOriginX, panOriginY, phaseSV,
      reducedSV, topInsetSV, winH,
    ],
  );

  const leftEdgeSwipeGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX(12)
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
          launchCloseFromPreparedTarget(e.velocityX);
          runOnJS(markNativeSwipeClosingJS)();
        }),
    [
      closingSV, dragX, dragY, isDraggingSV, launchCloseFromPreparedTarget,
      markNativeSwipeClosingJS, phaseSV, reducedSV, triggerReducedCloseJS,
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

  const outerClipStyle = useAnimatedStyle(() => {
    const W = Math.max(1, winW.value);
    const H = Math.max(1, winH.value);
    const reduced = reducedSV.value > 0.5;
    const rect = currentRect.value;
    const open = transitionOpenness.value;
    const dragRadius = SCREEN_FLIGHT_RADIUS * Math.min(1, dismissProgress.value * 10);
    const radius = interpolate(
      open,
      [0, 0.45, 0.8, 1],
      [CARD_CORNER_RADIUS, SCREEN_FLIGHT_RADIUS, SCREEN_FLIGHT_RADIUS, dragRadius],
      Extrapolation.CLAMP,
    );
    const fade = phaseSV.value === PHASE_CLOSING_FALLBACK
      ? 1 - flightSV.value
      : interpolate(open, [0, 0.036], [0, 1], Extrapolation.CLAMP);
    return {
      opacity: overlayVisibleSV.value * (reduced ? backdropSV.value : fade),
      borderRadius: reduced ? 0 : radius,
      transform: [
        { translateX: reduced ? 0 : rect.x + (rect.width - W) / 2 },
        { translateY: reduced ? 0 : rect.y + (rect.height - H) / 2 },
        { scaleX: reduced ? 1 : rect.width / W },
        { scaleY: reduced ? 1 : rect.height / H },
      ],
    };
  });

  const innerUnstretchStyle = useAnimatedStyle(() => {
    const rect = currentRect.value;
    const sy = reducedSV.value > 0.5 ? 1 :
      (rect.width * winH.value) / Math.max(1, rect.height * winW.value);
    return {
      transform: [{ translateY: (winH.value / 2) * (sy - 1) }, { scaleY: sy }],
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
        onClose={handleCloseFromHeader}
        onSelectListing={pushListingInSession}
        transitionOpenness={transitionOpenness}
        dismissProgress={dismissProgress}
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
              {!reducedMotion && session.photoUri ? (
                <TransitionPhoto
                  key={session.openNonce}
                  uri={session.photoUri}
                  width={width}
                  startHeight={width * session.photo.height / session.photo.width}
                  galleryHeight={mobileHeroHeight(height)}
                  openness={transitionOpenness}
                  onReady={() => markOpenHeroReady(session.openNonce)}
                />
              ) : null}
            </Animated.View>
          </Animated.View>
        </View>
      ) : null}
    </View>
  );
}

// Keep the two counter-scaled layers and the feed on the compositor during
// the transition. Otherwise mobile web re-rasterizes the scrolling content.
const movingLayer = Platform.OS === "web" ? { willChange: "transform" } as object : {};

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
    ...movingLayer,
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
    ...movingLayer,
    position: "absolute",
    left: 0,
    top: 0,
    overflow: "hidden",
    backgroundColor: "transparent",
  },
  innerFrame: {
    ...movingLayer,
    position: "absolute",
    left: 0,
    top: 0,
    backgroundColor: "transparent",
  },
  flightPhoto: {
    overflow: "hidden",
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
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
});
