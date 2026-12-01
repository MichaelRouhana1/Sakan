import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { Image as ExpoImage } from "expo-image";
import { SharedPhotoGallery } from "./SharedPhotoGallery";
import { PlaceListingIntro } from "./PlaceDetailSections";
import { detailLabels } from "@/lib/listingDetailOwnership";
import { placeExtras } from "@/lib/listingDetailDisplay";
import { mobileHeroHeight } from "@/lib/listingPhotoFrames";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { WhatsAppInquirySheet } from "@/components/listings/detail/WhatsAppInquirySheet";
import { useWhatsAppInquiry } from "@/features/listings/useWhatsAppInquiry";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Animated as RNAnimated,
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Reanimated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LButton } from "@/components/lister/Button";
import { ListerScreen } from "@/components/lister/Screen";
import { LText } from "@/components/lister/Typography";
import { ListingDetailAbout } from "@/components/listings/detail/ListingDetailAbout";
import {
  ListingDetailAmenities,
  listingAmenityLabels,
} from "@/components/listings/detail/ListingDetailAmenities";
import { ListingDetailBottomBar } from "@/components/listings/detail/ListingDetailBottomBar";
import {
  ListingDetailGallery,
  type GalleryMode,
} from "@/components/listings/detail/ListingDetailGallery";
import { ListingDetailHouseRules } from "@/components/listings/detail/ListingDetailHouseRules";
import { ListingDetailMapSection } from "@/components/listings/detail/ListingDetailMapSection";
import {
  ListingDetailMobileHeader,
  MOBILE_DETAIL_HEADER_ROW_HEIGHT,
} from "@/components/listings/detail/ListingDetailMobileHeader";
import { ListingDetailDiscoverySection } from "@/components/listings/detail/ListingDetailDiscoverySection";
import { useListingDetailDiscovery } from "@/components/listings/detail/useListingDetailDiscovery";
import { ListingDetailNearbyRail } from "@/components/listings/detail/ListingDetailNearbyRail";
import { ListingDetailOverview } from "@/components/listings/detail/ListingDetailOverview";
import { ListingDetailRooms } from "@/components/listings/detail/ListingDetailRooms";
import {
  ListingDetailSectionTabs,
  type DetailSectionId,
  type DetailSectionTab,
} from "@/components/listings/detail/ListingDetailSectionTabs";
import { ListingDetailUnitSpecs } from "@/components/listings/detail/ListingDetailUnitSpecs";
import { OtherPlaceUnits } from "@/components/listings/detail/OtherPlaceUnits";
import { ReportListingSheet } from "@/components/listings/ReportListingSheet";
import { ConnectionErrorState } from "@/components/network/ConnectionErrorState";
import { ListingDetailSkeleton } from "@/components/network/SkeletonPulse";
import { Studently } from "@/constants/theme";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { useListing } from "@/features/listings/useListing";
import { useConnectionLoadState } from "@/features/network/useConnectionLoadState";
import { useNearbyListings } from "@/features/listings/useNearbyListings";
import { useRecordListingView } from "@/features/listings/useRecordListingView";
import { useRecordRecentlyViewed } from "@/features/listings/useRecentlyViewedListings";
import { useIsReported } from "@/features/reports/useReportListing";
import {
  useIsSaved,
  useToggleSaved,
} from "@/features/saved/useSavedListings";
import { safeBack } from "@/lib/safeBack";
import { scrollToListingSection } from "@/lib/scrollToListingSection";
import type { Listing } from "@/types/listing";

/** When listing APIs expose poster phone, pass it here. */
function listingWhatsApp(listing: {
  whatsappNumber?: string | null;
}): string | null {
  return listing.whatsappNumber || null;
}

