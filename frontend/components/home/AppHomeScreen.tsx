import React, { useState, useEffect, useMemo, useRef } from "react";
import { track } from "@/features/analytics/analytics";
import {
  Animated,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
  TextInput,
  Pressable,
  useWindowDimensions,
  Linking,
  Platform,
} from "react-native";
import { Image } from "expo-image";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import Svg, { Path } from "react-native-svg";
import { ProductSwitchControl } from "@/components/campus/ProductSwitchControl";
import { InstitutionCampusPicker } from "@/components/auth/InstitutionCampusPicker";
import { StudentlyAuthModal } from "@/components/auth/StudentlyAuthModal";
import { StudentlyLogo } from "@/components/common/StudentlyLogo";
import { HideIosTabScrollFade } from "@/components/ui/HideIosTabScrollFade";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { openCreateListing } from "@/features/auth/useEnsureSession";
import { useHostingNavState } from "@/features/listings/useHostingNavState";
import { api } from "@/lib/api";
import { studentlyShadow } from "@/lib/studentlyShadow";
import type { User } from "@/types/user";
import { Studently } from "@/constants/theme";
import { MOBILE_FOOTER_CLEARANCE, MOBILE_FOOTER_MAX_WIDTH } from "@/constants/mobileNavConfig";
import { LText } from "@/components/lister/Typography";
import { SearchAutocomplete } from "@/components/search/SearchAutocomplete";
import {
  CAMPUS_CATALOG,
  LOCATION_COVERAGE,
  formatFloorPlus,
} from "@/constants/campusCatalogStats";
import { browseSearchParams, type BrowseDestination } from "@/lib/browseSearchUrl";
import { searchDestination } from '@/features/search/selection';
import {
  summarizeLocationCoverage,
  useLocationTree,
} from "@/features/search/useSearchLocations";
import { useInstitutions } from "@/features/universities/useInstitutions";
import {
  buildHomeUniversityTiles,
  HOME_UNIVERSITY_PAGE_SIZE,
  paginateHomeUniversities,
  summarizeHomeUniversityCatalog,
} from "@/features/universities/homeUniversities";
import {
  AREA_REGIONS,
  DIRECTORY_AREAS,
  DIRECTORY_UNIS,
  HERO,
  HOME_DISCOVER_TABS,
  PROMO_CARDS,
  RAIL_PILLS,
  STEPS,
  TESTIMONIALS,
  VALUE_PROPS,
  type HomeDiscoverTabId,
} from "@/components/web/home/homeData";
import { HomePropertyCardNative } from "@/components/listings/detail/HomePropertyCardNative";
import { InstitutionLogo } from "@/components/universities/InstitutionLogo";
import { useHomeAreas } from "@/features/listings/useHomeAreas";
import {
  formatAreaCardMeta,
  HOME_AREA_MAX_ITEMS,
  HOME_AREA_PAGE_SIZE,
  paginateHomeAreas,
  type HomeAreaTile,
} from "@/features/listings/homeAreas";
import { useHomePopular } from "@/features/listings/useHomePopular";
import { useListings } from "@/features/listings/useListings";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { ConnectionErrorState } from "@/components/network/ConnectionErrorState";
import { ContentFadeReveal, ExploreRailSkeleton } from "@/components/network/SkeletonPulse";
import { useNetwork } from "@/features/network/NetworkProvider";
import { useConnectionLoadState } from "@/features/network/useConnectionLoadState";
import { classifyRequestError } from "@/lib/networkError";

const HOME_LISTING_LIMIT = 10;

/** NativeTabs + groups: `/search` is unmatched at root (hits +not-found). */
const SEARCH_PATH = "/(renter)/(tabs)/(explore)/search" as const;

/** Shallow white arch behind the floating search, like the mobile reference. */
const HERO_CURVE = 28;

/** Minimum pill height; normal flow accommodates larger accessibility text. */
const HERO_SEARCH_PILL = 56;

/** Half the search pill overlaps the photo's lower edge. */
const HERO_SEARCH_OVERLAP = 28;

/**
 * The photo ends lower at the sides; the white page rises gently in the middle.
 */
function HeroBottomCurve({ width }: { width: number }) {
  const depth = HERO_CURVE;
  const d = [
    `M0,${depth}`,
    `Q${width / 2},${-depth} ${width},${depth}`,
    `L${width},${depth + 1} L0,${depth + 1} Z`,
  ].join(" ");
  return (
    <Svg
      width={width}
      height={depth}
      style={styles.heroCurve}
      pointerEvents="none"
    >
      <Path d={d} fill="#ffffff" />
    </Svg>
  );
}

function pushSearch(params?: BrowseDestination) {
  router.push({
    pathname: SEARCH_PATH,
    params: browseSearchParams(params ?? {}),
  } as never);
}

