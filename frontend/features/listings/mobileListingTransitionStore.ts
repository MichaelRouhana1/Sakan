import { useCallback, useEffect, useId, useRef, useSyncExternalStore } from "react";
import { Platform, type FlatList, type NativeScrollEvent, type NativeSyntheticEvent, type View } from "react-native";
import { DETAIL_MOBILE_BREAKPOINT } from "@/lib/listingPhotoFrames";
import { queryClient } from "@/lib/queryClient";
import { listingKeys } from "@/features/listings/keys";
import {
  createMobileListingTransitionQueue,
  type TransitionCloseRequest,
  type TransitionOpenRequest,
} from "@/features/listings/mobileListingTransitionQueue";
import type { Listing } from "@/types/listing";

export type CardRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type CardAnchor = {
  cardRect: CardRect;
  photoRect: CardRect;
  photoUri?: string;
};

export type RegisteredCardAnchor = {
  instanceId: string;
  listingId: string;
  scopeKey: string;
  measure: () => Promise<CardAnchor | null>;
  centerInFeed: (cardRect: CardRect, opts: { animated: boolean }) => number;
};

export type RegisteredFeedScroller = {
  scopeKey: string;
  centerCardRect: (cardRect: CardRect, opts: { animated: boolean }) => number;
};

type OpenRequest = TransitionOpenRequest<Listing>;
type CloseRequest = TransitionCloseRequest;

/**
 * Mobile transition runs on iOS, Android, and mobile web (< 900px).
 * Desktop web (>= 900px) keeps its existing navigation and layout untouched.
 */
export function isMobileListingTransitionViewport(width: number): boolean {
  if (Platform.OS !== "web") return true;
  const resolved =
    width > 0
      ? width
      : typeof window !== "undefined"
        ? window.innerWidth
        : DETAIL_MOBILE_BREAKPOINT;
  return resolved > 0 && resolved < DETAIL_MOBILE_BREAKPOINT;
}

function isValidRect(rect: Partial<CardRect> | null | undefined): rect is CardRect {
  if (!rect) return false;
  const { x, y, width, height } = rect;
  return (
    typeof x === "number" &&
    typeof y === "number" &&
    typeof width === "number" &&
    typeof height === "number" &&
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    width > 4 &&
    height > 4
  );
}

export function measureNodeRect(rawNode: unknown): Promise<CardRect | null> {
  if (!rawNode) return Promise.resolve(null);
  const node =
    typeof (rawNode as { getNode?: () => unknown }).getNode === "function"
      ? (rawNode as { getNode: () => unknown }).getNode()
      : rawNode;
  if (!node) return Promise.resolve(null);

  if (Platform.OS === "web" && typeof window !== "undefined") {
    const el = node as { getBoundingClientRect?: () => DOMRect };
    if (typeof el.getBoundingClientRect === "function") {
      const r = el.getBoundingClientRect();
      const rect = { x: r.left, y: r.top, width: r.width, height: r.height };
      return Promise.resolve(isValidRect(rect) ? rect : null);
    }
  }

  const nativeNode = node as {
    measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
    measure?: (
      cb: (
        x: number,
        y: number,
        w: number,
        h: number,
        pageX: number,
        pageY: number,
      ) => void,
    ) => void;
  };
  const useAndroidMeasure =
    Platform.OS === "android" && typeof nativeNode.measure === "function";
  if (!useAndroidMeasure && typeof nativeNode.measureInWindow !== "function") {
    return Promise.resolve(null);
  }

  return new Promise<CardRect | null>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, 48);

    const finish = (x: number, y: number, width: number, height: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const rect = { x, y, width, height };
      resolve(isValidRect(rect) ? rect : null);
    };

    try {
      if (useAndroidMeasure) {
        // On Android Fabric, measureInWindow subtracts viewportOffset (-insets.top
        // when isEdgeToEdgeFeatureFlagOn is false, e.g. Expo Go), shifting rects
        // ~54dp above the real card inside MobileListingTransitionHost's stage.
        // measure() returns pageX/pageY relative to ReactSurfaceView without that offset.
        nativeNode.measure!((_x, _y, width, height, pageX, pageY) => {
          finish(pageX, pageY, width, height);
        });
      } else {
        nativeNode.measureInWindow!(finish);
      }
    } catch {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(null);
      }
    }
  });
}

/**
 * Scrolls the nearest mobile web scroll container (`#studently-web-shell` or
 * `document.scrollingElement`) so the tapped card's vertical center lands at
 * the midpoint of the visible feed area, clamped to `[0, maxScroll]`.
 * Returns the actual vertical scroll delta in pixels.
 */