type Props = {
  listingId?: string;
  onClose?: () => void;
  /** Intercepts taps on Other units / Nearby / Similar cards (e.g. overlay or map modal history). */
  onSelectListing?: (listing: Listing) => void;
  /** Pre-populated listing from the tapped card so Frame 0 renders hero + overview immediately. */
  initialListing?: Listing;
  /** True when hosted inside MobileListingTransitionHost. */
  inTransitionSheet?: boolean;
  /** 0 = card pose, 1 = full open detail pose. Drives transform + opacity only. */
  transitionOpenness?: SharedValue<number>;
  /** 0..1 interactive swipe drag progress so the sticky bottom bar tucks away cleanly. */
  dismissProgress?: SharedValue<number>;
  /** Card photo height mapped into inner coordinates (photoH / sx) for 0px crop jump. */
  cardPhotoInnerHeight?: SharedValue<number>;
  /** Card metadata ghost rendered over the body header slot at openness -> 0. */
  cardMetadataGhost?: ReactNode;
  /** Top photo overlays (e.g. card heart button) attached to the moving hero at openness -> 0. */
  cardPhotoTopChrome?: ReactNode;
  /** Bottom photo overlays (rating notch, dots, map thumb) glued to the photo-body seam at openness -> 0. */
  cardPhotoBottomChrome?: ReactNode;
  /** Live vertical scroll offset shared with the swipe-down Gesture.Pan(). */
  detailScrollYSV?: SharedValue<number>;
  /** Optional native Gesture.Native() wrapper for simultaneous scroll-to-dismiss handoff. */
  scrollGesture?: ReturnType<typeof Gesture.Native>;
  /** Exposes the underlying ScrollView node to the transition host. */
  scrollViewNodeRef?: (node: ScrollView | null) => void;
  /** Defers heavy sections and secondary queries while the sheet is in flight. */
  deferBelowFold?: boolean;
  onBelowFoldNeeded?: () => void;
  /** Initial card photo height in inner coordinates (photoH / sx) for 0px aspect-ratio morph. */
  cardPhotoAspectHeight?: number;
  /** Exact card width in screen px so top hero corners match the 16px circular card radius. */
  cardWidthPx?: number;
  /** Card border horizontal inset (photo.x - card.x) for 0px photo crop/position alignment. */
  cardPhotoInsetX?: number;
  /** Card border top inset (photo.y - card.y) for 0px photo crop/position alignment. */
  cardPhotoInsetTop?: number;
  /** Signals when the hero cover photo bitmap has painted on native. */
  onHeroReady?: () => void;
};