function AreaCityCardMobile({
  name,
  meta,
  image,
  width,
  height,
  onPress,
}: {
  name: string;
  meta: string | null;
  image: string | null;
  width: number;
  height: number;
  onPress: () => void;
}) {
  const uri = resolveMediaUrl(image);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  const hasImage = !!uri && !failed;
  const iconWellSize = Math.min(54, Math.round(width * 0.34));

  return (
    <Pressable
      onPress={onPress}
      testID={`mobile-home-area-card-${name}`}
      accessibilityRole="button"
      accessibilityLabel={meta ? `${name} — ${meta}` : name}
      style={[areaCardStyles.card, { width, height }]}
    >
      {hasImage ? (
        <View style={areaCardStyles.photoFrame}>
          <Image
            source={{ uri: uri! }}
            onError={() => setFailed(true)}
            style={{ width, height }}
            contentFit="cover"
          />
          <LinearGradient
            colors={["rgba(18,24,38,0)", "rgba(18,24,38,0.34)", "rgba(18,24,38,0.82)"]}
            locations={[0.25, 0.62, 1]}
            style={areaCardStyles.photoOverlay}
          />
          <View style={areaCardStyles.photoTextWrap}>
            <Text style={areaCardStyles.photoName} numberOfLines={2}>
              {name}
            </Text>
            {meta ? (
              <Text style={areaCardStyles.photoMeta} numberOfLines={1}>
                {meta}
              </Text>
            ) : null}
          </View>
        </View>
      ) : (
        <LinearGradient
          colors={["#FFF6F7", "#FFFFFF", "#FDF9FA"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={areaCardStyles.fallbackFill}
        >
          <View
            style={[
              areaCardStyles.iconWell,
              {
                width: iconWellSize,
                height: iconWellSize,
                borderRadius: iconWellSize / 2,
              },
            ]}
          >
            <Ionicons
              name="location-outline"
              size={Math.round(iconWellSize * 0.46)}
              color={Studently.color.primary}
            />
          </View>
          <View style={areaCardStyles.textStack}>
            <Text style={areaCardStyles.fallbackName} numberOfLines={2}>
              {name}
            </Text>
            {meta ? (
              <Text style={areaCardStyles.fallbackMeta} numberOfLines={1}>
                {meta}
              </Text>
            ) : null}
          </View>
        </LinearGradient>
      )}
    </Pressable>
  );
}

export default function RenterNewHomeScreen() {
  const { user, isSignedIn, isLoading: authLoading, refreshUser } =
    useAuthSession();
  const campusLabel = user?.campus
    ? user.campus.displayName ||
      `${user.campus.institutionShortName ?? ""} — ${user.campus.name}`.replace(
        /^ — /,
        "",
      )
    : null;
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scrollY = useRef(new Animated.Value(0)).current;
  const [heroBox, setHeroBox] = useState({ width: 0, height: 0 });
  const searchHeaderTop = insets.top + 8;
  const searchStickOffset = Math.max(
    1,
    heroBox.height - HERO_SEARCH_OVERLAP - searchHeaderTop,
  );
  const searchHeaderOpacity = scrollY.interpolate({
    inputRange: [Math.max(0, searchStickOffset - 16), searchStickOffset],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  const [discoverTab, setDiscoverTab] = useState<HomeDiscoverTabId>("areas");
  const [areaPage, setAreaPage] = useState(0);
  const areaScrollRef = useRef<ScrollView>(null);
  const [uniPage, setUniPage] = useState(0);
  const uniScrollRef = useRef<ScrollView>(null);
  const [railPill, setRailPill] = useState<string>("All areas");
  const railScrollRef = useRef<ScrollView>(null);
  const [dirTab, setDirTab] = useState<"areas" | "unis">("areas");
  const [searchQuery, setSearchQuery] = useState("");
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [campusPromptDismissed, setCampusPromptDismissed] = useState(false);
  useEffect(() => {
    if (!authLoading && isSignedIn && !user?.campusId && !campusPromptDismissed && !authModalOpen)
      track("onboarding_step_viewed", { flow: "post_signup_campus", step_index: 0, step_id: "campus_prompt" });
  }, [authLoading, isSignedIn, user?.campusId, campusPromptDismissed, authModalOpen]);
  const dismissCampusPrompt = () => {
    track("onboarding_abandoned", { flow: "post_signup_campus", last_step_index: 0, last_step_id: "campus_prompt", reason: "skip_now" });
    setCampusPromptDismissed(true);
  };
  const [campusSaving, setCampusSaving] = useState(false);
  const [campusError, setCampusError] = useState<string | null>(null);
  const { isOnline, reportOfflineFailure } = useNetwork();
  const institutions = useInstitutions();
  const locationTree = useLocationTree();
  const homeAreas = useHomeAreas();
  const homePopular = useHomePopular();
  const homeListings = useListings({
    sort: "newest",
    pageSize: HOME_LISTING_LIMIT,
    areas: railPill === "All areas" ? undefined : [railPill],
  });
  const homeConnection = useConnectionLoadState({
    isLoading: homeListings.isLoading,
    isError: homeListings.isError,
    error: homeListings.error,
    fetchStatus: homeListings.fetchStatus,
    hasData: homeListings.data !== undefined,
    onRetry: () => homeListings.refetch(),
  });

  useEffect(() => {
    railScrollRef.current?.scrollTo({ x: 0, animated: false });
  }, [railPill]);

  const areaTiles: HomeAreaTile[] = useMemo(() => {
    const ranked = homeAreas.data ?? [];
    if (ranked.length > 0) {
      return ranked.slice(0, HOME_AREA_MAX_ITEMS).map((a) => ({
        key: a.id,
        label: a.name,
        canonicalArea: a.canonicalArea,
        district: a.district,
        image: a.imageUrl ?? null,
        campusCount: a.campusCount,
        activeCount: a.activeCount,
        kind: "area" as const,
      }));
    }
    const live = homePopular.data?.areas ?? [];
    if (live.length > 0) {
      return live.slice(0, HOME_AREA_MAX_ITEMS).map((a) => ({
        key: a.name,
        label: a.name,
        canonicalArea: a.name,
        district: "",
        image: null,
        campusCount: 0,
        activeCount: a.count,
        kind: "area" as const,
      }));
    }
    return (AREA_REGIONS[0]?.areas ?? []).slice(0, 10).map((a) => ({
      key: a.name,
      label: a.name,
      canonicalArea: a.name,
      district: "",
      image: null,
      campusCount: 0,
      activeCount: 0,
      kind: "area" as const,
    }));
  }, [homeAreas.data, homePopular.data?.areas]);

  const areaPages = useMemo(
    () => paginateHomeAreas(areaTiles, HOME_AREA_PAGE_SIZE),
    [areaTiles],
  );

  const catalogSummary = useMemo(
    () => summarizeHomeUniversityCatalog(institutions.data),
    [institutions.data],
  );
  const campusCount = catalogSummary?.campuses ?? CAMPUS_CATALOG.campuses;
  const universityCount = catalogSummary?.universities ?? CAMPUS_CATALOG.universities;
  const locationCoverage = useMemo(
    () => summarizeLocationCoverage(locationTree.data) ?? LOCATION_COVERAGE,
    [locationTree.data],
  );

  const uniTiles = useMemo(
    () => buildHomeUniversityTiles(institutions.data ?? []),
    [institutions.data],
  );
  const uniPages = useMemo(
    () => paginateHomeUniversities(uniTiles, HOME_UNIVERSITY_PAGE_SIZE),
    [uniTiles],
  );

  useEffect(() => {
    if (discoverTab === "unis") {
      setUniPage(0);
      uniScrollRef.current?.scrollTo({ x: 0, animated: false });
    } else {
      setAreaPage(0);
      areaScrollRef.current?.scrollTo({ x: 0, animated: false });
    }
  }, [discoverTab]);

  useEffect(() => {
    if (areaPages.length > 0 && areaPage >= areaPages.length) {
      setAreaPage(0);
      areaScrollRef.current?.scrollTo({ x: 0, animated: false });
    }
  }, [areaPages.length, areaPage]);

  const railPills = useMemo(
    () => [
      "All areas",
      ...(homePopular.data?.areas.length
        ? homePopular.data.areas.map((area) => area.name)
        : RAIL_PILLS),
    ],
    [homePopular.data?.areas],
  );

  const railListings = useMemo(() => {
    const seen = new Set<string>();
    return [
      ...(homeListings.data?.featured ?? []),
      ...(homeListings.data?.listings ?? []),
    ]
      .filter((listing) => {
        if (seen.has(listing.id)) return false;
        seen.add(listing.id);
        return true;
      })
      .slice(0, HOME_LISTING_LIMIT);
  }, [homeListings.data]);

  const handleSearchQuick = (query: string, kind: "q" | "area" = "q") => {
    if (kind === "area") pushSearch({ areas: [query] });
    else pushSearch({ q: query });
  };

  const { showSwitchToHosting } = useHostingNavState();

  const handleBecomeAHost = () => {
    if (!isSignedIn) {
      setAuthModalOpen(true);
      return;
    }
    openCreateListing(router);
  };

  const handleSwitchToHosting = () => {
    if (!isSignedIn) {
      setAuthModalOpen(true);
      return;
    }
    router.replace("/(poster)/(tabs)" as never);
  };

  /** Always keep header CTA slot filled (old List Property). Label follows desktop host logic. */
  const hostCtaLabel = showSwitchToHosting
    ? "Switch to hosting"
    : "Become a host";
  const handleHostCta = showSwitchToHosting
    ? handleSwitchToHosting
    : handleBecomeAHost;

  const fitTileWidth = (width - 40 - 12) / 2; // two column with padding 20 and gap 12
  const carouselPageGap = 12;

  const areaPagePeek = areaPages.length > 1 ? 20 : 0;
  const areaPageWidth = Math.max(240, Math.floor(width - 40 - areaPagePeek));
  const areaCardWidth = Math.floor((areaPageWidth - 12) / 2);
  const areaCardHeight = Math.round(areaCardWidth * 0.96);
  const areaPageStep = areaPageWidth + carouselPageGap;
  const areaRangeStart =
    areaTiles.length === 0 ? 0 : areaPage * HOME_AREA_PAGE_SIZE + 1;
  const areaRangeEnd = Math.min(
    areaTiles.length,
    (areaPage + 1) * HOME_AREA_PAGE_SIZE,
  );

  const scrollToAreaPage = (nextPage: number) => {
    const clamped = Math.max(0, Math.min(areaPages.length - 1, nextPage));
    setAreaPage(clamped);
    const totalW =
      areaPages.length * areaPageWidth +
      Math.max(0, areaPages.length - 1) * carouselPageGap +
      40;
    const maxOffset = Math.max(0, totalW - width);
    const targetX =
      clamped === areaPages.length - 1 ? maxOffset : clamped * areaPageStep;
    areaScrollRef.current?.scrollTo({ x: targetX, animated: true });
  };

  const uniPageGap = carouselPageGap;
  const uniPagePeek = uniPages.length > 1 ? 20 : 0;
  const uniPageWidth = Math.max(240, Math.floor(width - 40 - uniPagePeek));
  const uniCardWidth = Math.floor((uniPageWidth - 12) / 2);
  const uniCardHeight = Math.round(uniCardWidth * 0.96);
  const uniPageStep = uniPageWidth + uniPageGap;
  const uniRangeStart = uniTiles.length === 0 ? 0 : uniPage * HOME_UNIVERSITY_PAGE_SIZE + 1;
  const uniRangeEnd = Math.min(uniTiles.length, (uniPage + 1) * HOME_UNIVERSITY_PAGE_SIZE);

  const scrollToUniPage = (nextPage: number) => {
    const clamped = Math.max(0, Math.min(uniPages.length - 1, nextPage));
    setUniPage(clamped);
    const totalW = uniPages.length * uniPageWidth + Math.max(0, uniPages.length - 1) * uniPageGap + 40;
    const maxOffset = Math.max(0, totalW - width);
    const targetX = clamped === uniPages.length - 1 ? maxOffset : clamped * uniPageStep;
    uniScrollRef.current?.scrollTo({ x: targetX, animated: true });
  };

  const webPhone = Platform.OS === "web" && width <= MOBILE_FOOTER_MAX_WIDTH;

  return (
    <View style={[styles.container, Platform.OS === "web" && styles.webFill]}>
      <HideIosTabScrollFade style={styles.scroll}>
      <Animated.ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          webPhone ? { paddingBottom: MOBILE_FOOTER_CLEARANCE } : null,
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="never"
        stickyHeaderIndices={[1]}
        removeClippedSubviews={false}
        scrollEventThrottle={16}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: Platform.OS !== "web" },
        )}
      >
        {/* HERO — photo with a bottom arc; search sits on the curve */}
        <View style={{ marginBottom: -(HERO_SEARCH_OVERLAP + searchHeaderTop) }}>
          <View
            style={styles.hero}
            onLayout={(e) => {
              const { width: w, height } = e.nativeEvent.layout;
              setHeroBox({ width: w, height });
            }}
          >
            {heroBox.width > 0 ? (
            <Image
              source={{ uri: HERO.heroImage }}
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                width: heroBox.width,
                height: heroBox.height,
              }}
              contentFit="cover"
            />
            ) : null}
            <LinearGradient
              colors={["rgba(18,24,38,0.28)", "rgba(18,24,38,0.55)", "rgba(18,24,38,0.2)"]}
              locations={[0, 0.42, 1] as const}
              style={styles.heroOverlay}
            />

            <View style={styles.heroTopContent}>
              <View style={styles.headerSpacer} />

              <View style={styles.brandRow}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <StudentlyLogo size={40} tone="white" />
                  <Text style={styles.brandText}>studently</Text>
                </View>
                <View style={styles.brandActions}>
                  <ProductSwitchControl
                    variant="toCampus"
                    style={styles.listBtn}
                    textStyle={styles.listBtnText}
                  />
                  <Pressable
                    onPress={handleHostCta}
                    style={styles.listBtn}
                    accessibilityRole="button"
                  >
                    <Text style={styles.listBtnText}>{hostCtaLabel}</Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.heroTextColumn}>
                <Text style={styles.heroTitleText}>
                  Save Big on Student Accommodation
                </Text>
                <Text style={styles.heroSubtitleText}>
                  {campusLabel
                    ? `Find a place near ${campusLabel}`
                    : "Best student accommodations near top Lebanese universities & neighborhoods"}
                </Text>
                <View style={styles.lowestPriceBadge}>
                  <Ionicons name="pricetag" size={14} color="#ffffff" />
                  <Text style={styles.lowestPriceText}>Lowest Price</Text>
                </View>
              </View>
            </View>

            {heroBox.width > 0 ? <HeroBottomCurve width={heroBox.width} /> : null}
          </View>
        </View>

        {/* Keep one input mounted as the native sticky header takes over. */}
        <View style={Platform.OS === "web" ? styles.webStickySearch : undefined}>
          <Animated.View
            pointerEvents="none"
            style={[styles.searchHeaderBackground, { opacity: searchHeaderOpacity }]}
          />
          <View style={[styles.searchHeaderContent, { paddingTop: searchHeaderTop }]}>
            <SearchAutocomplete
              variant="pill"
              barStyle={styles.heroSearchPill}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={
                campusLabel
                  ? `Near ${campusLabel}`
                  : "Search area, university, listing…"
              }
              onSelect={(s) => pushSearch(searchDestination(s))}
              onSubmitText={(q) => pushSearch({q})}
              onClear={() => setSearchQuery("")}
            />
          </View>
        </View>

        {/* COMPACT STATS ROW (No large card box shadows, pure minimalist columns like Amber) */}
        <View style={styles.compactStatsBand}>
          <View style={styles.statColumn}>
            <Ionicons name="school-outline" size={24} color={Studently.color.primary} />
            <Text style={styles.statColValue}>{universityCount}</Text>
            <Text style={styles.statColLabel}>Universities</Text>
          </View>
          
          <View style={styles.statColumn}>
            <Ionicons name="location-outline" size={24} color={Studently.color.primary} />
            <Text style={styles.statColValue}>{campusCount}</Text>
            <Text style={styles.statColLabel}>Campuses</Text>
          </View>
          
          <View style={styles.statColumn}>
            <Ionicons name="map-outline" size={24} color={Studently.color.primary} />
            <Text style={styles.statColValue} testID="mobile-home-areas-stat">
              {formatFloorPlus(locationCoverage.selectableLocations)}
            </Text>
            <Text style={styles.statColLabel}>Areas</Text>
          </View>
        </View>

        {/* POPULAR AREAS / UNIS (top pins) */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <LText variant="title" style={styles.sectionTitle}>
              Popular across Lebanon
            </LText>
            <LText
              variant="body"
              tone="muted"
              style={styles.sectionSub}
              testID="mobile-home-popular-subtitle"
            >
              {campusCount} campuses at {universityCount} private universities.
            </LText>
          </View>

          <View style={uniPagerStyles.tabsHeaderRow}>
            <View style={uniPagerStyles.tabsPillsGroup}>
              {HOME_DISCOVER_TABS.map((tab) => {
                const active = tab.id === discoverTab;
                return (
                  <Pressable
                    key={tab.id}
                    onPress={() => setDiscoverTab(tab.id)}
                    style={[styles.regionPill, active && styles.regionPillActive]}
                  >
                    <Text
                      style={[
                        styles.regionPillText,
                        active && styles.regionPillTextActive,
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {discoverTab === "areas" && areaPages.length > 1 ? (
              <View style={uniPagerStyles.headerPager}>
                <Text
                  style={uniPagerStyles.rangeText}
                  numberOfLines={1}
                  testID="mobile-home-areas-range"
                >
                  {areaRangeStart.toLocaleString("en-US")}–{areaRangeEnd.toLocaleString("en-US")} of {areaTiles.length.toLocaleString("en-US")}
                </Text>
                <Pressable
                  onPress={() => scrollToAreaPage(areaPage - 1)}
                  disabled={areaPage === 0}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="Previous areas page"
                  testID="mobile-home-areas-prev"
                  style={[
                    uniPagerStyles.navBtn,
                    areaPage === 0 && uniPagerStyles.navBtnDisabled,
                  ]}
                >
                  <Ionicons
                    name="chevron-back"
                    size={16}
                    color={areaPage === 0 ? "#9CA3AF" : "#111928"}
                  />
                </Pressable>
                <Pressable
                  onPress={() => scrollToAreaPage(areaPage + 1)}
                  disabled={areaPage >= areaPages.length - 1}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="Next areas page"
                  testID="mobile-home-areas-next"
                  style={[
                    uniPagerStyles.navBtn,
                    areaPage >= areaPages.length - 1 && uniPagerStyles.navBtnDisabled,
                  ]}
                >
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={areaPage >= areaPages.length - 1 ? "#9CA3AF" : "#111928"}
                  />
                </Pressable>
              </View>
            ) : discoverTab === "unis" && uniPages.length > 1 ? (
              <View style={uniPagerStyles.headerPager}>
                <Text style={uniPagerStyles.rangeText} testID="mobile-home-unis-range">
                  {uniRangeStart}–{uniRangeEnd} of {uniTiles.length}
                </Text>
                <Pressable
                  onPress={() => scrollToUniPage(uniPage - 1)}
                  disabled={uniPage === 0}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="Previous universities page"
                  testID="mobile-home-unis-prev"
                  style={[
                    uniPagerStyles.navBtn,
                    uniPage === 0 && uniPagerStyles.navBtnDisabled,
                  ]}
                >
                  <Ionicons
                    name="chevron-back"
                    size={16}
                    color={uniPage === 0 ? "#9CA3AF" : "#111928"}
                  />
                </Pressable>
                <Pressable
                  onPress={() => scrollToUniPage(uniPage + 1)}
                  disabled={uniPage >= uniPages.length - 1}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="Next universities page"
                  testID="mobile-home-unis-next"
                  style={[
                    uniPagerStyles.navBtn,
                    uniPage >= uniPages.length - 1 && uniPagerStyles.navBtnDisabled,
                  ]}
                >
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={uniPage >= uniPages.length - 1 ? "#9CA3AF" : "#111928"}
                  />
                </Pressable>
              </View>
            ) : null}
          </View>

          {discoverTab === "areas" ? (
            <View>
              <ScrollView
                ref={areaScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                decelerationRate="fast"
                snapToInterval={areaPageStep}
                snapToAlignment="start"
                scrollEventThrottle={16}
                testID="mobile-home-areas-scroller"
                onScroll={(event) => {
                  const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
                  if (areaPageStep <= 0) return;
                  const atEnd = contentOffset.x + layoutMeasurement.width >= contentSize.width - 10;
                  const nextIdx = atEnd
                    ? areaPages.length - 1
                    : Math.max(0, Math.min(areaPages.length - 1, Math.round(contentOffset.x / areaPageStep)));
                  setAreaPage((prev) => (prev === nextIdx ? prev : nextIdx));
                }}
                style={[
                  uniPagerStyles.scroller,
                  Platform.OS === "web"
                    ? ({
                        scrollSnapType: "x mandatory",
                        scrollBehavior: "smooth",
                      } as object)
                    : null,
                ]}
                contentContainerStyle={[
                  uniPagerStyles.scrollerContent,
                  { gap: carouselPageGap },
                ]}
              >
                {areaPages.map((pageTiles, pageIndex) => (
                  <View
                    key={`mobile-area-page-${pageIndex}`}
                    testID={`mobile-home-areas-page-${pageIndex}`}
                    style={[
                      uniPagerStyles.pageGrid,
                      { width: areaPageWidth },
                      Platform.OS === "web"
                        ? ({
                            scrollSnapAlign:
                              pageIndex === areaPages.length - 1 ? "end" : "start",
                            scrollSnapStop: "always",
                          } as object)
                        : null,
                    ]}
                  >
                    {pageTiles.map((tile) => (
                      <AreaCityCardMobile
                        key={tile.key}
                        name={tile.label}
                        meta={formatAreaCardMeta(tile.district)}
                        image={tile.image}
                        width={areaCardWidth}
                        height={areaCardHeight}
                        onPress={() =>
                          handleSearchQuick(tile.canonicalArea, "area")
                        }
                      />
                    ))}
                  </View>
                ))}
              </ScrollView>
              {areaPages.length > 1 ? (
                <View style={uniPagerStyles.footerRow}>
                  <View style={uniPagerStyles.dotsRow}>
                    {areaPages.map((_, idx) => {
                      const active = idx === areaPage;
                      return (
                        <Pressable
                          key={`mobile-area-dot-${idx}`}
                          onPress={() => scrollToAreaPage(idx)}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel={`Areas page ${idx + 1} of ${areaPages.length}`}
                          accessibilityState={{ selected: active }}
                          testID={`mobile-home-areas-dot-${idx}`}
                          style={uniPagerStyles.dotHit}
                        >
                          <View
                            style={[
                              uniPagerStyles.dot,
                              active && uniPagerStyles.dotActive,
                            ]}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                  {areaPage < areaPages.length - 1 ? (
                    <Pressable
                      onPress={() => scrollToAreaPage(areaPage + 1)}
                      hitSlop={6}
                      style={uniPagerStyles.swipeHint}
                    >
                      <Text style={uniPagerStyles.swipeHintText}>
                        Swipe for more
                      </Text>
                      <Ionicons
                        name="arrow-forward"
                        size={13}
                        color={Studently.color.primary}
                      />
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : (
            <View>
              <ScrollView
                ref={uniScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                decelerationRate="fast"
                snapToInterval={uniPageStep}
                snapToAlignment="start"
                scrollEventThrottle={16}
                testID="mobile-home-unis-scroller"
                onScroll={(event) => {
                  const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
                  if (uniPageStep <= 0) return;
                  const atEnd = contentOffset.x + layoutMeasurement.width >= contentSize.width - 10;
                  const nextIdx = atEnd
                    ? uniPages.length - 1
                    : Math.max(0, Math.min(uniPages.length - 1, Math.round(contentOffset.x / uniPageStep)));
                  setUniPage((prev) => (prev === nextIdx ? prev : nextIdx));
                }}
                style={[
                  uniPagerStyles.scroller,
                  Platform.OS === "web"
                    ? ({
                        scrollSnapType: "x mandatory",
                        scrollBehavior: "smooth",
                      } as object)
                    : null,
                ]}
                contentContainerStyle={[
                  uniPagerStyles.scrollerContent,
                  { gap: uniPageGap },
                ]}
              >
                {uniPages.map((pageTiles, pageIndex) => (
                  <View
                    key={`mobile-uni-page-${pageIndex}`}
                    testID={`mobile-home-unis-page-${pageIndex}`}
                    style={[
                      uniPagerStyles.pageGrid,
                      { width: uniPageWidth },
                      Platform.OS === "web"
                        ? ({
                            scrollSnapAlign:
                              pageIndex === uniPages.length - 1 ? "end" : "start",
                            scrollSnapStop: "always",
                          } as object)
                        : null,
                    ]}
                  >
                    {pageTiles.map((tile) => (
                      <Pressable
                        key={tile.key}
                        onPress={() =>
                          pushSearch({
                            institutionSlug: tile.institutionSlug,
                          })
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`${tile.label} — ${tile.name}`}
                        style={[
                          styles.uniCityCard,
                          { width: uniCardWidth, height: uniCardHeight },
                        ]}
                      >
                        <LinearGradient
                          colors={["#EEF4FD", "#FFFFFF", "#F8FAFD"]}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={styles.uniCityFill}
                        >
                          <InstitutionLogo
                            shortName={tile.shortName}
                            slug={tile.institutionSlug}
                            logoUrl={tile.logoUrl}
                            size={Math.min(70, Math.round(fitTileWidth * 0.42))}
                          />
                          <Text style={styles.uniCityName} numberOfLines={1}>
                            {tile.label}
                          </Text>
                        </LinearGradient>
                      </Pressable>
                    ))}
                  </View>
                ))}
              </ScrollView>
              {uniPages.length > 1 ? (
                <View style={uniPagerStyles.footerRow}>
                  <View style={uniPagerStyles.dotsRow}>
                    {uniPages.map((_, idx) => {
                      const active = idx === uniPage;
                      return (
                        <Pressable
                          key={`mobile-dot-${idx}`}
                          onPress={() => scrollToUniPage(idx)}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel={`Universities page ${idx + 1} of ${uniPages.length}`}
                          accessibilityState={{ selected: active }}
                          testID={`mobile-home-unis-dot-${idx}`}
                          style={uniPagerStyles.dotHit}
                        >
                          <View
                            style={[
                              uniPagerStyles.dot,
                              active && uniPagerStyles.dotActive,
                            ]}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                  {uniPage < uniPages.length - 1 ? (
                    <Pressable
                      onPress={() => scrollToUniPage(uniPage + 1)}
                      hitSlop={6}
                      style={uniPagerStyles.swipeHint}
                    >
                      <Text style={uniPagerStyles.swipeHintText}>
                        Swipe for more
                      </Text>
                      <Ionicons
                        name="arrow-forward"
                        size={13}
                        color={Studently.color.primary}
                      />
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          )}
        </View>

        {/* FEATURED LISTINGS RAIL */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <LText variant="title" style={styles.sectionTitle}>
              Featured listings
            </LText>
            <LText variant="body" tone="muted" style={styles.sectionSub}>
              Verified rooms and apartments in Lebanon
            </LText>
          </View>

          {/* Area rail selection */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.pillsContainer}
            style={styles.pillsOuterScroll}
          >
            {railPills.map((p) => {
              const active = p === railPill;
              return (
                <Pressable
                  key={p}
                  onPress={() => setRailPill(p)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.regionPill, active && styles.regionPillActive]}
                >
                  <Text style={[styles.regionPillText, active && styles.regionPillTextActive]}>
                    {p}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Horizontal scroll of listings */}
          {homeConnection.phase === "skeleton" ? (
            <View style={{ paddingHorizontal: 20 }}>
              <ExploreRailSkeleton columns={2} sections={2} showSectionTitle />
            </View>
          ) : homeConnection.phase === "offline_error" ||
            homeConnection.phase === "server_error" ||
            homeConnection.phase === "client_error" ? (
            <ConnectionErrorState
              compact
              variant={homeConnection.phase === "offline_error" ? "offline" : "server_error"}
              onAction={() => void homeConnection.handleRetry()}
            />
          ) : railListings.length === 0 ? (
            <LText variant="body" tone="muted" style={styles.sectionSub}>
              No live listings in this area yet.
            </LText>
          ) : (
            <ContentFadeReveal>
              <ScrollView
                ref={railScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.listingsOuterScroll}
                contentContainerStyle={styles.listingsScrollContent}
              >
                {railListings.map((item) => (
                  <HomePropertyCardNative
                    key={item.id}
                    listing={item}
                    hideTitle
                    testID={`home-listing-${item.id}`}
                  />
                ))}
              </ScrollView>
            </ContentFadeReveal>
          )}
        </View>

        {/* TRUST ACCORDIONS / SOCIAL PROOF BAND */}
        <View style={styles.trustBand}>
          <LText variant="subtitle" tone="ink" style={styles.trustTitle}>
            Trusted by Lebanon's renters
          </LText>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.testimonialsScrollContent}
          >
            {TESTIMONIALS.map((t) => (
              <View key={t.id} style={styles.testimonialCard}>
                <Text style={styles.testimonialQuote}>“{t.quote}”</Text>
                <View style={styles.testimonialMeta}>
                  <Text style={styles.testimonialName}>{t.name}</Text>
                  <Text style={styles.testimonialPlace}> · {t.place}</Text>
                </View>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* VALUE PROPS (BUILT FOR LEBANON) */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <LText variant="title" style={styles.sectionTitle}>
              Built for Lebanese realities
            </LText>
            <LText variant="body" tone="muted" style={styles.sectionSub}>
              Clear listings, honest utility statuses, direct WhatsApp chats.
            </LText>
          </View>

          <View style={styles.valuePropsStack}>
            {VALUE_PROPS.map((v) => (
              <View key={v.id} style={styles.valuePropItem}>
                <View style={styles.valuePropIconBox}>
                  <Ionicons name={v.icon} size={22} color={Studently.color.primary} />
                </View>
                <View style={styles.valuePropCopy}>
                  <LText variant="subtitle" style={styles.valuePropTitle}>
                    {v.title}
                  </LText>
                  <LText variant="caption" tone="muted" style={styles.valuePropBody}>
                    {v.body}
                  </LText>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* PROMO CARDS (CALL TO ACTIONS) */}
        <View style={styles.promoSection}>
          <View style={styles.promoCardStack}>
            {PROMO_CARDS.map((p) => {
              const isWarm = p.tone === "warm";
              return (
                <Pressable
                  key={p.id}
                  style={[
                    styles.promoCard,
                    isWarm ? styles.promoWarm : styles.promoDeep,
                  ]}
                  onPress={() => {
                    if (p.action === "list") {
                      openCreateListing(router);
                    } else {
                      pushSearch();
                    }
                  }}
                >
                  <Text style={[styles.promoTitle, !isWarm && styles.promoTextInverse]}>
                    {p.title}
                  </Text>
                  <Text style={[styles.promoBody, !isWarm && styles.promoTextInverseMuted]}>
                    {p.body}
                  </Text>
                  <View style={[styles.promoBtn, !isWarm && styles.promoBtnInverse]}>
                    <Text style={[styles.promoBtnText, !isWarm && styles.promoBtnTextInverse]}>
                      {p.cta}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* 3 STEPS VERTICAL TIMELINE */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <LText variant="title" style={styles.sectionTitle}>
              Get your home in 3 steps
            </LText>
          </View>

          <View style={styles.stepsStack}>
            {STEPS.map((s, idx) => (
              <View key={s.n} style={styles.stepItem}>
                <View style={styles.stepColLeft}>
                  <View style={styles.stepBadge}>
                    <Text style={styles.stepBadgeText}>{s.n}</Text>
                  </View>
                  {idx < STEPS.length - 1 ? <View style={styles.stepTimelineLine} /> : null}
                </View>
                <View style={styles.stepColRight}>
                  <Text style={styles.stepTitleText}>{s.title}</Text>
                  <Text style={styles.stepBodyText}>{s.body}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* QUICK ACCESS DIRECTORY LINKS */}
        <View style={styles.section}>
          <View style={styles.directoryTabs}>
            <Pressable
              onPress={() => setDirTab("areas")}
              style={[styles.directoryTabBtn, dirTab === "areas" && styles.directoryTabBtnActive]}
            >
              <Text style={[styles.directoryTabBtnText, dirTab === "areas" && styles.directoryTabBtnTextActive]}>
                Neighborhoods
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setDirTab("unis")}
              style={[styles.directoryTabBtn, dirTab === "unis" && styles.directoryTabBtnActive]}
            >
              <Text style={[styles.directoryTabBtnText, dirTab === "unis" && styles.directoryTabBtnTextActive]}>
                Universities
              </Text>
            </Pressable>
          </View>

          <View style={styles.directoryLinksContainer}>
            {(dirTab === "areas" ? DIRECTORY_AREAS : DIRECTORY_UNIS).map((link) => (
              <Pressable
                key={link}
                onPress={() => handleSearchQuick(link)}
                style={styles.directoryLinkItem}
              >
                <Ionicons name="location-outline" size={14} color={Studently.color.primary} />
                <Text style={styles.directoryLinkText}>{link}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* HELP & SUPPORT TILES */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <LText variant="title" style={styles.sectionTitle}>
              Connect with support
            </LText>
            <LText variant="body" tone="muted" style={styles.sectionSub}>
              We are here to assist your housing journey.
            </LText>
          </View>

          <View style={styles.helpTilesGrid}>
            <Pressable
              onPress={() => setAuthModalOpen(true)}
              style={styles.helpTile}
            >
              <View style={[styles.helpTileIconBox, { backgroundColor: "#E8EEF6" }]}>
                <Ionicons name="chatbubbles-outline" size={20} color={Studently.color.primary} />
              </View>
              <Text style={styles.helpTileTitle}>Live Chat</Text>
              <Text style={styles.helpTileMeta}>In-app support</Text>
            </Pressable>

            <Pressable
              onPress={() =>
                Linking.openURL(
                  "https://wa.me/?text=" +
                    encodeURIComponent("Hi Studently — I have a question about housing.")
                )
              }
              style={styles.helpTile}
            >
              <View style={[styles.helpTileIconBox, { backgroundColor: "#E7F8F3" }]}>
                <Ionicons name="logo-whatsapp" size={20} color="#25D366" />
              </View>
              <Text style={styles.helpTileTitle}>WhatsApp</Text>
              <Text style={styles.helpTileMeta}>Fast replies</Text>
            </Pressable>

            <Pressable
              onPress={() => Linking.openURL("mailto:hello@studently.app")}
              style={styles.helpTile}
            >
              <View style={[styles.helpTileIconBox, { backgroundColor: "#FEF3C7" }]}>
                <Ionicons name="mail-outline" size={20} color="#B45309" />
              </View>
              <Text style={styles.helpTileTitle}>Email Us</Text>
              <Text style={styles.helpTileMeta}>hello@studently.app</Text>
            </Pressable>
          </View>
        </View>

        {/* CLEAN BRAND FOOTER */}
        <View style={styles.footer}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <StudentlyLogo size={40} tone="white" />
            <Text style={styles.footerLogo}>studently</Text>
          </View>
          <Text style={styles.footerText}>
            Lebanon student rental classifieds. Matchmaking only — we don’t hold deposits or write leases.
          </Text>
          <Text style={styles.footerCopyright}>
            © {new Date().getFullYear()} Studently. All rights reserved.
          </Text>
        </View>

      </Animated.ScrollView>
      </HideIosTabScrollFade>

      <StudentlyAuthModal
        visible={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={() => setAuthModalOpen(false)}
      />

      {!authLoading &&
      isSignedIn &&
      !user?.campusId &&
      !campusPromptDismissed &&
      !authModalOpen ? (
        <Modal
          visible
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={dismissCampusPrompt}
        >
          <SafeAreaView style={styles.campusModal}>
            <ScrollView
              contentContainerStyle={styles.campusModalScroll}
              keyboardShouldPersistTaps="handled"
            >
              {campusError ? (
                <Text style={styles.campusErrorText} accessibilityRole="alert">
                  {campusError}
                </Text>
              ) : null}
              <InstitutionCampusPicker
                selectedCampusId={null}
                onSelectCampus={async (campus) => {
                  if (campusSaving) return;
                  if (!isOnline) {
                    setCampusError("You're offline. Reconnect to save your campus.");
                    reportOfflineFailure({ force: true });
                    return;
                  }
                  setCampusError(null);
                  setCampusSaving(true);
                  try {
                    await api.patch<{ data: User }>("/api/users/me/campus", {
                      campusId: campus.id,
                    });
                    track("campus_set", { campus_id: campus.id, institution_slug: campus.institutionSlug ?? null, source: "post_signup_modal", is_change: false });
                    await refreshUser();
                  } catch (err) {
                    if (classifyRequestError(err, isOnline) === "offline") {
                      setCampusError("You're offline. Reconnect to save your campus.");
                      reportOfflineFailure({ force: true });
                    } else {
                      setCampusError("Couldn't save your campus. Try again.");
                    }
                  } finally {
                    setCampusSaving(false);
                  }
                }}
              />
              <Pressable
                onPress={dismissCampusPrompt}
                disabled={campusSaving}
                style={styles.campusSkipBtn}
                accessibilityRole="button"
              >
                <Text style={styles.campusSkipText}>Skip for now</Text>
              </Pressable>
            </ScrollView>
          </SafeAreaView>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  webFill: {
    minHeight: "100vh",
  },
  webStickySearch: {
    position: "sticky",
    top: 0,
    zIndex: 20,
  },
  campusModal: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  campusModalScroll: {
    padding: 20,
    paddingBottom: 40,
  },
  campusErrorText: {
    color: Studently.color.danger,
    fontFamily: Studently.type.bodyMedium,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  campusSkipBtn: {
    marginTop: 24,
    alignSelf: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  campusSkipText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    color: Studently.color.inkMuted,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: Platform.OS === "android" ? 116 : 40,
  },
  hero: {
    paddingBottom: HERO_CURVE + 28,
    overflow: "hidden",
    position: "relative",
  },
  heroCurve: {
    position: "absolute",
    left: 0,
    bottom: 0,
  },
  heroImg: {
    ...StyleSheet.absoluteFill,
  },
  heroOverlay: {
    ...StyleSheet.absoluteFill,
  },
  headerSpacer: {
    height: Platform.OS === "ios" ? 48 : 20,
  },
  heroTopContent: {
    paddingHorizontal: 20,
    gap: 16,
  },
  brandRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
  },
  brandActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    flexShrink: 1,
    alignItems: "center",
    gap: 8,
  },
  brandText: {
    fontFamily: Studently.type.display,
    fontSize: 28,
    color: "#ffffff",
    fontWeight: "800",
    letterSpacing: -1,
  },
  listBtn: {
    backgroundColor: "transparent",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#ffffff",
  },
  listBtnText: {
    fontFamily: Studently.type.bodyMedium,
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "600",
  },
  searchHeaderBackground: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#ffffff",
  },
  searchHeaderContent: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  heroSearchPill: {
    minHeight: HERO_SEARCH_PILL,
    backgroundColor: "#ffffff",
    borderColor: "transparent",
    paddingLeft: 16,
    ...studentlyShadow({ color: "#000000", y: 6, blur: 12, opacity: 0.16, elevation: 8 }),
  },
  searchFieldMock: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  searchHintBold: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: "#1F2A37",
    fontWeight: "700",
  },
  searchHintMuted: {
    fontFamily: Studently.type.body,
    fontSize: 14,
    color: "#9CA3AF",
  },
  searchCircleIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Studently.color.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  heroLowerGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 10,
    gap: 12,
  },
  heroTextColumn: {
    flex: 1.2,
    gap: 8,
    marginTop: 28,
  },
  heroTitleText: {
    fontFamily: Studently.type.display,
    fontSize: 22,
    color: "#ffffff",
    fontWeight: "800",
    lineHeight: 26,
  },
  heroSubtitleText: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    color: "#ffffff",
    opacity: 0.9,
    lineHeight: 16,
  },
  lowestPriceBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    backgroundColor: "rgba(255, 255, 255, 0.22)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginTop: 4,
  },
  lowestPriceText: {
    fontFamily: Studently.type.bodySemi,
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "600",
  },
  studentFrame: {
    flex: 0.8,
    height: 120,
    borderRadius: 100,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: "rgba(255,255,255,0.4)",
  },
  studentImg: {
    width: "100%",
    height: "100%",
  },
  compactStatsBand: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingTop: 28,
    paddingBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
    backgroundColor: "#ffffff",
  },
  statColumn: {
    alignItems: "center",
    gap: 4,
  },
  statColValue: {
    fontFamily: Studently.type.displayMedium,
    fontSize: 15,
    fontWeight: "700",
    color: "#111928",
  },
  statColLabel: {
    fontFamily: Studently.type.body,
    fontSize: 11,
    color: "#6B7280",
  },
  section: {
    paddingHorizontal: 20,
    paddingTop: 28,
    gap: 16,
  },
  sectionHeader: {
    gap: 4,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: Studently.color.ink,
  },
  sectionSub: {
    fontSize: 13,
    lineHeight: 18,
  },
  govOuterScroll: {
    marginHorizontal: -20,
  },
  govScrollContent: {
    paddingHorizontal: 20,
    gap: 16,
    paddingVertical: 4,
  },
  govItemContainer: {
    alignItems: "center",
    gap: 6,
  },
  govCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  govCircleActive: {
    borderWidth: 2,
    borderColor: Studently.color.primary,
  },
  govLabelText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 11,
    color: "#6B7280",
    fontWeight: "600",
  },
  govLabelTextActive: {
    color: Studently.color.primary,
  },
  pillsOuterScroll: {
    marginHorizontal: -20,
  },
  pillsContainer: {
    paddingHorizontal: 20,
    gap: 8,
  },
  regionPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "#EEF1F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  regionPillActive: {
    backgroundColor: Studently.color.ink,
    borderColor: Studently.color.ink,
  },
  regionPillText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 13,
    color: Studently.color.inkMuted,
  },
  regionPillTextActive: {
    color: "#ffffff",
  },
  cityGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 4,
  },
  cityCard: {
    borderRadius: 14,
    overflow: "hidden",
    position: "relative",
  },
  cityImg: {
    width: "100%",
    height: "100%",
  },
  cityOverlay: {
    ...StyleSheet.absoluteFill,
  },
  cityName: {
    position: "absolute",
    bottom: 12,
    left: 12,
    right: 12,
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: "#ffffff",
    fontWeight: "600",
  },
  uniCityCard: {
    borderRadius: Studently.radius.lg,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#D5DCE7",
    backgroundColor: Studently.color.surface,
    ...studentlyShadow({ y: 3, blur: 10, opacity: 0.05 }),
  },
  uniCityFill: {
    flex: 1,
    width: "100%",
    height: "100%",
    paddingVertical: 16,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  uniCityName: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: "#111928",
    fontWeight: "600",
    textAlign: "center",
    paddingHorizontal: 6,
  },
  listingsOuterScroll: {
    marginHorizontal: -20,
  },
  listingsScrollContent: {
    paddingHorizontal: 20,
    gap: 12,
    paddingBottom: 4,
  },
  railErrorWrap: {
    gap: 8,
    alignItems: "flex-start",
  },
  trustBand: {
    backgroundColor: "#E8EEF6",
    paddingVertical: 24,
    marginTop: 32,
    gap: 12,
  },
  trustTitle: {
    paddingHorizontal: 20,
    fontSize: 16,
    fontWeight: "700",
  },
  testimonialsScrollContent: {
    paddingHorizontal: 20,
    gap: 12,
  },
  testimonialCard: {
    width: 260,
    backgroundColor: "#ffffff",
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    gap: 8,
  },
  testimonialQuote: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    lineHeight: 18,
    color: Studently.color.inkMuted,
    fontStyle: "italic",
  },
  testimonialMeta: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
  },
  testimonialName: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 12,
    fontWeight: "600",
    color: Studently.color.ink,
  },
  testimonialPlace: {
    fontFamily: Studently.type.body,
    fontSize: 11,
    color: Studently.color.inkFaint,
  },
  valuePropsStack: {
    gap: 16,
    marginTop: 8,
  },
  valuePropItem: {
    flexDirection: "row",
    gap: 14,
    alignItems: "flex-start",
  },
  valuePropIconBox: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: Studently.color.primaryMist,
    alignItems: "center",
    justifyContent: "center",
  },
  valuePropCopy: {
    flex: 1,
    gap: 2,
  },
  valuePropTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  valuePropBody: {
    fontSize: 12,
    lineHeight: 16,
  },
  promoSection: {
    paddingHorizontal: 20,
    paddingTop: 32,
  },
  promoCardStack: {
    gap: 14,
  },
  promoCard: {
    borderRadius: 16,
    padding: 20,
    gap: 8,
  },
  promoWarm: {
    backgroundColor: "#FDF2F2",
    borderWidth: 1,
    borderColor: "#FBD5D5",
  },
  promoDeep: {
    backgroundColor: Studently.color.ink,
  },
  promoTitle: {
    fontFamily: Studently.type.displayMedium,
    fontSize: 18,
    fontWeight: "700",
    color: "#9B2C2C",
  },
  promoBody: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    lineHeight: 16,
    color: "#771D1D",
  },
  promoTextInverse: {
    color: "#ffffff",
  },
  promoTextInverseMuted: {
    color: "#D1D5DB",
  },
  promoBtn: {
    alignSelf: "flex-start",
    backgroundColor: Studently.color.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    marginTop: 4,
  },
  promoBtnInverse: {
    backgroundColor: "#ffffff",
  },
  promoBtnText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 12,
    color: "#ffffff",
    fontWeight: "600",
  },
  promoBtnTextInverse: {
    color: Studently.color.ink,
  },
  stepsStack: {
    gap: 0,
    marginTop: 8,
  },
  stepItem: {
    flexDirection: "row",
    gap: 14,
  },
  stepColLeft: {
    alignItems: "center",
    width: 24,
  },
  stepBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Studently.color.primary,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  stepBadgeText: {
    color: "#ffffff",
    fontFamily: Studently.type.bodyBold,
    fontSize: 12,
    fontWeight: "700",
  },
  stepTimelineLine: {
    width: 2,
    backgroundColor: Studently.color.primarySoft,
    flex: 1,
    marginVertical: 4,
  },
  stepColRight: {
    flex: 1,
    paddingBottom: 24,
    gap: 4,
  },
  stepTitleText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    fontWeight: "600",
    color: Studently.color.ink,
  },
  stepBodyText: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    lineHeight: 16,
    color: Studently.color.inkMuted,
  },
  directoryTabs: {
    flexDirection: "row",
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    paddingBottom: 8,
  },
  directoryTabBtn: {
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  directoryTabBtnActive: {
    borderBottomWidth: 2,
    borderBottomColor: Studently.color.primary,
  },
  directoryTabBtnText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 13,
    color: Studently.color.inkMuted,
  },
  directoryTabBtnTextActive: {
    color: Studently.color.primary,
    fontWeight: "600",
  },
  directoryLinksContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  directoryLinkItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  directoryLinkText: {
    fontFamily: Studently.type.body,
    fontSize: 11,
    color: Studently.color.inkMuted,
  },
  helpTilesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 8,
  },
  helpTile: {
    width: "48%",
    flexGrow: 1,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  helpTileIconBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  helpTileTitle: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13,
    fontWeight: "600",
    color: Studently.color.ink,
  },
  helpTileMeta: {
    fontFamily: Studently.type.body,
    fontSize: 10,
    color: Studently.color.inkFaint,
  },
  footer: {
    backgroundColor: Studently.color.ink,
    paddingHorizontal: 20,
    paddingVertical: 32,
    marginTop: 40,
    gap: 12,
  },
  footerLogo: {
    fontFamily: Studently.type.display,
    fontSize: 22,
    color: "#ffffff",
  },
  footerText: {
    fontFamily: Studently.type.body,
    fontSize: 11,
    lineHeight: 16,
    color: "#D1D5DB",
  },
  footerCopyright: {
    fontFamily: Studently.type.body,
    fontSize: 10,
    color: "#9CA3AF",
    marginTop: 8,
  },
});

const uniPagerStyles = StyleSheet.create({
  tabsHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  tabsPillsGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerPager: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  rangeText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 12,
    color: Studently.color.inkMuted,
    fontVariant: ["tabular-nums"],
  },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: Studently.color.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  navBtnDisabled: {
    opacity: 0.35,
  },
  scroller: {
    marginHorizontal: -20,
    marginTop: 4,
  },
  scrollerContent: {
    paddingHorizontal: 20,
    paddingVertical: 4,
    flexDirection: "row",
  },
  pageGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
  },
  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  dotHit: {
    paddingVertical: 6,
    paddingHorizontal: 3,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: "#D1D5DB",
  },
  dotActive: {
    width: 20,
    backgroundColor: Studently.color.primary,
  },
  swipeHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
  },
  swipeHintText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 12,
    color: Studently.color.primary,
  },
});

const areaCardStyles = StyleSheet.create({
  card: {
    borderRadius: Studently.radius.lg,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#D5DCE7",
    backgroundColor: Studently.color.surface,
    ...studentlyShadow({ y: 3, blur: 10, opacity: 0.05 }),
  },
  fallbackFill: {
    flex: 1,
    width: "100%",
    height: "100%",
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  iconWell: {
    backgroundColor: "#FFF0F2",
    borderWidth: 1,
    borderColor: "#F5D0D6",
    alignItems: "center",
    justifyContent: "center",
  },
  textStack: {
    alignItems: "center",
    gap: 2,
    width: "100%",
  },
  fallbackName: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    lineHeight: 18,
    color: "#111928",
    fontWeight: "600",
    textAlign: "center",
    paddingHorizontal: 4,
  },
  fallbackMeta: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 11,
    lineHeight: 15,
    color: "#525E70",
    textAlign: "center",
  },
  photoFrame: {
    flex: 1,
    width: "100%",
    height: "100%",
    position: "relative",
  },
  photoOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  photoTextWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 10,
    paddingBottom: 10,
    paddingTop: 8,
    alignItems: "center",
    gap: 2,
  },
  photoName: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: "600",
    color: "#FFFFFF",
    textAlign: "center",
  },
  photoMeta: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 11,
    lineHeight: 15,
    color: "rgba(255, 255, 255, 0.88)",
    textAlign: "center",
  },
});
