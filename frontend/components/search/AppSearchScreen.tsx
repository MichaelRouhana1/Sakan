import { recordFeaturedImpression, rememberPlacement } from "@/features/promotions/activity";
import { useBrowseController } from "@/features/matcher/useBrowseController";
import { useBrowseAnalytics, trackFilterUse } from "@/features/analytics/useBrowseAnalytics";
import { markListingSource } from "@/features/analytics/useListingAnalytics";
import { MatcherSheet } from "@/components/matcher/MatcherSheet";
import { MatchSummaryBar } from "@/components/matcher/MatchResults";
import React, { startTransition, useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Zap } from "lucide-react-native";
import { router } from "expo-router";
import { useIsFocused } from "expo-router/react-navigation";
import { safeBack } from "@/lib/safeBack";
import { HideIosTabScrollFade } from "@/components/ui/HideIosTabScrollFade";
import { LText } from "@/components/lister/Typography";
import { LButton } from "@/components/lister/Button";
import RenterListingDetailScreen from "@/app/(renter)/listing/[id]";
import {
  BrowseFiltersPanel,
  browseFilterBadgeCount,
  EMPTY_BROWSE_FILTERS,
  type BrowseFiltersValue,
} from "@/components/listings/BrowseFiltersPanel";
import { ListingBrowseMap } from "@/components/listings/ListingBrowseMap";
import {
  CarouselListScrollContext,
  useCarouselListScrollController,
} from "@/components/listings/carouselListScroll";
import { useRegisterMobileFeedScroller } from "@/features/listings/mobileListingTransitionStore";
import { ListingResultCard } from "@/components/web/ListingResultCard";
import { WebEmptyState } from "@/components/web/WebEmptyState";
import { ConnectionErrorState } from "@/components/network/ConnectionErrorState";
import { ContentFadeReveal, MobileSearchSkeleton } from "@/components/network/SkeletonPulse";
import { useConnectionLoadState } from "@/features/network/useConnectionLoadState";
import { isSearchLocationError } from '@/features/search/locationError';
import { UnknownLocationState } from '@/components/search/UnknownLocationState';
import { SearchAutocomplete } from "@/components/search/SearchAutocomplete";
import { areaNearbyFallbackLabel, nearbyFallbackLabel, nearbyResultsLabel } from "@/components/search/searchDisplay";
import { CampusFarSeparator } from "@/components/listings/CampusFarSeparator";
import { Studently } from "@/constants/theme";
import { androidAboveGlassDockBottom, MOBILE_FOOTER_CLEARANCE, MOBILE_FOOTER_MAX_WIDTH } from "@/constants/mobileNavConfig";
import { useWebShellChrome } from "@/components/web/WebShellChrome";
import { useSuppressMobileFooter } from "@/features/navigation/mobileFooterStore";
import { useSearchListings } from "@/features/listings/useSearchListings";
import { SearchPagination } from "@/components/listings/SearchPagination";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { UniversityCampusFilter } from "@/components/listings/UniversityCampusFilter";
import {
  campusFilterLabel,
  campusPinsFromInstitution,
  mergeCampusPins,
  resolveFocusCampusSlug,
  useInstitutions,
} from "@/features/universities/useInstitutions";
import { useUniversities } from "@/features/universities/useUniversities";
import { toListFilters } from "@/lib/browseFilters";
import { studentlyShadow } from "@/lib/studentlyShadow";
import {
  campusFarSeparatorKey,
  campusResultsHeading,
  withCampusDistanceSeparator,
  type MixedListingRow,
} from "@/lib/campusProximity";
import type { SearchSuggestion } from '@/features/search/types';
import type { CampusMeta, Listing } from "@/types/listing";

type BrowseSortKey = "newest" | "rent_asc" | "rent_desc" | "distance" | "match";
type SearchMode = "standard" | "university";

const VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 1 };

const SORT_OPTIONS: { value: BrowseSortKey; label: string }[] = [
  { value: "match", label: "Best matches" },
  { value: "newest", label: "Newest" },
  { value: "rent_asc", label: "Price: Low to High" },
  { value: "rent_desc", label: "Price: High to Low" },
  { value: "distance", label: "Nearest Campus" },
];

function FilterSheet({
  visible,
  onClose,
  dismissLabel,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  dismissLabel: string;
  children: React.ReactNode;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.sheetOverlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={dismissLabel}
          style={styles.sheetDismiss}
          onPress={onClose}
        />
        <View style={styles.sheet}>{children}</View>
      </View>
    </Modal>
  );
}