export function ListingDetailMobile({
  listingId,
  onClose,
  onSelectListing,
  initialListing,
  inTransitionSheet = false,
  transitionOpenness,
  dismissProgress,
  cardPhotoInnerHeight,
  cardMetadataGhost,
  cardPhotoTopChrome,
  cardPhotoBottomChrome,
  detailScrollYSV,
  scrollGesture,
  scrollViewNodeRef,
  deferBelowFold = false,
  onBelowFoldNeeded,
  cardPhotoAspectHeight,
  cardWidthPx,
  cardPhotoInsetX = 0,
  cardPhotoInsetTop = 0,
  onHeroReady,
}: Props) {
  const { width: winW, height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const galleryH = mobileHeroHeight(winH);
  const headerHeight = insets.top + MOBILE_DETAIL_HEADER_ROW_HEIGHT;
  const { session } = useAuthSession();
  const {
    data: fetchedListing,
    isLoading,
    isError,
    error,
    fetchStatus,
    refetch,
  } = useListing(listingId ?? "", {
    enabled: !deferBelowFold || !initialListing,
  });
  const listing =
    fetchedListing ??
    (initialListing && initialListing.id === listingId ? initialListing : undefined);
  const connection = useConnectionLoadState({
    isLoading,
    isError,
    error,
    fetchStatus,
    hasData: Boolean(listing),
    onRetry: () => refetch(),
  });
  const inquiry = useWhatsAppInquiry(listing);
  const saved = useIsSaved(listingId ?? "");
  const toggleSaved = useToggleSaved();
  const reported = useIsReported(listingId ?? "");
  const coincident = useNearbyListings(listingId ?? "", {
    enabled: Boolean(listing?.placeId) && !deferBelowFold,
  });
  const discovery = useListingDetailDiscovery(listingId ?? "", {
    enabled: !deferBelowFold,
  });
  const [reportOpen, setReportOpen] = useState(false);
  const [galleryMode, setGalleryMode] = useState<GalleryMode>("photos");
  const [gallerySlideIndex, setGallerySlideIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<DetailSectionId | null>(null);
  const [headerSolid, setHeaderSolid] = useState(false);
  const [tabsPinned, setTabsPinned] = useState(false);
  const [mapSectionReady, setMapSectionReady] = useState(!inTransitionSheet);

  const tabsYRef = useRef(0);
  const tabHRef = useRef(46);
  const mapSectionReadyRef = useRef(!inTransitionSheet);

  const scrollY = useRef(new RNAnimated.Value(0)).current;
  const scrollRef = useRef<ScrollView | null>(null);
  const offsets = useRef<Partial<Record<DetailSectionId, number>>>({});
  const pendingSectionJump = useRef<DetailSectionId | null>(null);
  const headerSolidRef = useRef(false);
  const tabsPinnedRef = useRef(false);
  const activeTabRef = useRef<DetailSectionId | null>(null);
  const manualScrollUntilRef = useRef(0);

  const setScrollViewRef = useCallback(
    (node: ScrollView | null) => {
      scrollRef.current = node;
      scrollViewNodeRef?.(node);
    },
    [scrollViewNodeRef],
  );

  const goBack = useCallback(() => {
    if (onClose) {
      onClose();
      return;
    }
    safeBack("/(renter)" as never);
  }, [onClose]);

  useEffect(() => {
    if (Platform.OS !== "android" || inTransitionSheet) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      goBack();
      return true;
    });
    return () => sub.remove();
  }, [goBack, inTransitionSheet]);

  useEffect(() => {
    scrollY.setValue(0);
    if (detailScrollYSV) {
      detailScrollYSV.value = 0;
    }
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    headerSolidRef.current = false;
    tabsPinnedRef.current = false;
    tabsYRef.current = 0;
    offsets.current = {};
    pendingSectionJump.current = null;
    setGallerySlideIndex(0);
    setHeaderSolid(false);
    setTabsPinned(false);
    if (inTransitionSheet) {
      mapSectionReadyRef.current = false;
      setMapSectionReady(false);
    }
  }, [listingId, scrollY, detailScrollYSV, inTransitionSheet]);

  useRecordListingView(
    listingId ?? "",
    Boolean(listing) && !isError && !deferBelowFold && !connection.isOffline,
  );
  useRecordRecentlyViewed(
    listingId ?? "",
    Boolean(listing) && !isError && !deferBelowFold,
  );

  const isPbsa =
    listing?.isPbsa || listing?.listingType === "pbsa_building";
  const hasRooms = Boolean(listing?.pbsaRoomTypes?.length);
  const description = listing?.description?.trim() ?? "";
  const hasRules = Boolean(
    listing?.cancellationPolicy?.trim() ||
      listing?.houseRules?.some((rule) => rule.trim()),
  );
  const hasAmenities = listing ? listingAmenityLabels(listing).length > 0 : false;
  const hasPin = listing?.lat != null && listing?.lng != null;
  const nearby = coincident.data ?? [];
  const multiUnit = listing?.placeContext?.isMultiUnit === true;
  const hasPlace = listing ? placeExtras(listing).visible : false;

  const tabs: DetailSectionTab[] = useMemo(() => {
    if (!listing) return [];
    const next: DetailSectionTab[] = [];
    if (hasRooms) next.push({ id: "rooms", label: "Room types" });
    else if (!isPbsa) next.push({ id: "unit", label: "The unit" });
    if (description) next.push({ id: "description", label: "Description" });
    if (hasPlace) next.push({ id: "place", label: detailLabels(listing).placeTitle });
    if (hasAmenities) next.push({ id: "amenities", label: "Amenities" });
    if (hasRules) next.push({ id: "rules", label: "House rules" });
    if (multiUnit) next.push({ id: "nearby", label: "Other units" });
    if (hasPin) next.push({ id: "map", label: "Map" });
    if (!multiUnit && nearby.length > 0) next.push({ id: "nearby", label: "Other units" });
    if (discovery.visible) {
      next.push({
        id: "similar",
        label: discovery.hasSimilar ? "Similar" : "Recent",
      });
    }
    return next;
  }, [
    listing,
    multiUnit,
    hasPlace,
    description,
    hasAmenities,
    hasRooms,
    isPbsa,
    hasRules,
    hasPin,
    nearby.length,
    discovery.visible,
    discovery.hasSimilar,
  ]);

  useEffect(() => {
    if (deferBelowFold) return;
    if (tabs.length === 0) {
      if (activeTabRef.current !== null) {
        activeTabRef.current = null;
        setActiveTab(null);
      }
      return;
    }
    setActiveTab((cur) => {
      const next = cur && tabs.some((t) => t.id === cur) ? cur : tabs[0].id;
      activeTabRef.current = next;
      return cur === next ? cur : next;
    });
  }, [tabs, deferBelowFold]);

  const scrollMetaRef = useRef({
    galleryH,
    headerHeight,
    tabs,
  });
  scrollMetaRef.current = { galleryH, headerHeight, tabs };

  const handleScrollPosition = useCallback(
    (y: number) => {
      if (detailScrollYSV) {
        detailScrollYSV.value = y;
      }
      if (deferBelowFold && y > 40) onBelowFoldNeeded?.();
      if (!mapSectionReadyRef.current && y > 40) {
        mapSectionReadyRef.current = true;
        setMapSectionReady(true);
      }
      const meta = scrollMetaRef.current;
      const solidThreshold = Math.max(24, meta.galleryH - meta.headerHeight - 20);
      const nextSolid = y >= solidThreshold;
      if (nextSolid !== headerSolidRef.current) {
        headerSolidRef.current = nextSolid;
        setHeaderSolid(nextSolid);
      }

      const nextPinned =
        meta.tabs.length > 0 &&
        tabsYRef.current > 0 &&
        y >= tabsYRef.current - meta.headerHeight;
      if (nextPinned !== tabsPinnedRef.current) {
        tabsPinnedRef.current = nextPinned;
        setTabsPinned(nextPinned);
      }

      if (Date.now() < manualScrollUntilRef.current || meta.tabs.length === 0) {
        return;
      }

      const probeY = y + meta.headerHeight + tabHRef.current + 24;
      let matched: DetailSectionId | null = meta.tabs[0].id;
      for (const tab of meta.tabs) {
        const sectionY = offsets.current[tab.id];
        if (sectionY != null && sectionY <= probeY) {
          matched = tab.id;
        }
      }
      if (matched && matched !== activeTabRef.current) {
        activeTabRef.current = matched;
        setActiveTab(matched);
      }
    },
    [deferBelowFold, detailScrollYSV, onBelowFoldNeeded],
  );

  const onScroll = useMemo(
    () =>
      RNAnimated.event(
        [{ nativeEvent: { contentOffset: { y: scrollY } } }],
        {
          useNativeDriver: Platform.OS !== "web",
          listener: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
            handleScrollPosition(event.nativeEvent.contentOffset.y);
          },
        },
      ),
    [scrollY, handleScrollPosition],
  );

  const syncScrollOffset = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (detailScrollYSV) {
        detailScrollYSV.value = event.nativeEvent.contentOffset.y;
      }
    },
    [detailScrollYSV],
  );

  const shareListing = useCallback(async () => {
    if (!listing) return;
    const title = listing.title?.trim() || listing.pbsaBuildingName?.trim() || listing.area;
    const url =
      Platform.OS === "web" && typeof window !== "undefined"
        ? `${window.location.origin}/listing/${listing.id}`
        : undefined;
    const message = url ? `${title} — ${url}` : title;
    try {
      await Share.share(
        Platform.OS === "ios" && url
          ? { title, url, message: title }
          : { title, message },
      );
    } catch {
      if (Platform.OS === "web" && url) {
        try {
          await Clipboard.setStringAsync(url);
        } catch {
          // Ignore clipboard errors.
        }
      }
    }
  }, [listing]);

  const jumpTo = (id: DetailSectionId) => {
    if (id === "map" && !mapSectionReadyRef.current) {
      mapSectionReadyRef.current = true;
      setMapSectionReady(true);
    }
    activeTabRef.current = id;
    setActiveTab(id);
    manualScrollUntilRef.current = Date.now() + 550;
    if (Platform.OS === "web" && multiUnit && (id === "nearby" || id === "place")) {
      scrollToListingSection(id === "nearby" ? "listing-other-units" : "listing-place");
      return;
    }
    const y = offsets.current[id];
    if (deferBelowFold && onBelowFoldNeeded) {
      pendingSectionJump.current = y == null ? id : null;
      onBelowFoldNeeded();
    }
    if (y != null) scrollToSectionOffset(y);
  };

  const scrollToSectionOffset = (y: number) => {
    scrollRef.current?.scrollTo({
      y: Math.max(0, y - headerHeight - tabHRef.current),
      animated: true,
    });
  };

  const onSectionLayout = (id: DetailSectionId) => (e: LayoutChangeEvent) => {
    const y = galleryH + e.nativeEvent.layout.y;
    offsets.current[id] = y;
    if (pendingSectionJump.current === id) {
      pendingSectionJump.current = null;
      manualScrollUntilRef.current = Date.now() + 550;
      scrollToSectionOffset(y);
    }
  };

  // UI-thread transform + opacity styles (identity when rendered standalone)
  const heroMorphStyle = useAnimatedStyle(() => {
    if (!transitionOpenness || !cardPhotoInnerHeight) {
      return { transform: [{ translateY: 0 }] };
    }
    const open = transitionOpenness.value;
    const shift = (cardPhotoInnerHeight.value - galleryH) * 0.5;
    return {
      transform: [
        {
          translateY: interpolate(open, [0, 1], [shift, 0], Extrapolation.CLAMP),
        },
      ],
    };
  });

  const bodySurfaceShiftStyle = useAnimatedStyle(() => {
    if (!transitionOpenness || !cardPhotoInnerHeight) {
      return { transform: [{ translateY: 0 }] };
    }
    const open = transitionOpenness.value;
    const shift = cardPhotoInnerHeight.value - galleryH;
    return {
      transform: [
        {
          translateY: interpolate(open, [0, 1], [shift, 0], Extrapolation.CLAMP),
        },
      ],
    };
  });

  const resolvedCoverUri = useMemo(() => {
    if (!listing) return null;
    const sorted = (listing.photos ?? [])
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const raw = sorted[0]?.url || listing.coverUrl;
    return raw ? resolveMediaUrl(raw) : null;
  }, [listing]);

  const cardInvScale =
    cardWidthPx && cardWidthPx > 40 ? winW / cardWidthPx : 1;

  const cardAspectH =
    cardPhotoAspectHeight && cardPhotoAspectHeight > 40
      ? cardPhotoAspectHeight
      : galleryH;
  const coverInsetX = Math.max(0, cardPhotoInsetX) * cardInvScale;
  const coverInsetTop = Math.max(0, cardPhotoInsetTop) * cardInvScale;
  const coverW = Math.max(40, winW - coverInsetX * 2);
  const coverH = Math.max(40, cardAspectH - coverInsetTop);
  const needsAspectCoverMorph =
    inTransitionSheet &&
    Boolean(transitionOpenness) &&
    Boolean(resolvedCoverUri) &&
    galleryMode === "photos" &&
    gallerySlideIndex === 0 &&
    Math.abs(cardAspectH - galleryH) > 4;

  const cardAspectCoverStyle = useAnimatedStyle(() => {
    if (!transitionOpenness || !needsAspectCoverMorph) {
      return { opacity: 0, transform: [{ translateY: 0 }, { scale: 1 }] };
    }
    const open = transitionOpenness.value;
    const targetScale = Math.max(
      1,
      winW / Math.max(1, coverW),
      galleryH / Math.max(1, coverH),
    );
    const s = interpolate(open, [0, 1], [1, targetScale], Extrapolation.CLAMP);
    const endTy = (galleryH - coverH) * 0.5 - coverInsetTop;
    const ty = interpolate(open, [0, 1], [0, endTy], Extrapolation.CLAMP);
    const opacity = interpolate(open, [0.42, 0.9], [1, 0], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ translateY: ty }, { scale: s }],
    };
  }, [coverH, coverInsetTop, coverW, galleryH, needsAspectCoverMorph, winW]);

  const heroCornerStyle = useAnimatedStyle(() => {
    if (!inTransitionSheet || !transitionOpenness) {
      return { borderTopLeftRadius: 0, borderTopRightRadius: 0 };
    }
    const r = interpolate(
      transitionOpenness.value,
      [0, 0.25],
      [16 * cardInvScale, 0],
      Extrapolation.CLAMP,
    );
    return {
      borderTopLeftRadius: r,
      borderTopRightRadius: r,
    };
  }, [inTransitionSheet, cardInvScale]);

  const sheetDetailBgStyle = useAnimatedStyle(() => {
    if (!inTransitionSheet || !transitionOpenness) {
      return { opacity: 1 };
    }
    return {
      opacity: interpolate(
        transitionOpenness.value,
        [0.06, 0.26],
        [0, 1],
        Extrapolation.CLAMP,
      ),
    };
  }, [inTransitionSheet]);

  const detailBodyFadeStyle = useAnimatedStyle(() => {
    if (!transitionOpenness) {
      return { opacity: 1 };
    }
    return {
      opacity: interpolate(
        transitionOpenness.value,
        [0.2, 0.5],
        [0, 1],
        Extrapolation.CLAMP,
      ),
    };
  });

  const cardGhostFadeStyle = useAnimatedStyle(() => {
    if (!transitionOpenness) {
      return { opacity: 0 };
    }
    return {
      opacity: interpolate(
        transitionOpenness.value,
        [0.1, 0.36],
        [1, 0],
        Extrapolation.CLAMP,
      ),
    };
  });

  const cardTopChromeStyle = useAnimatedStyle(() => {
    if (!transitionOpenness) {
      return { opacity: 0 };
    }
    return {
      opacity: interpolate(
        transitionOpenness.value,
        [0.06, 0.3],
        [1, 0],
        Extrapolation.CLAMP,
      ),
    };
  });

  const cardBottomChromeStyle = useAnimatedStyle(() => {
    if (!transitionOpenness || !cardPhotoInnerHeight) {
      return { opacity: 0, transform: [{ translateY: 0 }] };
    }
    const open = transitionOpenness.value;
    const shift = cardPhotoInnerHeight.value - galleryH;
    return {
      opacity: interpolate(open, [0.06, 0.3], [1, 0], Extrapolation.CLAMP),
      transform: [
        {
          translateY: interpolate(open, [0, 1], [shift, 0], Extrapolation.CLAMP),
        },
      ],
    };
  });

  const headerFadeStyle = useAnimatedStyle(() => {
    if (!transitionOpenness) {
      return { opacity: 1 };
    }
    return {
      opacity: interpolate(
        transitionOpenness.value,
        [0.24, 0.72],
        [0, 1],
        Extrapolation.CLAMP,
      ),
    };
  });

  const bottomBarAnimStyle = useAnimatedStyle(() => {
    const open = transitionOpenness ? transitionOpenness.value : 1;
    const drag = dismissProgress ? dismissProgress.value : 0;
    const flightOpacity = interpolate(open, [0.68, 0.98], [0, 1], Extrapolation.CLAMP);
    const dragOpacity = interpolate(drag, [0, 0.12], [1, 0], Extrapolation.CLAMP);
    const flightY = interpolate(open, [0.68, 1], [28, 0], Extrapolation.CLAMP);
    const dragY = interpolate(drag, [0, 0.16], [0, 28], Extrapolation.CLAMP);
    return {
      opacity: flightOpacity * dragOpacity,
      transform: [{ translateY: flightY + dragY }],
    };
  });

  const fallbackTopBar = (
    <View style={[styles.fallbackHeader, { paddingTop: Math.max(insets.top, 8) + 6 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={goBack}
        style={({ pressed }) => [styles.fallbackBackBtn, pressed && styles.fallbackBackBtnPressed]}
      >
        <Ionicons name="chevron-back" size={22} color={Studently.color.ink} />
      </Pressable>
    </View>
  );

  if (connection.phase === "skeleton") {
    return (
      <ListerScreen edges={["left", "right"]}>
        <View style={styles.flex}>
          <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
            <ListingDetailSkeleton variant="mobile" />
          </ScrollView>
          <View style={styles.fallbackFloatingHeader} pointerEvents="box-none">
            {fallbackTopBar}
          </View>
        </View>
      </ListerScreen>
    );
  }

  if (
    connection.phase === "offline_error" ||
    connection.phase === "server_error"
  ) {
    return (
      <ListerScreen edges={["left", "right"]}>
        <View style={styles.flex}>
          {fallbackTopBar}
          <ScrollView
            showsVerticalScrollIndicator={false}
            bounces={false}
            contentContainerStyle={styles.connectionErrorScroll}
          >
            <ConnectionErrorState
              variant={connection.phase === "offline_error" ? "offline" : "server_error"}
              onAction={() => void connection.handleRetry()}
            />
          </ScrollView>
        </View>
      </ListerScreen>
    );
  }

  if (connection.phase === "client_error" || !listing) {
    return (
      <ListerScreen>
        <View style={styles.center}>
          <LText variant="title">Listing not found</LText>
          <LButton
            label="Back to search"
            variant="secondary"
            onPress={goBack}
            style={{ marginTop: 16 }}
          />
        </View>
      </ListerScreen>
    );
  }

  const posterPhone = listingWhatsApp(listing);
  const canReport = session?.role !== "poster";

  const scrollElement = (
    <RNAnimated.ScrollView
      ref={setScrollViewRef}
      testID="listing-detail-scroll"
      showsVerticalScrollIndicator={false}
      bounces={!inTransitionSheet}
      overScrollMode={inTransitionSheet ? "never" : undefined}
      scrollEventThrottle={16}
      onScroll={onScroll}
      onScrollBeginDrag={syncScrollOffset}
      onScrollEndDrag={syncScrollOffset}
      onMomentumScrollEnd={syncScrollOffset}
      style={
        inTransitionSheet && Platform.OS === "web"
          ? (styles.webSheetScroll as object)
          : undefined
      }
      contentContainerStyle={[
        styles.content,
        inTransitionSheet && styles.contentTransparent,
      ]}
    >
      <Reanimated.View style={[styles.heroSlot, { height: galleryH }, heroCornerStyle]}>
        <Reanimated.View style={heroMorphStyle}>
          <ListingDetailGallery
            key={listing.id}
            listing={listing}
            height={galleryH}
            saved={Boolean(saved.data)}
            savePending={toggleSaved.isPending}
            onBack={goBack}
            onToggleSave={() => toggleSaved.mutate(listing)}
            mode={galleryMode}
            onModeChange={(nextMode) => {
              setGalleryMode(nextMode);
              if (nextMode === "map" && !mapSectionReadyRef.current) {
                mapSectionReadyRef.current = true;
                setMapSectionReady(true);
              }
            }}
            hideTopBar
            transitionOpenness={transitionOpenness}
            onHeroReady={needsAspectCoverMorph ? undefined : onHeroReady}
            onSlideIndexChange={(nextIdx) => {
              setGallerySlideIndex((prev) => (prev === nextIdx ? prev : nextIdx));
            }}
          />
        </Reanimated.View>

        {needsAspectCoverMorph && resolvedCoverUri ? (
          <Reanimated.View
            pointerEvents="none"
            style={[
              styles.cardAspectCover,
              {
                left: coverInsetX,
                top: coverInsetTop,
                width: coverW,
                height: coverH,
              },
              cardAspectCoverStyle,
            ]}
          >
            <ExpoImage
              source={{ uri: resolvedCoverUri }}
              style={{ width: coverW, height: coverH }}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={0}
              onLoad={onHeroReady}
              onError={onHeroReady}
              accessible={false}
            />
          </Reanimated.View>
        ) : null}

        {cardPhotoTopChrome ? (
          <Reanimated.View
            pointerEvents="none"
            style={[styles.cardTopChromeWrap, cardTopChromeStyle]}
          >
            {cardPhotoTopChrome}
          </Reanimated.View>
        ) : null}

        {cardPhotoBottomChrome ? (
          <Reanimated.View
            pointerEvents="none"
            style={[styles.cardBottomChromeWrap, cardBottomChromeStyle]}
          >
            {cardPhotoBottomChrome}
          </Reanimated.View>
        ) : null}
      </Reanimated.View>

      <Reanimated.View
        style={[
          styles.bodySurface,
          inTransitionSheet && styles.bodySurfaceTransparent,
          bodySurfaceShiftStyle,
        ]}
      >
        {cardMetadataGhost ? (
          <Reanimated.View
            pointerEvents="none"
            style={[styles.cardGhostOverlay, cardGhostFadeStyle]}
          >
            {cardMetadataGhost}
          </Reanimated.View>
        ) : null}

        <Reanimated.View style={detailBodyFadeStyle}>
          <ListingDetailOverview
            listing={listing}
            onViewMap={
              hasPin
                ? () => {
                    setGalleryMode("map");
                    jumpTo("map");
                  }
                : undefined
            }
          />

          {tabs.length > 0 ? (
            <View
              onLayout={(e) => {
                tabsYRef.current = galleryH + e.nativeEvent.layout.y;
                tabHRef.current = e.nativeEvent.layout.height;
              }}
              style={tabsPinned ? styles.tabsPlaceholder : undefined}
              pointerEvents={tabsPinned ? "none" : "auto"}
            >
              <ListingDetailSectionTabs
                tabs={tabs}
                activeId={activeTab ?? tabs[0]?.id ?? null}
                onJump={jumpTo}
              />
            </View>
          ) : null}

          {!deferBelowFold && !multiUnit ? (
            <View style={styles.sectionPad}>
              <SharedPhotoGallery listing={listing} />
            </View>
          ) : null}
          {!deferBelowFold && hasRooms ? (
            <View
              collapsable={false}
              style={styles.sectionPad}
              onLayout={onSectionLayout("rooms")}
            >
              <ListingDetailRooms
                listing={listing}
                posterPhone={posterPhone}
                onWhatsApp={inquiry.open}
              />
            </View>
          ) : !hasRooms && !isPbsa ? (
            <View
              testID="listing-unit"
              collapsable={false}
              style={styles.sectionPad}
              onLayout={onSectionLayout("unit")}
            >
              <ListingDetailUnitSpecs listing={listing} />
            </View>
          ) : null}

          {description ? (
            <View
              testID="listing-about"
              collapsable={false}
              style={styles.sectionPad}
              onLayout={onSectionLayout("description")}
            >
              <ListingDetailAbout description={description} />
            </View>
          ) : null}

          {!deferBelowFold ? (
            <>
              {hasPlace ? (
                <PlaceListingIntro
                  key={listing.id}
                  listing={listing}
                  onSectionLayout={onSectionLayout}
                  style={styles.intro}
                />
              ) : null}

              {hasAmenities ? (
                <View
                  testID="listing-amenities"
                  collapsable={false}
                  style={styles.sectionPad}
                  onLayout={onSectionLayout("amenities")}
                >
                  <ListingDetailAmenities listing={listing} />
                </View>
              ) : null}

              {hasRules ? (
                <View
                  collapsable={false}
                  style={styles.sectionPad}
                  onLayout={onSectionLayout("rules")}
                >
                  <ListingDetailHouseRules
                    houseRules={listing.houseRules}
                    cancellationPolicy={listing.cancellationPolicy}
                  />
                </View>
              ) : null}

              {multiUnit ? (
                <View
                  nativeID="listing-other-units"
                  collapsable={false}
                  style={[
                    styles.otherUnits,
                    Platform.OS === "web"
                      ? ({ scrollMarginTop: headerHeight + tabHRef.current + 8 } as object)
                      : null,
                  ]}
                  onLayout={onSectionLayout("nearby")}
                >
                  <OtherPlaceUnits
                    key={listing.id}
                    listing={listing}
                    siblings={nearby}
                    loading={coincident.isLoading}
                    error={coincident.isError}
                    onRetry={() => {
                      void coincident.refetch();
                    }}
                    onSelectListing={onSelectListing}
                  />
                </View>
              ) : null}

              {hasPin ? (
                <View
                  collapsable={false}
                  style={styles.sectionPad}
                  onLayout={onSectionLayout("map")}
                >
                  {mapSectionReady ? (
                    <ListingDetailMapSection listing={listing} />
                  ) : (
                    <View style={styles.mapPlaceholder} />
                  )}
                </View>
              ) : null}

              {!multiUnit && nearby.length > 0 ? (
                <View
                  collapsable={false}
                  style={styles.nearbyPad}
                  onLayout={onSectionLayout("nearby")}
                >
                  <ListingDetailNearbyRail
                    listings={nearby}
                    onSelectListing={onSelectListing}
                  />
                </View>
              ) : null}

              {discovery.visible ? (
                <View
                  nativeID="listing-similar"
                  collapsable={false}
                  style={styles.sectionPad}
                  onLayout={onSectionLayout("similar")}
                >
                  <ListingDetailDiscoverySection
                    listingId={listing.id}
                    variant="card"
                    onSelectListing={onSelectListing}
                  />
                </View>
              ) : null}

              {canReport ? (
                <View style={styles.reportWrap}>
                  {reported.data ? (
                    <View
                      testID="listing-detail-reported"
                      style={styles.reportRow}
                    >
                      <Ionicons
                        name="flag"
                        size={15}
                        color={Studently.color.inkMuted}
                      />
                      <LText variant="caption" tone="muted">
                        You reported this listing
                      </LText>
                    </View>
                  ) : (
                    <Pressable
                      testID="listing-detail-report"
                      accessibilityRole="button"
                      accessibilityLabel="Report this listing"
                      accessibilityHint="Opens reasons to flag this listing"
                      onPress={() => setReportOpen(true)}
                      style={({ pressed }) => [
                        styles.reportRow,
                        pressed && styles.reportRowPressed,
                      ]}
                    >
                      <Ionicons
                        name="flag-outline"
                        size={15}
                        color={Studently.color.inkMuted}
                      />
                      <LText variant="caption" style={styles.reportLabel}>
                        Report this listing
                      </LText>
                    </Pressable>
                  )}
                </View>
              ) : null}
            </>
          ) : null}
        </Reanimated.View>
      </Reanimated.View>
    </RNAnimated.ScrollView>
  );

  const innerBody = (
    <View style={[styles.flex, inTransitionSheet && styles.flexTransparent]}>
      {inTransitionSheet ? (
        <Reanimated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.sheetDetailBg, sheetDetailBgStyle]}
        />
      ) : null}

      {scrollGesture && Platform.OS !== "web" ? (
        <GestureDetector gesture={scrollGesture}>{scrollElement}</GestureDetector>
      ) : (
        scrollElement
      )}

      <Reanimated.View
        pointerEvents="box-none"
        style={[styles.headerOverlayWrap, headerFadeStyle]}
      >
        <ListingDetailMobileHeader
          scrollY={scrollY}
          galleryHeight={galleryH}
          saved={Boolean(saved.data)}
          savePending={toggleSaved.isPending}
          isSolid={headerSolid}
          tabsPinned={tabsPinned}
          onBack={goBack}
          onShare={() => void shareListing()}
          onToggleSave={() => toggleSaved.mutate(listing)}
        >
          {tabs.length > 0 && tabsPinned ? (
            <ListingDetailSectionTabs
              tabs={tabs}
              activeId={activeTab}
              onJump={jumpTo}
            />
          ) : null}
        </ListingDetailMobileHeader>
      </Reanimated.View>

      <Reanimated.View style={bottomBarAnimStyle}>
        <ListingDetailBottomBar
          onWhatsApp={inquiry.open}
          listing={listing}
          posterPhone={posterPhone}
        />
      </Reanimated.View>

      <WhatsAppInquirySheet inquiry={inquiry} />

      <ReportListingSheet
        listingId={listing.id}
        listingTitle={
          listing.title?.trim() ||
          listing.pbsaBuildingName?.trim() ||
          listing.area
        }
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
      />
    </View>
  );

  if (inTransitionSheet) {
    return innerBody;
  }

  return <ListerScreen edges={["left", "right"]}>{innerBody}</ListerScreen>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Studently.color.bg },
  flexTransparent: { backgroundColor: "transparent" },
  sheetDetailBg: { backgroundColor: Studently.color.bg },
  webSheetScroll: {
    overscrollBehaviorY: "none",
  } as Record<string, unknown>,
  content: {
    paddingBottom: 24,
    backgroundColor: Studently.color.bg,
  },
  contentTransparent: {
    backgroundColor: "transparent",
  },
  heroSlot: {
    width: "100%",
    overflow: "hidden",
    position: "relative",
  },
  cardAspectCover: {
    position: "absolute",
    top: 0,
    left: 0,
    zIndex: 4,
    overflow: "hidden",
  },
  cardTopChromeWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 8,
  },
  cardBottomChromeWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 64,
    zIndex: 8,
  },
  mapPlaceholder: {
    height: 240,
    borderRadius: 16,
    backgroundColor: Studently.color.bgWash,
  },
  bodySurface: {
    backgroundColor: Studently.color.bg,
    minHeight: 420,
  },
  bodySurfaceTransparent: {
    backgroundColor: "transparent",
  },
  cardGhostOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 5,
    backgroundColor: "transparent",
  },
  headerOverlayWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 30,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: Studently.space.lg,
  },
  fallbackFloatingHeader: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
  },
  fallbackHeader: {
    paddingHorizontal: 14,
    paddingBottom: 8,
    flexDirection: "row",
    alignItems: "center",
  },
  fallbackBackBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.94)",
    borderWidth: 1,
    borderColor: "rgba(197,205,216,0.85)",
  },
  fallbackBackBtnPressed: {
    opacity: 0.78,
  },
  connectionErrorScroll: {
    flexGrow: 1,
    justifyContent: "flex-start",
  },
  tabsPlaceholder: {
    opacity: 0,
  },
  intro: {
    marginHorizontal: 16,
    marginTop: 8,
  },
  sectionPad: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  otherUnits: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  nearbyPad: {
    paddingTop: 16,
    paddingBottom: 8,
  },
  reportWrap: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 8,
    alignItems: "center",
  },
  reportRow: {
    minHeight: 44,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null),
  },
  reportRowPressed: {
    opacity: 0.65,
  },
  reportLabel: {
    fontSize: 13,
    fontFamily: Studently.type.bodyMedium,
    color: Studently.color.inkMuted,
    textDecorationLine: "underline",
  },
});