export function centerCardInWebScroller(
  node: unknown,
  cardRect: CardRect,
  opts: { animated: boolean },
): number {
  if (Platform.OS !== "web" || typeof window === "undefined" || typeof document === "undefined") {
    return 0;
  }

  let scroller: HTMLElement | null = null;
  let cur = (node instanceof HTMLElement ? node.parentElement : null) as HTMLElement | null;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    const oy = style.overflowY;
    if ((oy === "auto" || oy === "scroll") && cur.scrollHeight > cur.clientHeight + 2) {
      scroller = cur;
      break;
    }
    cur = cur.parentElement;
  }
  if (!scroller) {
    const shell = document.getElementById("studently-web-shell");
    if (shell && shell.scrollHeight > shell.clientHeight + 2) {
      scroller = shell;
    }
  }

  const winH = window.innerHeight || 844;
  let visibleTop = 0;

  const topHeader = document.querySelector('[data-testid="search-page-header"]');
  if (topHeader) {
    const hr = topHeader.getBoundingClientRect();
    if (hr.bottom > 0 && hr.top <= 4) {
      visibleTop = Math.max(visibleTop, hr.bottom);
    }
  }
  // Account for sticky filter bar directly beneath top nav on `/search`.
  const stickyCandidates = scroller
    ? scroller.querySelectorAll("div")
    : document.querySelectorAll("div");
  for (let i = 0; i < Math.min(stickyCandidates.length, 40); i++) {
    const el = stickyCandidates[i]!;
    const st = window.getComputedStyle(el);
    if (st.position === "sticky") {
      const r = el.getBoundingClientRect();
      if (r.top >= 0 && r.bottom > visibleTop && r.bottom < winH * 0.32) {
        visibleTop = r.bottom;
      }
    }
  }

  const visibleBottom = winH;
  const visibleSpan = Math.max(1, visibleBottom - visibleTop);
  const visibleCenterY = (visibleTop + visibleBottom) / 2;
  const cardBottom = cardRect.y + cardRect.height;
  const cardCenterY = cardRect.y + cardRect.height / 2;
  const needsRecenter =
    cardBottom > visibleBottom - 36 ||
    cardRect.y < visibleTop + 8 ||
    cardCenterY > visibleTop + visibleSpan * 0.68;
  if (!needsRecenter) return 0;
  const rawDelta = cardCenterY - visibleCenterY;

  if (scroller) {
    const currentScroll = scroller.scrollTop;
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    const targetScroll = Math.max(0, Math.min(maxScroll, currentScroll + rawDelta));
    const actualDelta = targetScroll - currentScroll;
    if (Math.abs(actualDelta) > 2) {
      scroller.scrollTo({
        top: targetScroll,
        behavior: opts.animated ? "smooth" : "auto",
      });
    }
    return actualDelta;
  }

  const docScroller = document.scrollingElement as HTMLElement | null;
  const currentWinY = window.scrollY || docScroller?.scrollTop || 0;
  const totalH = docScroller?.scrollHeight ?? document.documentElement.scrollHeight;
  const maxWinScroll = Math.max(0, totalH - winH);
  const targetWinScroll = Math.max(0, Math.min(maxWinScroll, currentWinY + rawDelta));
  const actualWinDelta = targetWinScroll - currentWinY;
  if (Math.abs(actualWinDelta) > 2) {
    window.scrollTo({
      top: targetWinScroll,
      behavior: opts.animated ? "smooth" : "auto",
    });
  }
  return actualWinDelta;
}

// ── Singleton Store ──────────────────────────────────────────────────

const cardAnchors = new Map<string, RegisteredCardAnchor>();
const feedScrollers = new Map<string, RegisteredFeedScroller>();
const transitionQueue = createMobileListingTransitionQueue<Listing>();
const overlayListeners = new Set<() => void>();

function emitOverlayChange() {
  for (const fn of overlayListeners) fn();
}

export function registerMobileTransitionHost(hostId: string): () => void {
  return transitionQueue.registerHost(hostId);
}

export function isActiveMobileTransitionHost(hostId: string): boolean {
  return transitionQueue.isActiveHost(hostId);
}

export function setMobileTransitionHostMounted(mounted: boolean) {
  transitionQueue.setLegacyMounted(mounted);
}

export function isMobileTransitionHostMounted(): boolean {
  return transitionQueue.isMounted();
}

export function registerCardAnchor(entry: RegisteredCardAnchor): () => void {
  cardAnchors.set(entry.instanceId, entry);
  return () => {
    const cur = cardAnchors.get(entry.instanceId);
    if (cur === entry) {
      cardAnchors.delete(entry.instanceId);
    }
  };
}