export default function RenterSearchScreen() {
  const insets = useSafeAreaInsets();
  const { width: viewportWidth } = useWindowDimensions();
  const { setFullBleed, setHideFooter, setHideNav, setLockScroll } = useWebShellChrome();
  // The site header and footer stay off so this screen can fill the phone
  // the same way it does in the app. Desktop never mounts this component.
  useEffect(() => {
    if (Platform.OS !== "web") return;
    setHideNav(true);
    setHideFooter(true);
    setLockScroll(true);
    setFullBleed(true);
    return () => {
      setHideNav(false);
      setHideFooter(false);
      setLockScroll(false);
      setFullBleed(false);
    };
  }, [setFullBleed, setHideFooter, setHideNav, setLockScroll]);
  // Lift both the "Map" and "List" pills cleanly above the floating dock
  // so toggling Map <-> List keeps the pill in the same thumb position.
  const webDock =
    Platform.OS === "web" && viewportWidth <= MOBILE_FOOTER_MAX_WIDTH;
  const floatingPillBottom =
    Platform.OS === "android"
      ? androidAboveGlassDockBottom(insets.bottom)
      : webDock
        ? MOBILE_FOOTER_CLEARANCE + 8
        : Math.max(insets.bottom + 16, 28);
  const listBottomClearance = floatingPillBottom + 72;
  const carouselScroll = useCarouselListScrollController();
  const feedScroller = useRegisterMobileFeedScroller({
    scopeKey: "native-search",
    listRef: carouselScroll.listRef,
    bottomObstruction: floatingPillBottom + 56,
  });
  const browse = useBrowseController();
  const { filters: browseFilters, mode, sort, setFilters: setBrowseFilters, setMode, setSort, params } = browse;
  const isFocused = useIsFocused();
  const [searchVal, setSearchVal] = useState(browseFilters.q ?? browseFilters.areas[0] ?? "");
  const [focusPoint, setFocusPoint] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [uniOpen, setUniOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "map">("list");
  // The web dock is a portal, so it stays above RN modals unless suppressed.
  useSuppressMobileFooter(
    Platform.OS === "web" &&
      (viewMode === "map" || filtersOpen || sortOpen || uniOpen || browse.open),
  );
  const mapPillBottom =
    Platform.OS === "android"
      ? androidAboveGlassDockBottom(insets.bottom)
      : Math.max(insets.bottom + 16, 28);

  const closeSheets = useCallback(() => {
    setFiltersOpen(false);
    setSortOpen(false);
    setUniOpen(false);
  }, []);

  const openUni = useCallback(() => {
    setFiltersOpen(false);
    setSortOpen(false);
    setUniOpen(true);
  }, []);

  const openSort = useCallback(() => {
    setFiltersOpen(false);
    setUniOpen(false);
    setSortOpen(true);
  }, []);

  const openFilters = useCallback(() => {
    setUniOpen(false);
    setSortOpen(false);
    setFiltersOpen(true);
  }, []);
  const [mapModalShown, setMapModalShown] = useState(false);
  const [carouselOpen, setCarouselOpen] = useState(false);
  const [mapSearchOpen, setMapSearchOpen] = useState(false);
  const [mapListingStack, setMapListingStack] = useState<string[]>([]);
  const mapListingId = mapListingStack[mapListingStack.length - 1] ?? null;
  const openMapListing = useCallback((id: string) => {
    markListingSource(id, "map");
    setMapListingStack([id]);
  }, []);
  const pushMapListing = useCallback((next: Listing) => {
    markListingSource(next.id, "map");
    setMapListingStack((prev) =>
      prev[prev.length - 1] === next.id ? prev : [...prev, next.id],
    );
  }, []);
  const popMapListing = useCallback(() => {
    setMapListingStack((prev) => prev.slice(0, -1));
  }, []);
  const mapFocusSeqRef = useRef(0);
  const [mapFocusListing, setMapFocusListing] = useState<{
    id: string;
    nonce: number;
  } | null>(null);

  const openMapWithListing = useCallback(
    (listing: Listing) => {
      closeSheets();
      setMapFocusListing({ id: listing.id, nonce: ++mapFocusSeqRef.current });
      setViewMode("map");
    },
    [closeSheets],
  );

  const { user } = useAuthSession();
  const universities = useUniversities();
  const institutions = useInstitutions();
  const appliedProfileCampus = useRef(false);

  useEffect(() => {
    if (viewMode !== "map" || !isFocused) setMapModalShown(false);
  }, [viewMode, isFocused]);

  const resetSearch = useCallback(() => {
    setSearchVal("");
    setFocusPoint(null);
    setMapFocusListing(null);
    setBrowseFilters((prev) => ({
      ...prev,
      areas: [],
      city: null,
      placeId: null,
      locationId: null,
      locationKind: null,
      universitySlugs: [],
      institutionSlug: null,
      campusId: null,
      q: null,
    }));
    setMode("university");
  }, [setBrowseFilters, setMode]);

  const applySuggestion = useCallback((suggestion: SearchSuggestion) => {
    setSearchVal(suggestion.label.en);
    setFocusPoint(suggestion.center);
    setMapFocusListing(null);
    browse.selectSearch(suggestion);
    setMapSearchOpen(false);
  }, [browse.selectSearch]);

  const switchMapCampus = useCallback(
    (campus: CampusMeta) => {
      setMapFocusListing(null);
      const uni = universities.data?.find((u) => u.slug === campus.slug);
      setBrowseFilters((prev) => ({
        ...prev,
        areas: [],
        universitySlugs: [campus.slug],
        campusId: uni?.id ?? null,
        q: null,
        institutionSlug: uni?.institutionSlug ?? prev.institutionSlug,
      }));
      setMode("university");
      if (browse.sort !== "match") setSort("distance");
      setMapSearchOpen(false);
    },
    [setBrowseFilters, setMode, universities.data, browse.sort, setSort],
  );

  const applyTextQuery = useCallback((text: string) => {
    setSearchVal(text);
    setFocusPoint(null);
    setMapFocusListing(null);
    browse.submitSearch(text);
    setMapSearchOpen(false);
  }, [browse.submitSearch]);

  const activeUniSlug = browseFilters.universitySlugs[0] ?? null;
  const activeUni = useMemo(() => {
    const list = universities.data ?? [];
    return (
      list.find((u) => activeUniSlug != null && u.slug === activeUniSlug) ??
      list.find(
        (u) =>
          browseFilters.campusId != null && u.id === browseFilters.campusId,
      ) ??
      null
    );
  }, [universities.data, activeUniSlug, browseFilters.campusId]);
  const activeInst = useMemo(
    () =>
      (institutions.data ?? []).find(
        (i) => i.slug === browseFilters.institutionSlug,
      ) ?? null,
    [institutions.data, browseFilters.institutionSlug],
  );
  const uniPillLabel = activeUni
    ? campusFilterLabel(activeUni)
    : activeInst
      ? activeInst.shortName
      : "University";
  const uniPillActive = activeUni != null || activeInst != null;

  useEffect(() => {
    const city = browseFilters.city?.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
    if (!browseFilters.q && !city && browseFilters.locationId) {
      const fallback = nearbyFallbackLabel(browseFilters.locationKind);
      setSearchVal(value => value || fallback);
      return;
    }
    setSearchVal(browseFilters.q ?? city ?? browseFilters.areas[0] ??
      (activeUni ? campusFilterLabel(activeUni) : activeInst ? activeInst.shortName : browseFilters.placeId ? 'Selected property' : ''));
  }, [browseFilters.q, browseFilters.city, browseFilters.placeId, browseFilters.locationId, browseFilters.locationKind, browseFilters.areas.join(','), browseFilters.campusId, activeUni?.id, activeInst?.slug]);

  const onCarouselOpenChange = useCallback((open: boolean) => {
    setCarouselOpen(open);
  }, []);
  const openListingFromMap = useCallback((listing: Listing) => {
    rememberPlacement({ ...listing, promotion: undefined });
    openMapListing(listing.id);
  }, [openMapListing]);
  // FlatList on web throws if this identity changes after mount.
  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: Array<{ isViewable?: boolean; item: MixedListingRow }> }) => {
      for (const row of viewableItems) {
        if (row.isViewable && row.item.kind !== "separator") {
          void recordFeaturedImpression(row.item.listing, "expo_viewport");
        }
      }
    },
  ).current;

  useEffect(() => {
    if (viewMode !== "map") {
      setCarouselOpen(false);
      setMapSearchOpen(false);
    }
  }, [viewMode]);

  useEffect(() => {
    if (appliedProfileCampus.current) return;
    if (Object.values(params).some(Boolean) || browse.prefs || browse.open) {appliedProfileCampus.current=true;return;}
    const slug = user?.campus?.slug;
    if (!slug) return;
    appliedProfileCampus.current = true;
    setBrowseFilters(prev => ({...prev, universitySlugs:[slug], institutionSlug:user?.campus?.institutionSlug ?? null}));
    setSort("distance");
  }, [user?.campus?.slug, params, browse.prefs]);
  const { filters: deferredFilters, mode: deferredMode, sort: deferredSort, prefs: deferredPrefs } = browse.deferred;

  const apiSort = useMemo(() => {
    return deferredSort === "rent_asc" ? "price_asc" : deferredSort === "rent_desc" ? "price_desc" : deferredSort;
  }, [deferredSort]);

  const listFilters = useMemo(
    () => ({ ...toListFilters(deferredMode, deferredFilters, apiSort), matcher: deferredPrefs ?? undefined }),
    [deferredMode, deferredFilters, apiSort, deferredPrefs]
  );

  const listingsQuery = useSearchListings(listFilters, viewMode === "map");
  useBrowseAnalytics({ filters: deferredFilters, current: browseFilters, mode: viewMode, sort: deferredSort, source: browse.analyticsSource, revision: browse.applyRevision, count: listingsQuery.data?.pagination.totalMatching, fetching: listingsQuery.isFetching, visible: isFocused, filtersOpen, surface: "sheet" });
  const browseMapListings = useMemo(
    () => listingsQuery.mapListings.map((listing) => ({ ...listing, promotion: undefined })),
    [listingsQuery.mapListings],
  );
  const [pullRefreshing, setPullRefreshing] = useState(false);
  const locationError = isSearchLocationError(listingsQuery.error);
  const connection = useConnectionLoadState({
    isLoading: listingsQuery.isLoading,
    isError: listingsQuery.isError && !locationError,
    error: listingsQuery.error,
    fetchStatus: listingsQuery.fetchStatus,
    hasData: listingsQuery.data !== undefined,
    onRetry: () => listingsQuery.refetch({ cancelRefetch: false }),
  });
  const refreshFromPull = async () => {
    // iOS moves the list when the native refresh control starts programmatically.
    setPullRefreshing(true);
    try {
      await connection.handleRetry();
    } finally {
      setPullRefreshing(false);
    }
  };
  const rawListings = listingsQuery.data?.listings ?? [];
  const featured = listingsQuery.data?.featured ?? [];
  const ranked = { matches: listingsQuery.data?.matches ?? {} };
  const matching = deferredSort === "match" && !!deferredPrefs;
  const listings = rawListings;
  const widening = listingsQuery.data?.widening ?? { strictCount: 0, alternativeCount: 0, labels: [], shortfall: true };
  const openMatcher = () => { closeSheets(); setViewMode("list"); browse.setOpen(true); };
  useEffect(() => {
    if (!browse.open) return;
    closeSheets();
    setViewMode("list");
  }, [browse.open, closeSheets]);
  useEffect(() => { if(browse.applyRevision) {setViewMode("list");setSearchVal("");carouselScroll.listRef.current?.scrollToOffset({offset:0,animated:false});} }, [browse.applyRevision]);
  useEffect(() => {if(browse.prefs?.location?.value.center)setFocusPoint(browse.prefs.location.value.center);}, [browse.prefs]);
  const campuses = useMemo(
    () =>
      mergeCampusPins(
        listingsQuery.data?.campuses ?? [],
        campusPinsFromInstitution(activeInst),
      ),
    [listingsQuery.data?.campuses, activeInst],
  );

  const isUniversityMode =
    deferredMode === "university" &&
    (deferredFilters.universitySlugs.length > 0 ||
      Boolean(deferredFilters.campusId) ||
      Boolean(deferredFilters.institutionSlug));

  const processedListings = useMemo(() => [...featured, ...listings], [featured, listings]);

  const activeUniversityLabel = activeUni
    ? campusFilterLabel(activeUni)
    : activeInst
      ? activeInst.shortName
      : "";
  const browseRows: MixedListingRow[] = useMemo(
    () =>
      withCampusDistanceSeparator(processedListings, {
        enabled:
          isUniversityMode &&
          deferredSort === "distance" &&
          (activeUni != null || activeInst != null),
        universityLabel: activeUniversityLabel,
      }),
    [processedListings, isUniversityMode, deferredSort, activeUni, activeInst, activeUniversityLabel],
  );
  const showDistanceSplit =
    isUniversityMode &&
    deferredSort === "distance" &&
    (activeUni != null || activeInst != null);
  const nearby = browseFilters.locationId ? listingsQuery.data?.searchResolution?.nearby ?? null : null;
  const areaFallback = listingsQuery.data?.searchResolution?.areaFallback ?? null;
  const resultsHeading =
    showDistanceSplit && (activeUni || activeInst)
      ? campusResultsHeading({ listings: processedListings })
      : nearby
        ? nearbyResultsLabel(nearby)
        : areaFallback
          ? areaNearbyFallbackLabel(areaFallback)
          : null;
  const resultsTitle = activeUniversityLabel
    ? `Student Accommodations near ${activeUniversityLabel}`
    : nearby
      ? `Student Accommodations near ${nearby.label.en}`
      : areaFallback
        ? `Places near ${areaFallback.label.en}`
        : null;

  const clearAllFilters = useCallback(() => {
    setSearchVal("");
    setFocusPoint(null);
    setMapFocusListing(null);
    browse.clear();
    setSort("newest");
    setMode("university");
    closeSheets();
  }, [closeSheets, browse.clear]);

  const badgeCount = browseFilterBadgeCount(browseFilters, mode);
  const filtersActive = badgeCount > 0 || sort !== "newest";

  const searchField = (
    <SearchAutocomplete
      value={searchVal}
      onChangeText={setSearchVal}
      placeholder="Search area, university, listing…"
      onSelect={applySuggestion}
      onSubmitText={applyTextQuery}
      onClear={resetSearch}
      containerStyle={{ flex: 1 }}
    />
  );

  return (
    <CarouselListScrollContext.Provider value={carouselScroll.value}>
    <StatusBar barStyle="dark-content" />
    <MatcherSheet
      visible={browse.open}
      filters={browseFilters}
      applied={browse.prefs}
      firstName={user?.firstName}
      onClose={() => browse.setOpen(false)}
      onApply={browse.apply}
    />
    <View
      style={[
        styles.container,
        viewMode === "map" ? { paddingTop: 0 } : { paddingTop: insets.top },
        Platform.OS === "web" ? styles.webFill : null,
      ]}
    >
      
      {viewMode !== "map" ? (
      <>
      {/* SEARCH HEADER */}
      <View style={styles.header}>
        <Pressable
          onPress={() => safeBack("/(renter)/(tabs)/(explore)" as never)}
          style={({ pressed }) => [
            styles.headerIconBtn,
            pressed && styles.headerIconBtnPressed,
          ]}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={24} color={Studently.color.ink} />
        </Pressable>

        <View style={[styles.searchBar, { zIndex: 50, overflow: "visible" }]}>
          {searchField}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            badgeCount > 0 ? `Filters, ${badgeCount} active` : "Filters"
          }
          onPress={openFilters}
          hitSlop={6}
          style={({ pressed }) => [
            styles.headerIconBtn,
            pressed && styles.headerIconBtnPressed,
          ]}
        >
          <Ionicons
            name="options-outline"
            size={22}
            color={Studently.color.ink}
          />
          {badgeCount > 0 ? (
            <View style={styles.headerFilterBadge}>
              <Text style={styles.headerFilterBadgeText}>{badgeCount}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      {/* HORIZONTAL FILTERS RAIL */}
      <View style={styles.filterRailContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRail}
        >
          {/* University */}
          <Pressable
            onPress={openUni}
            style={[styles.filterPill, uniPillActive && styles.filterPillActive]}
          >
            <Ionicons
              name="school-outline"
              size={15}
              color={uniPillActive ? "#ffffff" : Studently.color.inkMuted}
            />
            <Text
              style={[styles.filterPillLabel, uniPillActive && styles.filterPillLabelActive]}
              numberOfLines={1}
            >
              {uniPillLabel}
            </Text>
          </Pressable>

          {/* Sort */}
          <Pressable
            onPress={openSort}
            style={[styles.filterPill, sort !== "newest" && styles.filterPillActive]}
          >
            <Ionicons
              name="swap-vertical-outline"
              size={15}
              color={sort !== "newest" ? "#ffffff" : Studently.color.inkMuted}
            />
            <Text style={[styles.filterPillLabel, sort !== "newest" && styles.filterPillLabelActive]}>
              {SORT_OPTIONS.find((o) => o.value === sort)?.label || "Sort"}
            </Text>
          </Pressable>

          {/* Budget Quick Info */}
          {(browseFilters.minRentUsd != null || browseFilters.maxRentUsd != null) ? (
            <Pressable
              onPress={openFilters}
              style={[styles.filterPill, styles.filterPillActive]}
            >
              <Text style={[styles.filterPillLabel, styles.filterPillLabelActive]}>
                {browseFilters.minRentUsd != null && browseFilters.maxRentUsd != null
                  ? `$${browseFilters.minRentUsd}–$${browseFilters.maxRentUsd}`
                  : browseFilters.maxRentUsd != null
                  ? `Under $${browseFilters.maxRentUsd}`
                  : `From $${browseFilters.minRentUsd}`}
              </Text>
            </Pressable>
          ) : null}

          {/* Room Type Quick Info */}
          {browseFilters.listingTypes.length > 0 ? (
            <Pressable
              onPress={openFilters}
              style={[styles.filterPill, styles.filterPillActive]}
            >
              <Text style={[styles.filterPillLabel, styles.filterPillLabelActive]}>
                {browseFilters.listingTypes.length === 1
                  ? browseFilters.listingTypes[0] === "private_room"
                    ? "Private Room"
                    : "Entire Flat"
                  : "Multiple Types"}
              </Text>
            </Pressable>
          ) : null}

          {/* Electricity Quick Info */}
          {browseFilters.electricity.length > 0 ? (
            <Pressable
              onPress={openFilters}
              style={[styles.filterPill, styles.filterPillActive]}
            >
              <View style={styles.filterPillLabelRow}>
                <Zap size={13} color="#FFFFFF" strokeWidth={2} />
                <Text style={[styles.filterPillLabel, styles.filterPillLabelActive]}>
                  Utilities Active
                </Text>
              </View>
            </Pressable>
          ) : null}

          {filtersActive ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear all filters"
              onPress={clearAllFilters}
              style={styles.clearFiltersPill}
            >
              <Ionicons
                name="close"
                size={14}
                color={Studently.color.primary}
              />
              <Text style={styles.clearFiltersPillLabel}>Clear all</Text>
            </Pressable>
          ) : null}

        </ScrollView>
      </View>
      </>
      ) : null}

      {/* SEARCH RESULTS LIST / MAP VIEW */}
      {viewMode === "map" ? (
        <Modal
          visible={viewMode === "map" && isFocused}
          animationType="none"
          presentationStyle="fullScreen"
          statusBarTranslucent
          onShow={() => setMapModalShown(true)}
          onRequestClose={() => {
            setFiltersOpen(false);
            setMapSearchOpen(false);
            setMapListingStack([]);
            setMapFocusListing(null);
            setViewMode("list");
          }}
        >
          <View style={styles.mapScreen}>
            {mapModalShown ? (
            <ListingBrowseMap
              listings={browseMapListings}
              campuses={campuses}
              universityMode={isUniversityMode}
              focusCampusSlug={resolveFocusCampusSlug(
                activeUniSlug,
                activeInst,
              )}
              focusPoint={
                isUniversityMode
                  ? null
                  : focusPoint
              }
              focusListingRequest={mapFocusListing}
              onSelectCampus={switchMapCampus}
              loading={listingsQuery.mapLoading}
              fillContainer
              hintBottom={
                Platform.OS === "android" || Platform.OS === "web"
                  ? mapPillBottom + 72
                  : undefined
              }
              onCarouselOpenChange={onCarouselOpenChange}
              onOpenListing={openListingFromMap}
            />
            ) : null}
            {!carouselOpen ? (
              <View
                style={[styles.mapChrome, { paddingTop: insets.top + 8, pointerEvents: "box-none" }]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Search"
                  onPress={() => setMapSearchOpen(true)}
                  style={styles.mapChromeBtn}
                >
                  <Ionicons name="search" size={20} color={Studently.color.ink} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    badgeCount > 0 ? `Filters, ${badgeCount} active` : "Filters"
                  }
                  onPress={() => setFiltersOpen(true)}
                  style={styles.mapChromeBtn}
                >
                  <Ionicons name="options-outline" size={20} color={Studently.color.ink} />
                  {badgeCount > 0 ? (
                    <View style={styles.mapFilterBadge}>
                      <Text style={styles.mapFilterBadgeText}>{badgeCount}</Text>
                    </View>
                  ) : null}
                </Pressable>
              </View>
            ) : null}
            {!carouselOpen ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Show list view"
                onPress={() => {
                  setMapListingStack([]);
                  setMapFocusListing(null);
                  setFiltersOpen(false);
                  setMapSearchOpen(false);
                  setViewMode("list");
                }}
                style={({ pressed }) => [
                  styles.floatingPill,
                  { bottom: mapPillBottom },
                  pressed && styles.floatingPillPressed,
                ]}
              >
                <Ionicons name="list" size={18} color="#ffffff" />
                <Text style={styles.floatingPillText}>List</Text>
              </Pressable>
            ) : null}
          </View>
          <BrowseFiltersPanel
            visible={filtersOpen}
            variant="sheet"
            mode={mode}
            applied={browseFilters}
            priceHistogram={listingsQuery.priceHistogram}
            universities={universities.data ?? []}
            universitiesLoading={universities.isLoading}
            sort={sort}
            sortOptions={SORT_OPTIONS.filter(o=>o.value!=="match" || !!browse.prefs)}
            onSortChange={(value) => setSort(value as BrowseSortKey)}
            onClose={() => setFiltersOpen(false)}
            onApply={(next) => {
              trackFilterUse(browseFilters, next, viewMode);
              setFiltersOpen(false);
              startTransition(() => {
                setMapFocusListing(null);
                setBrowseFilters(next);
                setMode("university");
                if (next.universitySlugs.length > 0 && browse.sort !== "match") setSort("distance");
              });
            }}
          />
          <Modal
            visible={mapSearchOpen}
            animationType="fade"
            transparent
            statusBarTranslucent
            onRequestClose={() => setMapSearchOpen(false)}
          >
            <View style={styles.mapSearchOverlay}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss search"
                style={StyleSheet.absoluteFill}
                onPress={() => setMapSearchOpen(false)}
              />
              <View style={[styles.mapSearchBarWrap, { paddingTop: insets.top + 8, zIndex: 60, overflow: "visible" }]}>
                {searchField}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close search"
                  onPress={() => setMapSearchOpen(false)}
                  style={styles.mapSearchClose}
                >
                  <Ionicons name="close" size={22} color={Studently.color.ink} />
                </Pressable>
              </View>
            </View>
          </Modal>
          <Modal
            visible={mapListingId != null}
            animationType="slide"
            presentationStyle="fullScreen"
            onRequestClose={popMapListing}
          >
            {mapListingId ? (
              <RenterListingDetailScreen
                listingId={mapListingId}
                onClose={popMapListing}
                onSelectListing={pushMapListing}
              />
            ) : null}
          </Modal>
        </Modal>
      ) : connection.phase === "skeleton" ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: listBottomClearance }}
        >
          <MobileSearchSkeleton count={3} />
        </ScrollView>
      ) : locationError ? (
        <View style={styles.centerContainer}>
          <UnknownLocationState onClear={() => { setSearchVal(browse.filters.q ?? ''); setFocusPoint(null); browse.clearLocation(); }} />
        </View>
      ) : connection.phase === "offline_error" ||
        connection.phase === "server_error" ||
        connection.phase === "client_error" ? (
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
      ) : processedListings.length === 0 ? (
        <ScrollView contentContainerStyle={{padding:20}}>
          {deferredPrefs ? <MatchSummaryBar prefs={deferredPrefs} count={0} widening={widening} onEdit={openMatcher} onStop={browse.stop} onClear={clearAllFilters} onMatch={()=>setSort("match")} matching={matching} loading={false} focusRevision={browse.applyRevision} /> : null}
          <WebEmptyState
            icon="search-outline"
            title="No student homes found"
            message="No results match your search parameters. Try widening your area or clearing a few filters."
            actionLabel="Clear Filters"
            onAction={clearAllFilters}
          />
        </ScrollView>
      ) : (
        <View
          ref={feedScroller.stageRef}
          collapsable={false}
          onLayout={feedScroller.onStageLayout}
          style={styles.listFadeWrap}
        >
        <ContentFadeReveal style={styles.listFadeWrap}>
        <HideIosTabScrollFade style={styles.listFadeWrap}>
        <FlatList
          ref={carouselScroll.listRef}
          data={browseRows}
          onScroll={feedScroller.onFeedScroll}
          scrollEventThrottle={16}
          onContentSizeChange={feedScroller.onFeedContentSizeChange}
          viewabilityConfig={VIEWABILITY_CONFIG}
          onViewableItemsChanged={onViewableItemsChanged}
          keyExtractor={(item) =>
            item.kind === "separator"
              ? campusFarSeparatorKey(item.km)
              : item.listing.id
          }
          ListHeaderComponent={
            <>{deferredPrefs ? <MatchSummaryBar prefs={deferredPrefs} count={listingsQuery.data?.pagination.totalMatching ?? 0} widening={widening} onEdit={openMatcher} onStop={browse.stop} onClear={clearAllFilters} onMatch={()=>setSort("match")} matching={matching} loading={listingsQuery.isLoading || listingsQuery.isError} focusRevision={browse.applyRevision} /> : null}
            {resultsTitle && !matching ? (
              <View style={styles.resultsHeadingBlock}>
                <LText variant="subtitle" style={styles.resultsTitle}>
                  {resultsTitle}
                </LText>
                {resultsHeading ? (
                  <LText variant="caption" tone="muted" style={styles.resultsSub}>
                    {resultsHeading}
                  </LText>
                ) : null}
              </View>
            ) : null}</>
          }
          ListFooterComponent={listingsQuery.data ? <SearchPagination {...listingsQuery.data.pagination} loading={listingsQuery.isFetching} onPage={(page) => { listingsQuery.setPage(page); carouselScroll.listRef.current?.scrollToOffset({offset:0,animated:false}); }} /> : null}
          renderItem={({ item }) =>
            item.kind === "separator" ? (
              <CampusFarSeparator label={item.label} />
            ) : (
              <View style={styles.cardContainer}>
                {item.listing.id === featured[0]?.id ? <LText variant="subtitle">Featured</LText> : null}
                {featured.length > 0 && item.listing.id === listings[0]?.id ? <LText variant="subtitle">All results</LText> : null}
                <ListingResultCard
                  listing={item.listing}
                  variant="grid"
                  badgeOverflow="scroll-x"
                  badgeLimit={null}
                  match={matching ? ranked.matches[item.listing.id] : undefined}
                  onOpenMap={openMapWithListing}
                />
              </View>
            )
          }
          contentContainerStyle={[styles.listContent, { paddingBottom: listBottomClearance }]}
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled
          directionalLockEnabled
          refreshing={pullRefreshing}
          onRefresh={refreshFromPull}
        />
        </HideIosTabScrollFade>
        </ContentFadeReveal>
        </View>
      )}

      {/* FLOATING MAP TOGGLE — list only; hidden while loading skeletons or connection errors */}
      {viewMode === "list" && connection.phase === "ready" ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Show map view"
        onPress={() => {
          closeSheets();
          setMapFocusListing(null);
          setViewMode("map");
        }}
        style={({ pressed }) => [
          styles.floatingPill,
          { bottom: floatingPillBottom },
          pressed && styles.floatingPillPressed,
        ]}
      >
        <Ionicons name="map" size={18} color="#ffffff" />
        <Text style={styles.floatingPillText}>Map</Text>
      </Pressable>
      ) : null}

      {/* FILTERS DRAWER PANEL */}
      <BrowseFiltersPanel
        visible={filtersOpen && viewMode !== "map"}
        variant="drawer"
        mode={mode}
        applied={browseFilters}
        priceHistogram={listingsQuery.priceHistogram}
        universities={universities.data ?? []}
        universitiesLoading={universities.isLoading}
        onClose={() => setFiltersOpen(false)}
        onApply={(next) => {
          trackFilterUse(browseFilters, next, viewMode);
          setFiltersOpen(false);
          startTransition(() => {
            setBrowseFilters(next);
            setMode("university");
            if (next.universitySlugs.length > 0 && browse.sort !== "match") setSort("distance");
          });
        }}
      />

      {/* SORT BOTTOM SHEET */}
      <FilterSheet
        visible={sortOpen}
        onClose={() => setSortOpen(false)}
        dismissLabel="Dismiss sort"
      >
        <View style={styles.sheetHeader}>
          <LText variant="subtitle" style={{ fontWeight: "700" }}>
            Sort listings by
          </LText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close sort"
            onPress={() => setSortOpen(false)}
            hitSlop={8}
          >
            <Ionicons name="close" size={24} color={Studently.color.ink} />
          </Pressable>
        </View>
        <View style={styles.sheetOptions}>
          {SORT_OPTIONS.filter(o=>o.value!=="match" || !!browse.prefs).map((opt) => {
            const active = sort === opt.value;
            return (
              <Pressable
                key={opt.value}
                style={[styles.sheetOption, active && styles.sheetOptionActive]}
                onPress={() => {
                  setSort(opt.value);
                  setSortOpen(false);
                }}
              >
                <LText
                  style={[
                    styles.sheetOptionLabel,
                    active && styles.sheetOptionLabelActive,
                  ]}
                >
                  {opt.label}
                </LText>
                {active ? (
                  <Ionicons name="checkmark" size={18} color={Studently.color.primary} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </FilterSheet>

      {/* UNIVERSITY SELECTOR BOTTOM SHEET */}
      <FilterSheet
        visible={uniOpen}
        onClose={() => setUniOpen(false)}
        dismissLabel="Dismiss university picker"
      >
        <View style={styles.sheetHeader}>
          <View style={{ gap: 2, flex: 1 }}>
            <LText variant="subtitle" style={{ fontWeight: "700" }}>
              Select university
            </LText>
            <LText variant="caption" tone="muted">
              Search, then pick a campus
            </LText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close university picker"
            onPress={() => setUniOpen(false)}
            hitSlop={8}
          >
            <Ionicons name="close" size={24} color={Studently.color.ink} />
          </Pressable>
        </View>

        <ScrollView
          style={styles.uniSheetScroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.sheetOptions}>
            <UniversityCampusFilter
              hideHeading
              selectedCampusSlug={activeUni?.slug ?? activeUniSlug}
              selectedInstitutionSlug={
                browseFilters.institutionSlug ?? activeUni?.institutionSlug ?? null
              }
              onSelectInstitutionSlug={(slug) => {
                setBrowseFilters((prev) => ({
                  ...prev,
                  institutionSlug: slug,
                  universitySlugs: [],
                  campusId: null,
                }));
                setMode("university");
              }}
              onSelectAll={() => {
                setBrowseFilters((prev) => ({
                  ...prev,
                  universitySlugs: [],
                  institutionSlug: null,
                  campusId: null,
                }));
                setMode("university");
                setUniOpen(false);
              }}
              onSelectCampusSlug={(slug) => {
                if (slug) {
                  setUniOpen(false);
                  startTransition(() => {
                    setBrowseFilters((prev) => ({
                      ...prev,
                      universitySlugs: [slug],
                      campusId: null,
                    }));
                    setMode("university");
                    if (browse.sort !== "match") setSort("distance");
                  });
                } else {
                  startTransition(() => {
                    setBrowseFilters((prev) => ({
                      ...prev,
                      universitySlugs: [],
                      campusId: null,
                    }));
                  });
                }
              }}
            />
          </View>
        </ScrollView>
      </FilterSheet>

    </View>
    </CarouselListScrollContext.Provider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  webFill: {
    height: "100%",
    minHeight: 0,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    gap: 10,
    zIndex: 50,
    overflow: "visible",
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  headerIconBtnPressed: {
    backgroundColor: "#F1F5F9",
  },
  headerFilterBadge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Studently.color.primary,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  headerFilterBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontFamily: Studently.type.bodyBold,
    fontWeight: "700",
  },
  searchBar: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "transparent",
    borderRadius: 24,
    paddingHorizontal: 0,
    minHeight: 46,
    overflow: "visible",
    zIndex: 50,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: Studently.type.body,
    fontSize: 14,
    color: Studently.color.ink,
    height: "100%",
  },
  clearBtn: {
    padding: 4,
  },
  filterRailContainer: {
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    backgroundColor: "#ffffff",
    paddingVertical: 8,
  },
  filterRail: {
    paddingHorizontal: 16,
    gap: 8,
  },
  filterPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingLeft: 14,
    paddingRight: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "#EEF1F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  clearFiltersPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: Studently.color.primaryMist,
    borderWidth: 1,
    borderColor: Studently.color.primary,
  },
  clearFiltersPillLabel: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 12,
    color: Studently.color.primary,
    fontWeight: "600",
  },
  filterPillActive: {
    backgroundColor: Studently.color.primary,
    borderColor: Studently.color.primary,
  },
  filterPillLabel: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 12,
    color: Studently.color.inkMuted,
  },
  filterPillLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  filterPillLabelActive: {
    color: "#ffffff",
    fontWeight: "600",
  },
  centerContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  connectionErrorScroll: {
    flexGrow: 1,
    justifyContent: "flex-start",
  },
  listFadeWrap: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 80,
  },
  resultsHeadingBlock: {
    marginBottom: 12,
    gap: 4,
  },
  resultsTitle: {
    fontWeight: "700",
  },
  resultsSub: {
    fontSize: 14,
  },
  cardContainer: {
    marginBottom: 16,
    width: "100%",
  },
  sheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(18,24,38,0.4)",
    justifyContent: "flex-end",
  },
  sheetDismiss: {
    flex: 1,
  },
  sheet: {
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 20,
    gap: 16,
  },
  uniSheetScroll: {
    maxHeight: 220,
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    paddingBottom: 12,
  },
  sheetOptions: {
    gap: 6,
  },
  sheetOption: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  sheetOptionActive: {
    backgroundColor: Studently.color.primaryMist,
  },
  sheetOptionLabel: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 14,
    color: Studently.color.ink,
  },
  sheetOptionLabelActive: {
    color: Studently.color.primary,
    fontWeight: "600",
  },
  mapContainer: {
    flex: 1,
    position: "relative",
  },
  mapScreen: {
    flex: 1,
  },
  mapChrome: {
    position: "absolute",
    top: 0,
    left: 12,
    right: 12,
    zIndex: 500,
    flexDirection: "row",
    justifyContent: "space-between",
    pointerEvents: "box-none",
  },
  mapChromeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    ...studentlyShadow({ y: 2, blur: 8, opacity: 0.16, elevation: 4 }),
  },
  mapFilterBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#C23B2E",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  mapFilterBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontFamily: Studently.type.bodyBold,
    fontWeight: "700",
  },
  mapSearchOverlay: {
    flex: 1,
    backgroundColor: "rgba(18,24,38,0.35)",
  },
  mapSearchBarWrap: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingHorizontal: 12,
    zIndex: 60,
    overflow: "visible",
  },
  mapSearchClose: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  floatingPill: {
    position: "absolute",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#111928",
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 24,
    ...studentlyShadow({ color: "#000000", y: 4, blur: 10, opacity: 0.25, elevation: 8 }),
    zIndex: 99,
  },
  floatingPillPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
  floatingPillText: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 14,
    color: "#ffffff",
    fontWeight: "700",
  },
});