export function findCardAnchor(
  listingId: string,
  instanceId?: string,
  scopeKey?: string,
): RegisteredCardAnchor | null {
  if (instanceId) {
    const exact = cardAnchors.get(instanceId);
    if (exact && exact.listingId === listingId) return exact;
  }
  let fallback: RegisteredCardAnchor | null = null;
  for (const entry of cardAnchors.values()) {
    if (entry.listingId !== listingId) continue;
    if (scopeKey && entry.scopeKey === scopeKey) return entry;
    fallback = entry;
  }
  return fallback;
}

export function registerFeedScroller(scroller: RegisteredFeedScroller): () => void {
  feedScrollers.set(scroller.scopeKey, scroller);
  return () => {
    const cur = feedScrollers.get(scroller.scopeKey);
    if (cur === scroller) {
      feedScrollers.delete(scroller.scopeKey);
    }
  };
}

export function getFeedScroller(scopeKey: string): RegisteredFeedScroller | null {
  return feedScrollers.get(scopeKey) ?? null;
}

let transitionOverlayOpen = false;
export function setMobileTransitionOverlayOpen(open: boolean) {
  if (transitionOverlayOpen === open) return;
  transitionOverlayOpen = open;
  emitOverlayChange();
}

export function useIsMobileTransitionOverlayOpen(): boolean {
  const subscribe = useCallback((onStoreChange: () => void) => {
    overlayListeners.add(onStoreChange);
    return () => {
      overlayListeners.delete(onStoreChange);
    };
  }, []);
  return useSyncExternalStore(
    subscribe,
    () => transitionOverlayOpen,
    () => false,
  );
}

/**
 * Triggers the mobile shared-card open transition if the host is mounted.
 * Returns `true` when handled by the mobile transition host, or `false` so
 * callers can fall back to standard router navigation.
 */
export function openMobileListingTransition(
  listing: Listing,
  opts?: { instanceId?: string; scopeKey?: string },
): boolean {
  if (!isMobileTransitionHostMounted()) return false;

  // Prime React Query cache with card listing data if no detail record is cached yet
  // so Frame 0 renders the hero photo and title immediately without a loading flash.
  const detailKey = listingKeys.detail(listing.id);
  if (!queryClient.getQueryData(detailKey)) {
    queryClient.setQueryData(detailKey, listing);
  }

  return transitionQueue.enqueueOpen(listing, opts) !== null;
}

export function requestCloseMobileListingTransition(
  reason: CloseRequest["reason"] = "back",
) {
  transitionQueue.enqueueClose(reason);
}

export function consumeMobileListingOpenRequest(
  hostId: string,
  nonce: number,
): OpenRequest | null {
  return transitionQueue.consumeOpen(hostId, nonce);
}

export function consumeMobileListingCloseRequest(
  hostId: string,
  nonce: number,
): CloseRequest | null {
  return transitionQueue.consumeClose(hostId, nonce);
}

export function clearPendingMobileListingRequests() {
  transitionQueue.clearPending();
}

export function useMobileTransitionHostRequests() {
  const subscribe = useCallback((cb: () => void) => {
    return transitionQueue.subscribe(cb);
  }, []);

  const snapshotRef = useRef<{
    open: OpenRequest | null;
    close: CloseRequest | null;
  }>({ open: transitionQueue.getOpen(), close: transitionQueue.getClose() });

  const getSnapshot = useCallback(() => {
    const nextOpen = transitionQueue.getOpen();
    const nextClose = transitionQueue.getClose();
    if (
      snapshotRef.current.open !== nextOpen ||
      snapshotRef.current.close !== nextClose
    ) {
      snapshotRef.current = {
        open: nextOpen,
        close: nextClose,
      };
    }
    return snapshotRef.current;
  }, []);

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * Keep the real card under the expanding photo, including its badges and text.
 */
export function useMobileCardTransitionAnchor({
  listing,
  enabled,
  scopeKey,
  cardRef,
  mediaRef,
}: {
  listing: Listing;
  enabled: boolean;
  scopeKey: string;
  cardRef: React.RefObject<unknown>;
  mediaRef: React.RefObject<unknown>;
}) {
  const rawId = useId();
  const instanceId = `mcard-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const photoUri = useRef<string | undefined>(undefined);
  const onPhotoChange = useCallback((uri?: string) => {
    photoUri.current = uri;
  }, []);

  useEffect(() => {
    if (!enabled) return;
    return registerCardAnchor({
      instanceId,
      listingId: listing.id,
      scopeKey,
      measure: async () => {
        const [cardRect, photoRect] = await Promise.all([
          measureNodeRect(cardRef.current),
          measureNodeRect(mediaRef.current),
        ]);
        if (!cardRect && !photoRect) return null;
        const resolvedCard = cardRect ?? photoRect!;
        const resolvedPhoto = photoRect ?? cardRect!;
        return {
          cardRect: resolvedCard,
          photoRect: resolvedPhoto,
          photoUri: photoUri.current,
        };
      },
      centerInFeed: (cardRect, opts) => {
        if (Platform.OS === "web") {
          return centerCardInWebScroller(cardRef.current, cardRect, opts);
        }
        const scroller = getFeedScroller(scopeKey);
        if (!scroller) return 0;
        return scroller.centerCardRect(cardRect, opts);
      },
    });
  }, [enabled, instanceId, listing.id, scopeKey, cardRef, mediaRef]);

  const openWithTransition = useCallback(() => {
    if (!enabled) return false;
    return openMobileListingTransition(listing, { instanceId, scopeKey });
  }, [enabled, listing, instanceId, scopeKey]);

  return {
    instanceId,
    onPhotoChange,
    openWithTransition,
  };
}

/**
 * Connects a virtualized native `FlatList` feed to the mobile listing transition
 * store so opening a low card smoothly scrolls that card toward the vertical
 * center of the visible feed viewport (matching the reference return position).
 */
export function useRegisterMobileFeedScroller({
  scopeKey,
  listRef,
  bottomObstruction = 72,
  getCurrentScrollOffset,
}: {
  scopeKey: string;
  listRef: React.RefObject<FlatList<any> | null>;
  bottomObstruction?: number;
  getCurrentScrollOffset?: () => number;
}) {
  const stageRef = useRef<View>(null);
  const offsetYRef = useRef(0);
  const contentHeightRef = useRef(0);
  const viewportHeightRef = useRef(0);
  const stageWindowYRef = useRef(0);
  const getOffsetRef = useRef(getCurrentScrollOffset);
  getOffsetRef.current = getCurrentScrollOffset;

  const refreshStageWindowY = useCallback(() => {
    void measureNodeRect(stageRef.current).then((rect) => {
      if (rect) {
        stageWindowYRef.current = rect.y;
        viewportHeightRef.current = rect.height;
      }
    });
  }, []);

  useEffect(() => {
    return registerFeedScroller({
      scopeKey,
      centerCardRect: (cardRect, { animated }) => {
        const viewportH = viewportHeightRef.current;
        const contentH = contentHeightRef.current;
        if (viewportH <= 0 || contentH <= viewportH) return 0;

        const visibleTop = stageWindowYRef.current;
        const visibleBottom = Math.max(
          visibleTop + 120,
          visibleTop + viewportH - bottomObstruction,
        );
        const visibleSpan = Math.max(1, visibleBottom - visibleTop);
        const visibleCenterY = (visibleTop + visibleBottom) / 2;
        const cardBottom = cardRect.y + cardRect.height;
        const cardCenterY = cardRect.y + cardRect.height / 2;
        const needsRecenter =
          cardBottom > visibleBottom - 36 ||
          cardRect.y < visibleTop + 8 ||
          cardCenterY > visibleTop + visibleSpan * 0.68;
        if (!needsRecenter) return 0;
        const rawDelta = cardCenterY - visibleCenterY;

        const currentOffset = getOffsetRef.current
          ? getOffsetRef.current()
          : offsetYRef.current;
        const maxOffset = Math.max(0, contentH - viewportH);
        const targetOffset = Math.max(
          0,
          Math.min(maxOffset, currentOffset + rawDelta),
        );
        const actualDelta = targetOffset - currentOffset;

        if (Math.abs(actualDelta) > 2) {
          offsetYRef.current = targetOffset;
          listRef.current?.scrollToOffset({
            offset: targetOffset,
            animated,
          });
        }
        return actualDelta;
      },
    });
  }, [scopeKey, listRef, bottomObstruction]);

  const onFeedScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      offsetYRef.current = e.nativeEvent.contentOffset.y;
    },
    [],
  );

  const onFeedContentSizeChange = useCallback((_w: number, h: number) => {
    contentHeightRef.current = h;
  }, []);

  const onStageLayout = useCallback(
    (e: { nativeEvent: { layout: { height: number } } }) => {
      viewportHeightRef.current = e.nativeEvent.layout.height;
      refreshStageWindowY();
    },
    [refreshStageWindowY],
  );

  return {
    stageRef,
    onFeedScroll,
    onFeedContentSizeChange,
    onStageLayout,
  };
}
