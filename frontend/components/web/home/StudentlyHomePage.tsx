import { DesktopDesignProvider, useDesktopDesign } from "@/components/ui/DesktopDesign";
import { DesktopScaleToggle } from "@/components/ui/DesktopScaleToggle";
import { WebTopNav } from "@/components/web/WebTopNav";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router, usePathname } from "expo-router";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { ProductSwitchControl } from "@/components/campus/ProductSwitchControl";
import { DownloadAppButton } from "@/components/web/DownloadAppButton";
import { FindMyPlaceFab } from "@/components/web/FindMyPlaceFab";
import { StudentlyLogo } from "@/components/common/StudentlyLogo";
import { StudentlyAuthModal } from "@/components/auth/StudentlyAuthModal";
import { CAMPUS_CATALOG } from "@/constants/campusCatalogStats";
import { DesktopDesign, desktopGutter, scaleLength, Studently } from "@/constants/theme";
import { MOBILE_FOOTER_CLEARANCE } from "@/constants/mobileNavConfig";
import { useIsMobileFooterVisible } from "@/features/navigation/mobileFooterStore";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { HOST_LISTINGS_PATH } from "@/constants/hostRoutes";
import { openCreateListing } from "@/features/auth/useEnsureSession";
import { useHostingNavState } from "@/features/listings/useHostingNavState";
import { setStudentlyProduct } from "@/lib/studentlyProduct";
import {
  AREA_REGIONS,
  DIRECTORY_AREAS,
  DIRECTORY_UNIS,
  HERO,
  HOME_DISCOVER_TABS,
  PROMO_CARDS,
  RAIL_PILLS,
  SEARCH_HINTS,
  STEPS,
  TESTIMONIALS,
  VALUE_PROPS,
  type HomeDiscoverTabId,
} from "./homeData";
import { SearchAutocomplete } from "@/components/search/SearchAutocomplete";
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
import { useInstitutions } from "@/features/universities/useInstitutions";
import {
  buildHomeUniversityTiles,
  HOME_UNIVERSITY_PAGE_SIZE,
  paginateHomeUniversities,
  summarizeHomeUniversityCatalog,
} from "@/features/universities/homeUniversities";
import { ConnectionErrorState } from "@/components/network/ConnectionErrorState";
import { ExploreRailSkeleton } from "@/components/network/SkeletonPulse";
import { useNetwork } from "@/features/network/NetworkProvider";
import { useConnectionLoadState } from "@/features/network/useConnectionLoadState";
import { homeBrowseHref, type BrowseDestination } from "@/lib/browseSearchUrl";
import { searchDestination } from '@/features/search/selection';
import { useSearchSuggestions } from '@/features/search/useSearchSuggestions';
import { resolveMediaUrl } from '@/lib/mediaUrl';
import { InsightsMarquee } from "./InsightsMarquee";
import { homeRevealProps, useHomeScrollReveal } from "./useHomeScrollReveal";
import { HomePropertyRail } from "./HomePropertyRail";

const IS_WEB = Platform.OS === "web";
const PAD_X = 80;

/** Square tile edge so N columns + gaps fill `contentWidth` exactly. */
function fitCityTileSize(
  contentWidth: number,
  columnCount: number,
  gap: number,
): number {
  const cols = Math.max(1, columnCount);
  return Math.max(
    1,
    Math.floor((contentWidth - gap * (cols - 1)) / cols),
  );
}

/** Area/uni tiles stay card-sized. Filling the row is only for a full set. */
const CITY_TILE_MAX = 300;
const HOME_LISTING_LIMIT = 10;

function AreaCityCard({
  name,
  meta,
  image,
  size,
  onPress,
  fillCell = false,
}: {
  name: string;
  meta?: string | null;
  image: string | null;
  size: number;
  onPress: () => void;
  /** Web grid: stretch to 1fr cell instead of fixed px (avoids clip). */
  fillCell?: boolean;
}) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const uri = resolveMediaUrl(image);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  const hasImage = !!uri && !failed;
  const iconWellSize = Math.min(designSize(64), Math.round(size * 0.38));

  return (
    <Pressable
      testID={`home-area-card-${name}`}
      {...(IS_WEB ? ({ className: "sk-city-card" } as object) : {})}
      style={({ hovered, pressed }) => [
        styles.uniTile,
        hovered && styles.uniTileHover,
        pressed && styles.uniTilePressed,
        fillCell
          ? { width: "100%" as unknown as number, height: size }
          : { width: size, height: size },
      ]}
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={name}
    >
      {hasImage ? (
        <>
          <Image
            onError={() => setFailed(true)}
            source={{ uri: uri! }}
            style={styles.tileImage}
            resizeMode="cover"
            accessibilityLabel={name}
          />
          <LinearGradient
            colors={["rgba(18,24,38,0)", "rgba(18,24,38,0.34)", "rgba(18,24,38,0.82)"]}
            locations={[0.25, 0.62, 1]}
            style={styles.tileOverlayHost}
            pointerEvents="none"
          />
          <View style={styles.areaPhotoTextWrap} pointerEvents="none">
            <Text
              {...(IS_WEB ? ({ className: "sk-city-card__text" } as object) : {})}
              style={styles.areaPhotoTitle}
              numberOfLines={2}
            >
              {name}
            </Text>
            {meta ? (
              <Text style={styles.areaPhotoMeta} numberOfLines={1}>
                {meta}
              </Text>
            ) : null}
          </View>
        </>
      ) : (
        <LinearGradient
          colors={["#FFF6F7", "#FFFFFF", "#FDF9FA"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.uniTileFill}
        >
          <View
            testID="home-area-image-fallback"
            style={[
              styles.areaIconWell,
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
          <View style={styles.areaTextStack}>
            <Text style={styles.uniTileLabel} numberOfLines={2}>
              {name}
            </Text>
            {meta ? (
              <Text style={styles.areaTileMeta} numberOfLines={1}>
                {meta}
              </Text>
            ) : null}
          </View>
        </LinearGradient>
      )}
    </Pressable>
  );
}

function UniCityCard({
  label,
  name,
  shortName,
  institutionSlug,
  logoUrl,
  size,
  onPress,
  fillCell = false,
}: {
  label: string;
  name?: string;
  shortName: string;
  institutionSlug?: string | null;
  logoUrl?: string | null;
  size: number;
  onPress: () => void;
  fillCell?: boolean;
}) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const logoSize = Math.min(designSize(72), Math.round(size * 0.44));
  return (
    <Pressable
      style={({ hovered, pressed }) => [
        styles.uniTile,
        hovered && styles.uniTileHover,
        pressed && styles.uniTilePressed,
        fillCell
          ? { width: "100%" as unknown as number, height: size }
          : { width: size, height: size },
      ]}
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={name ? `${label} — ${name}` : label}
    >
      <LinearGradient
        colors={["#EEF4FD", "#FFFFFF", "#F8FAFD"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.uniTileFill}
      >
        <InstitutionLogo
          shortName={shortName}
          slug={institutionSlug}
          logoUrl={logoUrl}
          size={logoSize}
        />
        <Text style={styles.uniTileLabel} numberOfLines={1}>
          {label}
        </Text>
      </LinearGradient>
    </Pressable>
  );
}

function goBrowse(params?: BrowseDestination) {
  router.push(homeBrowseHref(params ?? {}) as never);
}

function SectionHeader({
  title,
  subtitle,
  rowEnd,
}: {
  title: string;
  subtitle?: string;
  rowEnd?: ReactNode;
}) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  return (
    <View style={styles.sectionHeadRow}>
      <View style={styles.sectionHeadText}>
        <Text {...homeRevealProps("up")} style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text {...homeRevealProps("up")} style={styles.sectionSub}>{subtitle}</Text> : null}
      </View>
      {rowEnd}
    </View>
  );
}

function HomeNav({
  solid,
  onRequestAuth,
  showScaleToggle = false,
}: {
  solid: boolean;
  onRequestAuth: () => void;
  showScaleToggle?: boolean;
}) {
  const mobile = useWindowDimensions().width < 900;
  const pathname = usePathname();
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const { isSignedIn, hasClerkSession, user, logout } = useAuthSession();
  const { isOffline } = useNetwork();
  const [menuOpen, setMenuOpen] = useState(false);
  const displayName = user
    ? [user.firstName, user.lastName].filter(Boolean).join(" ") ||
      user.email ||
      "Account"
    : "Account";

  const handleProfileClick = () => {
    setMenuOpen((prev) => !prev);
  };

  const handleLogoutClick = async () => {
    setMenuOpen(false);
    await logout();
  };


  const { showBecomeAHost, showSwitchToHosting } = useHostingNavState();

  const handleBecomeAHostClick = () => {
    if (!isSignedIn) {
      onRequestAuth();
      return;
    }
    openCreateListing(router);
  };

  const handleSwitchToHostingClick = () => {
    if (!isSignedIn) {
      onRequestAuth();
      return;
    }
    router.push(HOST_LISTINGS_PATH as never);
  };

  return (
    <View testID="home-page-header" style={[styles.nav, solid && styles.navSolid, mobile && mobileHeaderStyles.home]} accessibilityRole="header">
      <View style={[styles.navInner, mobile && mobileHeaderStyles.inner]}>
        <Pressable
          onPress={() => {
            if (normalizedPath === "/" || normalizedPath === "") {
              if (Platform.OS === "web" && typeof window !== "undefined") {
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
              return;
            }
            router.push("/" as never);
          }}
          style={[styles.navBrand, mobile && mobileHeaderStyles.brand]}
          accessibilityRole="link"
          accessibilityLabel="Studently home"
        >
          <StudentlyLogo size={mobile ? 32 : designSize(40)} tone={solid ? "color" : "white"} />
          <Text style={[styles.navBrandText, solid && styles.navBrandTextSolid]}>
            Studently
          </Text>
        </Pressable>

        <View style={[styles.navRight, mobile && mobileHeaderStyles.links]}>
          {!mobile && <>
          {showScaleToggle ? <DesktopScaleToggle tone={solid ? "ink" : "hero"} /> : null}
          <ProductSwitchControl
            variant="toCampus"
            style={styles.homeHostCta}
            textStyle={[
              styles.navLink,
              solid && styles.navLinkSolid,
              styles.homeHostCtaText,
            ]}
          />
          <DownloadAppButton isDarkNav={!solid} />

          {!isSignedIn || showBecomeAHost ? (
            <Pressable
              onPress={handleBecomeAHostClick}
              accessibilityRole="button"
              style={styles.homeHostCta}
            >
              <Text
                style={[
                  styles.navLink,
                  solid && styles.navLinkSolid,
                  styles.homeHostCtaText,
                ]}
              >
                Become a host
              </Text>
            </Pressable>
          ) : null}

          {showSwitchToHosting ? (
            <Pressable
              onPress={handleSwitchToHostingClick}
              accessibilityRole="button"
              style={styles.homeHostCta}
            >
              <Text
                style={[
                  styles.navLink,
                  solid && styles.navLinkSolid,
                  styles.homeHostCtaText,
                ]}
              >
                Switch to hosting
              </Text>
            </Pressable>
          ) : null}

          </>}

          <View style={{ position: "relative" }}>
            <Pressable
              onPress={handleProfileClick}
              style={[styles.navLogin, solid && styles.navLoginSolid, mobile && mobileHeaderStyles.account]}
              accessibilityRole="button"
              accessibilityLabel="Account menu"
            >
              <Ionicons
                name="person-outline"
                size={designSize(18)}
                color={solid ? Studently.color.ink : "#fff"}
              />
            </Pressable>

            {menuOpen ? (
              <>
                <Pressable
                  style={styles.homeBackdrop}
                  onPress={() => setMenuOpen(false)}
                />
                <View style={styles.homeDropdownMenu}>
                  {!isSignedIn ? (
                    <Pressable
                      style={styles.homeLoginBanner}
                      onPress={() => {
                        setMenuOpen(false);
                        onRequestAuth();
                      }}
                    >
                      <Text style={styles.homeLoginBannerText}>
                        Login or sign up
                      </Text>
                    </Pressable>
                  ) : (
                    <View style={styles.homeLoginBanner}>
                      <Text style={styles.homeLoginBannerText} numberOfLines={1}>
                        {displayName}
                      </Text>
                    </View>
                  )}

                  <Pressable
                    style={styles.homeMenuItem}
                    onPress={() => {
                      setMenuOpen(false);
                      if (isSignedIn) {
                        if (normalizedPath !== "/profile") router.push("/profile" as never);
                      } else {
                        onRequestAuth();
                      }
                    }}
                  >
                    <Ionicons name="person-outline" size={designSize(18)} color="#334155" />
                    <Text style={styles.homeMenuText}>Profile</Text>
                  </Pressable>

                  <Pressable
                    style={styles.homeMenuItem}
                    onPress={() => {
                      setMenuOpen(false);
                      if (isSignedIn) {
                        if (normalizedPath !== "/saved") router.push("/saved" as never);
                      } else {
                        onRequestAuth();
                      }
                    }}
                  >
                    <Ionicons name="heart-outline" size={designSize(18)} color="#334155" />
                    <Text style={styles.homeMenuText}>Shortlist</Text>
                  </Pressable>

                  {mobile ? (
                    <>
                      <View style={styles.homeMenuDivider} />
                      <Pressable
                        style={styles.homeMenuItem}
                        onPress={() => {
                          setMenuOpen(false);
                          void setStudentlyProduct("campus");
                          router.push("/campus" as never);
                        }}
                      >
                        <Ionicons name="school-outline" size={designSize(18)} color="#334155" />
                        <Text style={styles.homeMenuText}>Campus</Text>
                      </Pressable>

                      <Pressable
                        style={styles.homeMenuItem}
                        onPress={() => {
                          setMenuOpen(false);
                          if (showSwitchToHosting) handleSwitchToHostingClick();
                          else handleBecomeAHostClick();
                        }}
                      >
                        <Ionicons
                          name={showSwitchToHosting ? "swap-horizontal-outline" : "home-outline"}
                          size={designSize(18)}
                          color="#334155"
                        />
                        <Text style={styles.homeMenuText}>
                          {showSwitchToHosting ? "Switch to hosting" : "Become a host"}
                        </Text>
                      </Pressable>
                    </>
                  ) : null}

                  <Pressable
                    style={styles.homeMenuItem}
                    onPress={() => setMenuOpen(false)}
                  >
                    <Ionicons name="download-outline" size={designSize(18)} color="#334155" />
                    <Text style={styles.homeMenuText}>Download App</Text>
                  </Pressable>

                  {isSignedIn || hasClerkSession ? (
                    <>
                      <View style={styles.homeMenuDivider} />
                      <Pressable
                        disabled={isOffline}
                        accessibilityRole="button"
                        accessibilityLabel={isOffline ? "Logout, unavailable while offline" : "Logout"}
                        accessibilityState={{ disabled: isOffline }}
                        style={[styles.homeMenuItem, isOffline && { opacity: 0.48 }]}
                        onPress={handleLogoutClick}
                      >
                        <Ionicons name="log-out-outline" size={designSize(18)} color="#334155" />
                        <View>
                          <Text style={styles.homeMenuText}>Logout</Text>
                          {isOffline ? (
                            <Text style={{ fontSize: 11, color: Studently.color.inkMuted }}>
                              Connect to log out
                            </Text>
                          ) : null}
                        </View>
                      </Pressable>
                    </>
                  ) : null}
                </View>
              </>
            ) : null}
          </View>
        </View>
      </View>
    </View>
  );
}

function SearchPill({value,onChangeText,desktopActive}: {value?:string;onChangeText?:(value:string)=>void;desktopActive?:boolean} = {}) {
  const [localQuery, setLocalQuery] = useState("");
  const query=value??localQuery;
  const setQuery=onChangeText??setLocalQuery;

  return (
    <SearchAutocomplete
      variant="pill"
      {...(desktopActive===undefined ? {} : {desktopActive})}
      value={query}
      onChangeText={setQuery}
      placeholder={HERO.searchPlaceholder}
      onSelect={(s) => router.push(homeBrowseHref(searchDestination(s)) as never)}
      onSubmitText={(q) => goBrowse({q})}
      onClear={() => setQuery("")}
    />
  );
}

export function StudentlyHomePage() {
  const { width } = useWindowDimensions();
  return (
    <DesktopDesignProvider enabled={width >= DesktopDesign.layout.minWidth}>
      <HomePageContent />
    </DesktopDesignProvider>
  );
}

function HomePageContent() {
  const { size: designSize, styles: resolveStyles, isDesktop, scale } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const { width } = useWindowDimensions();
  const rootRef = useRef<View>(null);
  const mobileFooterVisible = useIsMobileFooterVisible();
  const scrollRef = useRef<ScrollView>(null);
  const heroSearchRef = useRef<View>(null);
  const [desktopQuery, setDesktopQuery] = useState("");
  useHomeScrollReveal(scrollRef);
  const [navSolid, setNavSolid] = useState(false);
  useLayoutEffect(() => {
    if (!IS_WEB || !isDesktop) return;
    const scroller=scrollRef.current?.getScrollableNode() as HTMLElement|undefined;
    const hero=heroSearchRef.current as unknown as HTMLElement|null;
    if(!scroller||!hero)return;
    let frame=0;let mounted=true;
    const measure=()=>{frame=0;if(mounted)setNavSolid(hero.getBoundingClientRect().bottom<=scroller.getBoundingClientRect().top);};
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
    const intersection=new IntersectionObserver(schedule,{root:scroller,threshold:0});intersection.observe(hero);
    const resize=new ResizeObserver(schedule);resize.observe(scroller);resize.observe(hero);
    scroller.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);
    void document.fonts.ready.then(schedule);measure();
    return()=>{mounted=false;cancelAnimationFrame(frame);intersection.disconnect();resize.disconnect();scroller.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);};
  },[isDesktop,scale]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [discoverTab, setDiscoverTab] = useState<HomeDiscoverTabId>("areas");
  const [areaPage, setAreaPage] = useState(0);
  const areaScrollRef = useRef<ScrollView>(null);
  const [uniPage, setUniPage] = useState(0);
  const uniScrollRef = useRef<ScrollView>(null);
  const [railPill, setRailPill] = useState<string>("All areas");
  const [dirTab, setDirTab] = useState<"areas" | "unis">("areas");
  const [contentMeasure, setContentMeasure] = useState<{ viewport: number; width: number } | null>(null);
  const desktopScale = isDesktop ? scale : 1;

  useEffect(() => {
    setContentMeasure(null);
  }, [desktopScale]);

  useEffect(() => {
    if (!IS_WEB) return;
    const node = rootRef.current as unknown as HTMLElement | null;
    node?.style?.setProperty?.("--sk-desktop-scale", String(desktopScale));
  }, [desktopScale]);
  const homeAreas = useHomeAreas();
  const homePopular = useHomePopular();
  // This is the same cached catalogue used by search: only DB-curated images qualify.
  const areaDefaults=useSearchSuggestions('');
  const curatedAreaImages=useMemo(()=>{
    const images=new Map<string,string>();
    for(const item of areaDefaults.data?.sections.topAreas??[]){
      if(item.thumbnailSource!=='curated'||!item.thumbnailUrl)continue;
      const names=[item.label.en,...(item.type==='area'?[item.canonicalArea]:item.canonicalAreas)];
      for(const name of names)images.set(name.trim().toLowerCase(),item.thumbnailUrl);
    }
    return images;
  },[areaDefaults.data]);
  const institutions = useInstitutions();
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

  const openAuth = () => setAuthModalOpen(true);

  const isNarrow = width < DesktopDesign.layout.minWidth;
  const padX = isDesktop ? desktopGutter(width / desktopScale, desktopScale) : isNarrow ? 16 : width < 1200 ? 40 : PAD_X;
  const cityGap = designSize(isNarrow ? 10 : 16);
  const contentMax = isDesktop ? scaleLength(1400, desktopScale) : 1400;
  const innerW = isDesktop && contentMeasure?.viewport === width
    ? contentMeasure.width
    : Math.min(width, contentMax) - padX * 2;
  const cityTileMax = isDesktop ? scaleLength(CITY_TILE_MAX, desktopScale) : CITY_TILE_MAX;

  const areaTiles: HomeAreaTile[] = useMemo(() => {
    const ranked = homeAreas.data ?? [];
    if (ranked.length > 0) {
      return ranked.slice(0, HOME_AREA_MAX_ITEMS).map((a) => ({
        key: a.id,
        label: a.name,
        canonicalArea: a.canonicalArea,
        district: a.district,
        image:
          a.imageUrl ??
          curatedAreaImages.get(a.canonicalArea.trim().toLowerCase()) ??
          null,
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
        image: curatedAreaImages.get(a.name.trim().toLowerCase()) ?? null,
        campusCount: 0,
        activeCount: a.count,
        kind: "area" as const,
      }));
    }
    // Empty inventory keeps the existing area names; missing curated photos use the icon.
    return (AREA_REGIONS[0]?.areas ?? []).slice(0, 10).map((a) => ({
      key: a.name,
      label: a.name,
      canonicalArea: a.name,
      district: "",
      image: curatedAreaImages.get(a.name.trim().toLowerCase()) ?? null,
      campusCount: 0,
      activeCount: 0,
      kind: "area" as const,
    }));
  }, [homeAreas.data, homePopular.data?.areas, curatedAreaImages]);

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

  const discoverTiles = discoverTab === "areas" ? areaTiles : uniTiles;

  // Shared desktop carousel geometry for both Areas and Unis tabs:
  // 5 columns x 2 rows per full page (10 tiles) with a right-edge peek;
  // partial last page uses ceil(n/2) columns x 2 rows at the exact same tile size, left-aligned.
  const carouselPageGap = cityGap;
  const areaPeek = areaPages.length > 1 ? designSize(56) : 0;
  const areaPageWidth = Math.max(designSize(480), Math.floor(innerW - areaPeek));
  const areaColWidth = (areaPageWidth - cityGap * 4) / 5;
  const areaTileSize = Math.min(
    cityTileMax,
    fitCityTileSize(areaPageWidth, 5, cityGap),
  );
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
    areaScrollRef.current?.scrollTo({ x: clamped * areaPageStep, animated: true });
  };

  const uniPageGap = carouselPageGap;
  const uniPeek = uniPages.length > 1 ? designSize(56) : 0;
  const uniPageWidth = Math.max(designSize(480), Math.floor(innerW - uniPeek));
  const uniColWidth = (uniPageWidth - cityGap * 4) / 5;
  const uniTileSize = Math.min(
    cityTileMax,
    fitCityTileSize(uniPageWidth, 5, cityGap),
  );
  const uniPageStep = uniPageWidth + uniPageGap;
  const uniRangeStart = uniTiles.length === 0 ? 0 : uniPage * HOME_UNIVERSITY_PAGE_SIZE + 1;
  const uniRangeEnd = Math.min(uniTiles.length, (uniPage + 1) * HOME_UNIVERSITY_PAGE_SIZE);

  const scrollToUniPage = (nextPage: number) => {
    const clamped = Math.max(0, Math.min(uniPages.length - 1, nextPage));
    setUniPage(clamped);
    uniScrollRef.current?.scrollTo({ x: clamped * uniPageStep, animated: true });
  };

  const railPills = ["All areas", ...(homePopular.data?.areas.length
    ? homePopular.data.areas.map(area => area.name)
    : RAIL_PILLS)];
  const railListings = useMemo(() => {
    const seen = new Set<string>();
    return [...(homeListings.data?.featured ?? []), ...(homeListings.data?.listings ?? [])]
      .filter(listing => {
        if (seen.has(listing.id)) return false;
        seen.add(listing.id);
        return true;
      })
      .slice(0, HOME_LISTING_LIMIT);
  }, [homeListings.data]);

  return (
    <View
      ref={rootRef}
      testID="homepage"
      {...(IS_WEB ? ({ dataSet: { desktopScale: String(desktopScale) } } as object) : {})}
      style={[
        styles.root,
        IS_WEB ? ({ ["--sk-desktop-scale" as string]: String(desktopScale) } as object) : null,
      ]}
    >
      {isDesktop ? <WebTopNav showSearch homeSearch={{value:desktopQuery,onChangeText:setDesktopQuery}} homeHeaderVisible={navSolid}/> : <HomeNav solid={navSolid} onRequestAuth={openAuth} />}

      <ScrollView
        nativeID={isDesktop ? "studently-home-scroll" : undefined}
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          IS_WEB && mobileFooterVisible
            ? ({
                paddingBottom: `calc(${MOBILE_FOOTER_CLEARANCE}px + env(safe-area-inset-bottom, 0px))`,
              } as unknown as object)
            : null,
        ]}
        showsVerticalScrollIndicator={false}
        onScroll={(e) => { if (!isDesktop) setNavSolid(e.nativeEvent.contentOffset.y > designSize(280)); }}
        scrollEventThrottle={16}
      >
        {/* ─── 1. HERO ─── */}
        <View style={[styles.hero, isNarrow && styles.heroNarrow]}>
          {isDesktop && <HomeNav solid={false} showScaleToggle={!navSolid} onRequestAuth={openAuth}/>}
          <View style={styles.heroMedia}>
            <Image
              source={{ uri: HERO.heroImage }}
              style={styles.heroImg}
              resizeMode="cover"
            />
            <View style={styles.heroOverlay} />
          </View>
          <View style={[styles.heroContent, { paddingHorizontal: padX }]}>
            <Text style={[styles.heroTitle, isNarrow && styles.heroTitleSm]}>
              {HERO.title}
            </Text>
            <Text style={styles.heroSub}>{HERO.subtitle}</Text>

            <View style={styles.chipRow}>
              {HERO.chips.map((c) => (
                <View
                  key={c.id}
                  style={styles.chip}
                  {...({ className: "sk-chip-shine" } as object)}
                >
                  <Ionicons
                    name={c.icon}
                    size={designSize(15)}
                    color={Studently.color.primarySoft}
                    style={{ marginRight: designSize(6) }}
                  />
                  <Text style={styles.chipText}>{c.label}</Text>
                </View>
              ))}
            </View>

            <View ref={heroSearchRef} testID={isDesktop ? "home-hero-search" : undefined} style={[styles.heroSearchWrap, { maxWidth: isNarrow ? 720 : designSize(720) }]}>
              <SearchPill {...(isDesktop ? {value:desktopQuery,onChangeText:setDesktopQuery,desktopActive:!navSolid} : {})}/>
            </View>

          </View>
        </View>

        {/* ─── 2. INSIGHTS — infinite marquee under hero ─── */}
        <InsightsMarquee />

        {/* ─── 3. POPULAR AREAS / UNIS (top pins) ─── */}
        <View style={[styles.section, { paddingHorizontal: padX }]}>
          <SectionHeader
            title="Popular across Lebanon"
            subtitle={`${campusCount} campuses at ${universityCount} private universities.`}
          />
          <View style={styles.discoverControlsRow}>
            <View style={styles.countryTabs}>
              {HOME_DISCOVER_TABS.map((tab) => {
                const active = tab.id === discoverTab;
                return (
                  <Pressable
                    key={tab.id}
                    {...homeRevealProps("soft", 35, "discover-pills")}
                    onPress={() => setDiscoverTab(tab.id)}
                    style={[styles.countryTab, active && styles.countryTabActive]}
                  >
                    <Text
                      style={[
                        styles.countryTabText,
                        active && styles.countryTabTextActive,
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {discoverTab === "areas" && areaPages.length > 1 ? (
              <View style={styles.uniPagerControls}>
                <Text style={styles.uniPagerCount} testID="home-areas-range">
                  {areaRangeStart.toLocaleString("en-US")}–{areaRangeEnd.toLocaleString("en-US")} of {areaTiles.length.toLocaleString("en-US")}
                </Text>
                <Pressable
                  onPress={() => scrollToAreaPage(areaPage - 1)}
                  disabled={areaPage === 0}
                  accessibilityRole="button"
                  accessibilityLabel="Previous areas page"
                  testID="home-areas-prev"
                  style={({ hovered }) => [
                    styles.uniPagerBtn,
                    areaPage === 0 && styles.uniPagerBtnDisabled,
                    hovered && areaPage > 0 && styles.uniPagerBtnHover,
                  ]}
                >
                  <Ionicons
                    name="chevron-back"
                    size={designSize(18)}
                    color={areaPage === 0 ? "#9CA3AF" : "#111928"}
                  />
                </Pressable>
                <Pressable
                  onPress={() => scrollToAreaPage(areaPage + 1)}
                  disabled={areaPage >= areaPages.length - 1}
                  accessibilityRole="button"
                  accessibilityLabel="Next areas page"
                  testID="home-areas-next"
                  style={({ hovered }) => [
                    styles.uniPagerBtn,
                    areaPage >= areaPages.length - 1 && styles.uniPagerBtnDisabled,
                    hovered && areaPage < areaPages.length - 1 && styles.uniPagerBtnHover,
                  ]}
                >
                  <Ionicons
                    name="chevron-forward"
                    size={designSize(18)}
                    color={areaPage >= areaPages.length - 1 ? "#9CA3AF" : "#111928"}
                  />
                </Pressable>
              </View>
            ) : discoverTab === "unis" && uniPages.length > 1 ? (
              <View style={styles.uniPagerControls}>
                <Text style={styles.uniPagerCount} testID="home-unis-range">
                  {uniRangeStart}–{uniRangeEnd} of {uniTiles.length}
                </Text>
                <Pressable
                  onPress={() => scrollToUniPage(uniPage - 1)}
                  disabled={uniPage === 0}
                  accessibilityRole="button"
                  accessibilityLabel="Previous universities page"
                  testID="home-unis-prev"
                  style={({ hovered }) => [
                    styles.uniPagerBtn,
                    uniPage === 0 && styles.uniPagerBtnDisabled,
                    hovered && uniPage > 0 && styles.uniPagerBtnHover,
                  ]}
                >
                  <Ionicons
                    name="chevron-back"
                    size={designSize(18)}
                    color={uniPage === 0 ? "#9CA3AF" : "#111928"}
                  />
                </Pressable>
                <Pressable
                  onPress={() => scrollToUniPage(uniPage + 1)}
                  disabled={uniPage >= uniPages.length - 1}
                  accessibilityRole="button"
                  accessibilityLabel="Next universities page"
                  testID="home-unis-next"
                  style={({ hovered }) => [
                    styles.uniPagerBtn,
                    uniPage >= uniPages.length - 1 && styles.uniPagerBtnDisabled,
                    hovered && uniPage < uniPages.length - 1 && styles.uniPagerBtnHover,
                  ]}
                >
                  <Ionicons
                    name="chevron-forward"
                    size={designSize(18)}
                    color={uniPage >= uniPages.length - 1 ? "#9CA3AF" : "#111928"}
                  />
                </Pressable>
              </View>
            ) : null}
          </View>
          {discoverTiles.length === 0 ? (
            <Text style={styles.discoverEmpty}>
              {discoverTab === "areas"
                ? "No live area pins yet — check back soon."
                : "Loading universities…"}
            </Text>
          ) : discoverTab === "unis" ? (
            <View
              style={styles.uniCarouselWrap}
              onLayout={isDesktop ? (event) => {
                const measuredWidth = event.nativeEvent.layout.width;
                setContentMeasure(previous => previous?.viewport === width && previous.width === measuredWidth
                  ? previous : { viewport: width, width: measuredWidth });
              } : undefined}
            >
              <View style={styles.uniScrollerHost}>
                <ScrollView
                  ref={uniScrollRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  decelerationRate="fast"
                  snapToInterval={uniPageStep}
                  snapToAlignment="start"
                  scrollEventThrottle={16}
                  testID="home-unis-scroller"
                  onScroll={(event) => {
                    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
                    if (uniPageStep <= 0) return;
                    const atEnd = contentOffset.x + layoutMeasurement.width >= contentSize.width - 10;
                    const nextIdx = atEnd
                      ? uniPages.length - 1
                      : Math.max(0, Math.min(uniPages.length - 1, Math.round(contentOffset.x / uniPageStep)));
                    setUniPage((prev) => (prev === nextIdx ? prev : nextIdx));
                  }}
                  style={
                    IS_WEB
                      ? ({
                          scrollSnapType: "x mandatory",
                        } as object)
                      : undefined
                  }
                  contentContainerStyle={[
                    styles.uniPagesTrack,
                    { gap: uniPageGap },
                  ]}
                >
                  {uniPages.map((pageTiles, pageIndex) => {
                    const isLastPage = pageIndex === uniPages.length - 1;
                    const isPartialLastPage =
                      isLastPage && pageTiles.length < HOME_UNIVERSITY_PAGE_SIZE;
                    const pageCols = isPartialLastPage
                      ? Math.max(1, Math.ceil(pageTiles.length / 2))
                      : 5;
                    const pageTrackWidth = isLastPage
                      ? Math.max(uniPageWidth, innerW)
                      : uniPageWidth;
                    return (
                    <View
                      key={`uni-page-${pageIndex}`}
                      testID={`home-unis-page-${pageIndex}`}
                      style={[
                        styles.uniPageGrid,
                        IS_WEB
                          ? ({
                              display: "grid",
                              gridTemplateColumns: isPartialLastPage
                                ? `repeat(${pageCols}, ${uniColWidth}px)`
                                : "repeat(5, minmax(0, 1fr))",
                              gridTemplateRows: `repeat(2, ${uniTileSize}px)`,
                              gridAutoFlow: "row",
                              justifyContent: "start",
                              gap: cityGap,
                              width: pageTrackWidth,
                              flexShrink: 0,
                              scrollSnapAlign: "start",
                            } as object)
                          : {
                              flexDirection: "row",
                              flexWrap: "wrap",
                              gap: cityGap,
                              width: pageTrackWidth,
                            },
                      ]}
                    >
                      {pageTiles.map((tile) => (
                        <UniCityCard
                          key={tile.key}
                          label={tile.label}
                          name={tile.name}
                          shortName={tile.shortName}
                          institutionSlug={tile.institutionSlug}
                          logoUrl={tile.logoUrl}
                          size={uniTileSize}
                          fillCell={IS_WEB}
                          onPress={() =>
                            goBrowse({
                              institutionSlug: tile.institutionSlug,
                            })
                          }
                        />
                      ))}
                    </View>
                    );
                  })}
                </ScrollView>
                {uniPage < uniPages.length - 1 ? (
                  <LinearGradient
                    colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.92)"]}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    pointerEvents="none"
                    style={[styles.uniRightFade, { width: designSize(52) }]}
                  />
                ) : null}
              </View>
              {uniPages.length > 1 ? (
                <View style={styles.uniPagerFooter}>
                  <View style={styles.uniPagerDots}>
                    {uniPages.map((_, idx) => {
                      const active = idx === uniPage;
                      return (
                        <Pressable
                          key={`dot-${idx}`}
                          onPress={() => scrollToUniPage(idx)}
                          accessibilityRole="button"
                          accessibilityLabel={`Universities page ${idx + 1} of ${uniPages.length}`}
                          accessibilityState={{ selected: active }}
                          testID={`home-unis-dot-${idx}`}
                          style={styles.uniPagerDotHit}
                        >
                          <View
                            style={[
                              styles.uniPagerDot,
                              active && styles.uniPagerDotActive,
                            ]}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </View>
          ) : (
            <View
              style={styles.uniCarouselWrap}
              onLayout={isDesktop ? (event) => {
                const measuredWidth = event.nativeEvent.layout.width;
                setContentMeasure(previous => previous?.viewport === width && previous.width === measuredWidth
                  ? previous : { viewport: width, width: measuredWidth });
              } : undefined}
            >
              <View style={styles.uniScrollerHost}>
                <ScrollView
                  ref={areaScrollRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  decelerationRate="fast"
                  snapToInterval={areaPageStep}
                  snapToAlignment="start"
                  scrollEventThrottle={16}
                  testID="home-areas-scroller"
                  onScroll={(event) => {
                    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
                    if (areaPageStep <= 0) return;
                    const atEnd = contentOffset.x + layoutMeasurement.width >= contentSize.width - 10;
                    const nextIdx = atEnd
                      ? areaPages.length - 1
                      : Math.max(0, Math.min(areaPages.length - 1, Math.round(contentOffset.x / areaPageStep)));
                    setAreaPage((prev) => (prev === nextIdx ? prev : nextIdx));
                  }}
                  style={
                    IS_WEB
                      ? ({
                          scrollSnapType: "x mandatory",
                        } as object)
                      : undefined
                  }
                  contentContainerStyle={[
                    styles.uniPagesTrack,
                    { gap: carouselPageGap },
                  ]}
                >
                  {areaPages.map((pageTiles, pageIndex) => {
                    const isLastPage = pageIndex === areaPages.length - 1;
                    const isPartialLastPage =
                      isLastPage && pageTiles.length < HOME_AREA_PAGE_SIZE;
                    const pageCols = isPartialLastPage
                      ? areaPages.length === 1
                        ? Math.max(1, Math.min(5, pageTiles.length))
                        : Math.max(1, Math.ceil(pageTiles.length / 2))
                      : 5;
                    const pageRows =
                      isPartialLastPage && areaPages.length === 1 && pageTiles.length <= 5
                        ? 1
                        : 2;
                    const pageTrackWidth = isLastPage
                      ? Math.max(areaPageWidth, innerW)
                      : areaPageWidth;

                    return (
                      <View
                        key={`area-page-${pageIndex}`}
                        testID={`home-areas-page-${pageIndex}`}
                        style={[
                          styles.uniPageGrid,
                          IS_WEB
                            ? ({
                                display: "grid",
                                gridTemplateColumns: isPartialLastPage
                                  ? `repeat(${pageCols}, ${areaColWidth}px)`
                                  : "repeat(5, minmax(0, 1fr))",
                                gridTemplateRows: `repeat(${pageRows}, ${areaTileSize}px)`,
                                gridAutoFlow: "row",
                                justifyContent: "start",
                                gap: cityGap,
                                width: pageTrackWidth,
                                flexShrink: 0,
                                scrollSnapAlign: "start",
                              } as object)
                            : {
                                flexDirection: "row",
                                flexWrap: "wrap",
                                gap: cityGap,
                                width: pageTrackWidth,
                              },
                        ]}
                      >
                        {pageTiles.map((tile) => (
                          <AreaCityCard
                            key={tile.key}
                            name={tile.label}
                            meta={formatAreaCardMeta(tile.district)}
                            image={tile.image}
                            size={areaTileSize}
                            fillCell={IS_WEB}
                            onPress={() => goBrowse({ areas: [tile.canonicalArea] })}
                          />
                        ))}
                      </View>
                    );
                  })}
                </ScrollView>
                {areaPage < areaPages.length - 1 ? (
                  <LinearGradient
                    colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.92)"]}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    pointerEvents="none"
                    style={[styles.uniRightFade, { width: designSize(52) }]}
                  />
                ) : null}
              </View>
              {areaPages.length > 1 ? (
                <View style={styles.uniPagerFooter}>
                  <View style={styles.uniPagerDots}>
                    {areaPages.map((_, idx) => {
                      const active = idx === areaPage;
                      return (
                        <Pressable
                          key={`area-dot-${idx}`}
                          onPress={() => scrollToAreaPage(idx)}
                          accessibilityRole="button"
                          accessibilityLabel={`Areas page ${idx + 1} of ${areaPages.length}`}
                          accessibilityState={{ selected: active }}
                          testID={`home-areas-dot-${idx}`}
                          style={styles.uniPagerDotHit}
                        >
                          <View
                            style={[
                              styles.uniPagerDot,
                              active && styles.uniPagerDotActive,
                            ]}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </View>
          )}
        </View>

        {/* ─── 4. LISTING RAIL ─── */}
        <View style={[styles.section, { maxWidth: "100%", paddingHorizontal: 48 }]}>
          <SectionHeader
            title="Places across Lebanon"
            subtitle="Studios, private rooms, shared beds, and apartments — priced in USD / month."
          />
          <HomePropertyRail
            listings={railListings}
            area={railPill}
            filters={
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
                {railPills.map((p) => {
                  const active = p === railPill;
                  return (
                    <Pressable
                      key={p}
                      {...homeRevealProps("soft", 35, "listing-pills")}
                      onPress={() => setRailPill(p)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[styles.railPill, active && styles.railPillActive]}
                    >
                      <Text style={[styles.railPillText, active && styles.railPillTextActive]}>{p}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            }
            status={homeConnection.phase === "skeleton" ? (
              <ExploreRailSkeleton columns={isNarrow ? 2 : 4} sections={1} />
            ) : homeConnection.phase === "offline_error" ||
              homeConnection.phase === "server_error" ||
              homeConnection.phase === "client_error" ? (
              <ConnectionErrorState
                compact
                variant={homeConnection.phase === "offline_error" ? "offline" : "server_error"}
                onAction={() => void homeConnection.handleRetry()}
              />
            ) : railListings.length === 0 ? (
              <Text style={styles.sectionSub}>No live listings in this area yet.</Text>
            ) : undefined}
          />
        </View>

        {/* ─── 5. SOCIAL PROOF (mint band — Amber TrustPilotBanner slot) ─── */}
        <View style={styles.trustBand}>
          <View
            style={[
              styles.section,
              { paddingHorizontal: padX, paddingVertical: designSize(40), backgroundColor: "transparent" },
            ]}
          >
            <SectionHeader title="Trusted by renters & posters across Lebanon" />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.testimonialRail}
            >
              {TESTIMONIALS.map((t) => (
                <View {...homeRevealProps("card", 60, "testimonials")} key={t.id} style={styles.testimonialCard}>
                  <View style={styles.stars}>
                    {[0, 1, 2, 3, 4].map((i) => (
                      <Ionicons key={i} name="star" size={designSize(14)} color="#00B67A" />
                    ))}
                  </View>
                  <Text style={styles.testimonialQuote}>“{t.quote}”</Text>
                  <Text style={styles.testimonialName}>{t.name}</Text>
                  <Text style={styles.testimonialPlace}>{t.place}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>

        {/* ─── 6. VALUE PROPS ─── */}
        <View style={[styles.section, { paddingHorizontal: padX }]}>
          <SectionHeader
            title="Built for how Lebanon rents"
            subtitle="Clear listings, honest utilities, direct contact — no fake booking funnel."
          />
          <View style={[styles.valueGrid, isNarrow && styles.valueGridNarrow]}>
            {VALUE_PROPS.map((v) => (
              <View {...homeRevealProps("up", 60)} key={v.id} style={styles.valueCard}>
                <View style={styles.valueIcon}>
                  <Ionicons name={v.icon} size={designSize(26)} color={Studently.color.primary} />
                </View>
                <Text style={styles.valueTitle}>{v.title}</Text>
                <Text style={styles.valueBody}>{v.body}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* ─── 7. PROMO CARDS ─── */}
        <View style={[styles.section, { paddingHorizontal: padX, paddingTop: designSize(8) }]}>
          <SectionHeader
            title="Offers & next steps"
            subtitle="Whether you’re looking or listing — pick a path."
          />
          <View style={[styles.promoRow, isNarrow && styles.promoRowNarrow]}>
            {PROMO_CARDS.map((p) => (
              <Pressable
                key={p.id}
                {...homeRevealProps("card", 60, "promos")}
                style={[
                  styles.promoCard,
                  p.tone === "warm" && styles.promoWarm,
                  p.tone === "deep" && styles.promoDeep,
                ]}
                onPress={() => goBrowse()}
              >
                <Text
                  style={[
                    styles.promoTitle,
                    p.tone === "deep" && styles.promoTitleOnDark,
                  ]}
                >
                  {p.title}
                </Text>
                <Text
                  style={[
                    styles.promoBody,
                    p.tone === "deep" && styles.promoBodyOnDark,
                  ]}
                >
                  {p.body}
                </Text>
                <View
                  style={[
                    styles.promoBtn,
                    p.tone === "deep" && styles.promoBtnOnDark,
                  ]}
                >
                  <Text
                    style={[
                      styles.promoBtnText,
                      p.tone === "deep" && styles.promoBtnTextOnDark,
                    ]}
                  >
                    {p.cta}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        </View>

        {/* ─── 8. 3 STEPS ─── */}
        <View style={[styles.section, { paddingHorizontal: padX }]}>
          <SectionHeader
            title="Find your place in 3 easy steps"
            subtitle="Studently connects renters and posters — leases stay between you."
          />
          <View style={[styles.steps, isNarrow && styles.stepsNarrow]}>
            {STEPS.map((s, i) => (
              <View {...homeRevealProps("card", 110)} key={s.n} style={styles.stepWrap}>
                <View style={styles.stepCard}>
                  <View style={styles.stepCircle}>
                    <Text style={styles.stepN}>{s.n}</Text>
                  </View>
                  <Text style={styles.stepTitle}>{s.title}</Text>
                  <Text style={styles.stepBody}>{s.body}</Text>
                </View>
                {!isNarrow && i < STEPS.length - 1 ? (
                  <View style={styles.stepDash} />
                ) : null}
              </View>
            ))}
          </View>
        </View>

        {/* ─── 9. LIST / PARTNER BANNERS ─── */}
        <View
          style={[
            styles.section,
            { paddingHorizontal: padX, flexDirection: isNarrow ? "column" : "row", gap: designSize(16) },
          ]}
        >
          <Pressable {...homeRevealProps("photo", 80)} style={styles.bannerCard} onPress={() => goBrowse()}>
            <Image
              source={{
                uri: "https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=900&q=70",
              }}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
            />
            <View style={styles.bannerOverlay} />
            <Text style={styles.bannerTitle}>Browse near campus</Text>
            <Text style={styles.bannerBody}>
              {CAMPUS_CATALOG.campuses} campuses at{" "}
              {CAMPUS_CATALOG.universities} private universities, in{" "}
              {CAMPUS_CATALOG.campusTowns} towns. Sort by walk to the gate.
            </Text>
            <View style={styles.bannerBtn}>
              <Text style={styles.bannerBtnText}>Start browsing</Text>
            </View>
          </Pressable>
        </View>

        {/* ─── 10. DIRECTORY ─── */}
        <View style={[styles.section, { paddingHorizontal: padX }]}>
          <SectionHeader title="Neighborhoods & universities" />
          <View {...homeRevealProps("soft", 60)} style={styles.dirTabs}>
            {(
              [
                ["areas", "Areas"],
                ["unis", "Universities"],
              ] as const
            ).map(([id, label]) => (
              <Pressable
                key={id}
                onPress={() => setDirTab(id)}
                style={[styles.dirTab, dirTab === id && styles.dirTabActive]}
              >
                <Text
                  style={[
                    styles.dirTabText,
                    dirTab === id && styles.dirTabTextActive,
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.dirLinks}>
            {(dirTab === "areas" ? DIRECTORY_AREAS : DIRECTORY_UNIS).map((name) => (
              <Pressable
                key={name}
                {...homeRevealProps("soft", 22)}
                onPress={() =>
                  goBrowse(dirTab === "areas" ? { areas: [name] } : undefined)
                }
                style={styles.dirLink}
              >
                <Text style={styles.dirLinkText}>{name}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* ─── 11. HELP ─── */}
        <View style={[styles.section, { paddingHorizontal: padX }]}>
          <SectionHeader
            title="Need help? Let’s connect"
            subtitle="Questions about browsing or listing."
          />
          <View style={[styles.helpGrid, isNarrow && styles.helpGridNarrow]}>
            <Pressable {...homeRevealProps("card", 60, "help")} onPress={openAuth} style={styles.helpCard}>
              <View style={[styles.helpIcon, { backgroundColor: "#E8EEF6" }]}>
                <Ionicons
                  name="chatbubbles-outline"
                  size={designSize(24)}
                  color={Studently.color.primary}
                />
              </View>
              <Text style={styles.helpTitle}>Live chat</Text>
              <Text style={styles.helpMeta}>Sign in to continue</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                Linking.openURL(
                  "https://wa.me/?text=" +
                    encodeURIComponent("Hi Studently — I have a question about housing."),
                )
              }
              style={styles.helpCard}
              {...homeRevealProps("card", 60, "help")}
            >
              <View style={[styles.helpIcon, { backgroundColor: "#E7F8F3" }]}>
                <Ionicons name="logo-whatsapp" size={designSize(24)} color="#25D366" />
              </View>
              <Text style={styles.helpTitle}>WhatsApp</Text>
              <Text style={styles.helpMeta}>Fastest reply</Text>
            </Pressable>
            <Pressable
              onPress={() => Linking.openURL("mailto:hello@studently.app")}
              style={styles.helpCard}
              {...homeRevealProps("card", 60, "help")}
            >
              <View style={[styles.helpIcon, { backgroundColor: "#FEF3C7" }]}>
                <Ionicons name="mail-outline" size={designSize(24)} color="#B45309" />
              </View>
              <Text style={styles.helpTitle}>Email us</Text>
              <Text style={styles.helpMeta}>hello@studently.app</Text>
            </Pressable>
          </View>
        </View>

        {/* ─── 12. FOOTER ─── */}
        <View style={styles.footer}>
          <View style={[styles.footerInner, { paddingHorizontal: padX }]}>
            <View style={[styles.footerGrid, isNarrow && styles.footerGridNarrow]}>
              <View style={styles.footerBrandCol}>
                <View {...homeRevealProps("up", 60)} style={{ flexDirection: "row", alignItems: "center", gap: designSize(8) }}>
                  <StudentlyLogo size={designSize(40)} />
                  <Text style={styles.footerBrand}>Studently</Text>
                </View>
                <Text {...homeRevealProps("up", 60)} style={styles.footerTag}>
                  Lebanon rental classifieds — find, save, connect on WhatsApp.
                </Text>
              </View>
              <View {...homeRevealProps("up", 70)}>
                <Text style={styles.footerHead}>Company</Text>
                <Pressable onPress={() => goBrowse()}>
                  <Text style={styles.footerLink}>Find housing</Text>
                </Pressable>
              </View>
              <View {...homeRevealProps("up", 70)}>
                <Text style={styles.footerHead}>Support</Text>
                <Pressable onPress={openAuth}>
                  <Text style={styles.footerLink}>Help</Text>
                </Pressable>
                <Pressable onPress={() => Linking.openURL("mailto:hello@studently.app")}>
                  <Text style={styles.footerLink}>Contact</Text>
                </Pressable>
              </View>
              <View {...homeRevealProps("up", 70)}>
                <Text style={styles.footerHead}>Account</Text>
                <Pressable onPress={openAuth}>
                  <Text style={styles.footerLink}>Sign in</Text>
                </Pressable>
              </View>
            </View>
            <Text {...homeRevealProps("soft", 60)} style={styles.footerCopy}>
              © {new Date().getFullYear()} Studently. Matchmaking only — we don’t hold leases
              or deposits.
            </Text>
          </View>
        </View>
      </ScrollView>
      <FindMyPlaceFab
        visibleOn="/"
        onPress={() => router.push({ pathname: "/search", params: { guide: "1" } })}
        hidden={homeConnection.phase !== "ready"}
      />
      <StudentlyAuthModal
        visible={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={() => setAuthModalOpen(false)}
      />
    </View>
  );
}

const baseStyles = StyleSheet.create({
  root: {
    flex: 1,
    width: "100%",
    minHeight: 0,
    ...(IS_WEB
      ? {
          height: "100%" as unknown as number,
          maxHeight: "100%" as unknown as number,
        }
      : {}),
    backgroundColor: "#fff",
  },
  scroll: {
    flex: 1,
    width: "100%",
    minHeight: 0,
    ...(IS_WEB
      ? ({
          height: "100%" as unknown as number,
          overflowY: "scroll",
        } as object)
      : {}),
  },
  scrollContent: { flexGrow: 1, width: "100%" },

  nav: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 40,
    backgroundColor: "transparent",
  },
  navSolid: {
    backgroundColor: "rgba(255,255,255,0.96)",
    borderBottomWidth: 1,
    borderBottomColor: Studently.color.border,
  },
  navInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingVertical: 14,
    maxWidth: 1400,
    width: "100%",
    alignSelf: "center",
  },
  navBrand: { flexDirection: "row", alignItems: "center", gap: 5 },
  navBrandText: {
    fontFamily: Studently.type.display,
    fontSize: 26,
    letterSpacing: -0.8,
    color: "#fff",
  },
  navBrandTextSolid: { color: Studently.color.primary },
  navRight: { flexDirection: "row", alignItems: "center", gap: 18 },
  navLink: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 14,
    color: "rgba(255,255,255,0.92)",
  },
  navLinkSolid: { color: Studently.color.inkMuted },
  homeHostCta: {
    paddingVertical: 8,
    paddingHorizontal: 4,
    cursor: "pointer",
  },
  homeHostCtaText: {
    fontFamily: Studently.type.bodySemi,
    textDecorationLine: "underline",
  },
  navLogin: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  navLoginSolid: { borderColor: Studently.color.border },
  navCta: {
    backgroundColor: Studently.color.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
  },
  navCtaSolid: { backgroundColor: Studently.color.primary },
  navCtaText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13,
    color: "#fff",
  },

  hero: {
    minHeight: 450,
    width: "100%",
    justifyContent: "center",
    overflow: "visible",
    backgroundColor: Studently.color.primaryDeep,
    position: "relative",
    zIndex: 3,
  },
  heroNarrow: { minHeight: 560 },
  heroMedia: {
    ...StyleSheet.absoluteFill,
    overflow: "hidden",
    pointerEvents: "none",
  },
  heroImg: {
    ...StyleSheet.absoluteFill,
    width: "100%",
    height: "100%",
    // @ts-expect-error web object-position
    objectPosition: "right center",
  },
  heroOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.2)",
  },
  heroContent: {
    zIndex: 2,
    maxWidth: 880,
    width: "100%",
    alignSelf: "center",
    alignItems: "center",
    gap: 16,
    paddingTop: 62,
    paddingBottom: 28,
    overflow: "visible",
  },
  heroTitle: {
    fontFamily: Studently.type.display,
    fontSize: 56,
    letterSpacing: -1.4,
    color: "#fff",
    textAlign: "center",
    lineHeight: 62,
  },
  heroTitleSm: { fontSize: 32, lineHeight: 36 },
  heroSub: {
    fontFamily: Studently.type.body,
    fontSize: 16,
    lineHeight: 24,
    color: "rgba(255,255,255,0.95)",
    textAlign: "center",
    maxWidth: 560,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 16,
    marginTop: 0,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.2)",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    height: 32,
    overflow: "hidden",
    position: "relative",
  },
  chipText: {
    fontFamily: Studently.type.body,
    fontSize: 14,
    color: "#fff",
  },
  heroSearchWrap: {
    width: "100%",
    maxWidth: 720,
    alignItems: "center",
    marginTop: 0,
    zIndex: 40,
    overflow: "visible",
  },

  searchPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#f3f4f6",
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 90,
    paddingLeft: 22,
    paddingRight: 6,
    paddingVertical: 6,
    minHeight: 56,
    maxWidth: 720,
    width: "100%",
  },
  searchField: { flex: 1, justifyContent: "center", minHeight: 40 },
  searchHintRow: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
  },
  searchHintStatic: {
    fontFamily: Studently.type.body,
    fontSize: 18,
    color: "#4b5563",
  },
  searchHintCycle: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 18,
    color: "#4b5563",
  },
  searchInput: {
    fontFamily: Studently.type.body,
    fontSize: 18,
    color: Studently.color.ink,
    paddingVertical: 8,
    outlineStyle: "none" as never,
  },
  searchCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Studently.color.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  section: {
    paddingVertical: 56,
    width: "100%",
    maxWidth: 1400,
    alignSelf: "center",
    gap: 28,
    backgroundColor: "#fff",
  },
  sectionHeadRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 16,
  },
  sectionHeadText: { flex: 1, gap: 10, maxWidth: 820 },
  sectionTitle: {
    fontFamily: Studently.type.display,
    fontSize: 36,
    lineHeight: 44,
    letterSpacing: -0.6,
    color: "#111928",
  },
  sectionSub: {
    fontFamily: Studently.type.body,
    fontSize: 17,
    lineHeight: 26,
    color: "#4b5563",
  },

  discoverControlsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 12,
  },
  countryTabs: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  uniPagerControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  uniPagerCount: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 13,
    color: "#4B5563",
    fontVariant: ["tabular-nums"],
    marginRight: 4,
  },
  uniPagerBtn: {
    width: 38,
    height: 38,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: Studently.color.surface,
    alignItems: "center",
    justifyContent: "center",
    ...(IS_WEB ? ({ cursor: "pointer" } as object) : null),
  },
  uniPagerBtnHover: {
    borderColor: Studently.color.primary,
    backgroundColor: Studently.color.primaryMist,
  },
  uniPagerBtnDisabled: {
    opacity: 0.4,
    ...(IS_WEB ? ({ cursor: "default" } as object) : null),
  },
  uniCarouselWrap: {
    marginTop: 4,
    width: "100%",
  },
  uniScrollerHost: {
    position: "relative",
    width: "100%",
  },
  uniPagesTrack: {
    paddingTop: 8,
    paddingBottom: 6,
    flexDirection: "row",
  },
  uniPageGrid: {},
  uniRightFade: {
    position: "absolute",
    top: 8,
    bottom: 6,
    right: 0,
  },
  uniPagerFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
    marginTop: 12,
    gap: 18,
  },
  uniPagerDots: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  uniPagerDotHit: {
    paddingVertical: 8,
    paddingHorizontal: 3,
    ...(IS_WEB ? ({ cursor: "pointer" } as object) : null),
  },
  uniPagerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#D1D5DB",
  },
  uniPagerDotActive: {
    width: 24,
    backgroundColor: Studently.color.primary,
  },
  countryTab: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: Studently.color.surface,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  countryTabActive: {
    backgroundColor: Studently.color.primaryMist,
    borderColor: Studently.color.primary,
  },
  countryTabText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 15,
    color: "#374151",
  },
  countryTabTextActive: {
    color: "#111928",
    fontFamily: Studently.type.bodySemi,
  },
  discoverEmpty: {
    fontFamily: Studently.type.body,
    fontSize: 14,
    color: "#6b7280",
    marginTop: 12,
  },
  uniTile: {
    borderRadius: Studently.radius.lg,
    borderWidth: 1,
    borderColor: "#D5DCE7",
    overflow: "hidden",
    backgroundColor: Studently.color.surface,
    ...(IS_WEB
      ? ({
          cursor: "pointer",
          boxShadow: "0 2px 8px rgba(18, 24, 38, 0.05)",
          transition: "border-color 150ms ease, box-shadow 150ms ease, transform 150ms ease",
        } as object)
      : {
          shadowColor: "#121826",
          shadowOpacity: 0.05,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 3 },
        }),
  },
  uniTileHover: {
    borderColor: "#B7C6DC",
    ...(IS_WEB
      ? ({
          boxShadow: "0 6px 18px rgba(18, 24, 38, 0.09)",
          transform: "translateY(-1px)",
        } as object)
      : null),
  },
  uniTilePressed: {
    opacity: 0.94,
  },
  uniTileFill: {
    flex: 1,
    width: "100%" as unknown as number,
    height: "100%" as unknown as number,
    paddingVertical: 18,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  uniTileLabel: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    fontWeight: "600",
    lineHeight: 20,
    color: "#111928",
    textAlign: "center",
    paddingHorizontal: 4,
  },
  areaIconWell: {
    backgroundColor: "#FFF0F2",
    borderWidth: 1,
    borderColor: "#F5D0D6",
    alignItems: "center",
    justifyContent: "center",
  },
  areaTextStack: {
    alignItems: "center",
    gap: 3,
    width: "100%" as unknown as number,
  },
  areaTileMeta: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 12,
    lineHeight: 16,
    color: "#525E70",
    textAlign: "center",
  },
  areaPhotoTextWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 10,
    paddingBottom: 12,
    paddingTop: 10,
    alignItems: "center",
    gap: 2,
    zIndex: 2,
  },
  areaPhotoTitle: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    fontWeight: "600",
    lineHeight: 20,
    color: "#FFFFFF",
    textAlign: "center",
  },
  areaPhotoMeta: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 12,
    lineHeight: 16,
    color: "rgba(255, 255, 255, 0.88)",
    textAlign: "center",
  },

  citiesWrap: {
    position: "relative",
    marginTop: 4,
    width: "100%",
    overflow: "hidden",
  },
  citiesGrid: {
    paddingTop: 8,
    // No paddingRight — was clipping the last column.
  },
  tileRail: { gap: 16, paddingVertical: 4, flexDirection: "row" },
  tile: {
    borderRadius: 8,
    overflow: "hidden",
    position: "relative",
    backgroundColor: Studently.color.bgWash,
    display: "flex",
  },
  tileImage: {
    ...StyleSheet.absoluteFill,
    width: "100%" as unknown as number,
    height: "100%" as unknown as number,
    zIndex: 0,
  },
  tileOverlayHost: {
    ...StyleSheet.absoluteFill,
    zIndex: 1,
    pointerEvents: "none",
  },
  tileLabel: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    width: "100%" as unknown as number,
    paddingHorizontal: 8,
    paddingBottom: 10,
    paddingTop: 8,
    textAlign: "center",
    fontFamily: Studently.type.bodySemi,
    fontSize: 16,
    fontWeight: "600",
    lineHeight: 20,
    color: "#ffffff",
    zIndex: 2,
  },

  pillRow: { gap: 8, paddingBottom: 4 },
  railPill: {
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
    backgroundColor: Studently.color.bg,
  },
  railPillActive: { backgroundColor: Studently.color.primaryDeep },
  railPillText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 14,
    color: Studently.color.inkMuted,
  },
  railPillTextActive: { color: "#fff" },

  card: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    overflow: "hidden",
    flexShrink: 0,
  },
  cardMedia: { height: 148, position: "relative", backgroundColor: Studently.color.bgWash },
  cardImg: { width: "100%", height: "100%" },
  cardTag: {
    position: "absolute",
    left: 8,
    top: 8,
    backgroundColor: "rgba(18,24,38,0.78)",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  cardTagText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 11,
    color: "#fff",
  },
  heart: {
    position: "absolute",
    right: 8,
    top: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  dots: {
    position: "absolute",
    bottom: 8,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    gap: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 99,
    backgroundColor: "rgba(255,255,255,0.55)",
  },
  dotActive: { width: 16, backgroundColor: "#fff" },
  cardBody: { padding: 12, gap: 4 },
  cardTitle: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: Studently.color.ink,
  },
  cardArea: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    color: Studently.color.inkMuted,
  },
  utilRow: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: 4 },
  utilChip: {
    backgroundColor: Studently.color.primaryMist,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  utilChipText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 10,
    color: Studently.color.primaryDeep,
  },
  cardPrice: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: Studently.color.ink,
    marginTop: 6,
  },
  cardPriceUnit: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    color: Studently.color.inkMuted,
  },

  trustBand: {
    width: "100%",
    // Amber TrustPilotBanner mint wash (Studently social proof)
    backgroundColor: "#e9f9f2",
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#e5e7eb",
  },
  testimonialRail: { gap: 14 },
  testimonialCard: {
    width: 300,
    backgroundColor: "#fff",
    borderRadius: 8,
    padding: 20,
    gap: 10,
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },
  stars: { flexDirection: "row", gap: 2 },
  testimonialQuote: {
    fontFamily: Studently.type.body,
    fontSize: 14,
    lineHeight: 22,
    color: Studently.color.ink,
    minHeight: 66,
  },
  testimonialName: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: Studently.color.ink,
    marginTop: 4,
  },
  testimonialPlace: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    color: Studently.color.inkMuted,
  },

  valueGrid: { flexDirection: "row", flexWrap: "wrap", gap: 20 },
  valueGridNarrow: { flexDirection: "column" },
  valueCard: {
    flexGrow: 1,
    flexBasis: 220,
    gap: 10,
    paddingVertical: 8,
  },
  valueIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Studently.color.primaryMist,
    alignItems: "center",
    justifyContent: "center",
  },
  valueTitle: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 17,
    color: Studently.color.ink,
  },
  valueBody: {
    fontFamily: Studently.type.body,
    fontSize: 14,
    lineHeight: 22,
    color: Studently.color.inkMuted,
  },

  promoRow: { flexDirection: "row", gap: 16 },
  promoRowNarrow: { flexDirection: "column" },
  promoCard: {
    flex: 1,
    borderRadius: 12,
    padding: 22,
    gap: 10,
    minHeight: 200,
    justifyContent: "space-between",
  },
  promoWarm: { backgroundColor: "#FEF3C7" },
  promoMist: { backgroundColor: Studently.color.primaryMist },
  promoDeep: { backgroundColor: Studently.color.primaryDeep },
  promoTitle: {
    fontFamily: Studently.type.displayMedium,
    fontSize: 20,
    color: Studently.color.primaryDeep,
  },
  promoTitleOnDark: { color: "#fff" },
  promoBody: {
    fontFamily: Studently.type.body,
    fontSize: 14,
    lineHeight: 21,
    color: Studently.color.inkMuted,
    flex: 1,
  },
  promoBodyOnDark: { color: "rgba(255,255,255,0.78)" },
  promoBtn: {
    alignSelf: "flex-start",
    backgroundColor: Studently.color.primary,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginTop: 8,
  },
  promoBtnOnDark: { backgroundColor: "#fff" },
  promoBtnText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13,
    color: "#fff",
  },
  promoBtnTextOnDark: { color: Studently.color.primaryDeep },

  steps: { flexDirection: "row", alignItems: "stretch", gap: 0 },
  stepsNarrow: { flexDirection: "column", gap: 16 },
  stepWrap: { flex: 1, flexDirection: "row", alignItems: "center" },
  stepCard: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 10,
  },
  stepCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Studently.color.primaryMist,
    borderWidth: 2,
    borderColor: Studently.color.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  stepN: {
    fontFamily: Studently.type.display,
    fontSize: 22,
    color: Studently.color.primary,
  },
  stepTitle: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 16,
    color: Studently.color.ink,
    textAlign: "center",
  },
  stepBody: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    lineHeight: 20,
    color: Studently.color.inkMuted,
    textAlign: "center",
  },
  stepDash: {
    width: 40,
    borderTopWidth: 2,
    borderStyle: "dashed",
    borderColor: Studently.color.border,
    marginTop: -40,
  },

  bannerCard: {
    flex: 1,
    minHeight: 220,
    borderRadius: 12,
    overflow: "hidden",
    padding: 28,
    justifyContent: "flex-end",
    gap: 8,
    position: "relative",
  },
  bannerOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(18,24,38,0.55)",
  },
  bannerTitle: {
    fontFamily: Studently.type.displayMedium,
    fontSize: 24,
    color: "#fff",
    zIndex: 1,
  },
  bannerBody: {
    fontFamily: Studently.type.body,
    fontSize: 14,
    lineHeight: 21,
    color: "rgba(255,255,255,0.85)",
    zIndex: 1,
    maxWidth: 360,
  },
  bannerBtn: {
    alignSelf: "flex-start",
    backgroundColor: "#fff",
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginTop: 8,
    zIndex: 1,
  },
  bannerBtnText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13,
    color: Studently.color.primaryDeep,
  },

  dirTabs: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: Studently.color.border,
    gap: 4,
  },
  dirTab: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  dirTabActive: { borderBottomColor: Studently.color.primary },
  dirTabText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: Studently.color.inkMuted,
  },
  dirTabTextActive: { color: Studently.color.primary },
  dirLinks: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  dirLink: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: Studently.color.bg,
  },
  dirLinkText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 13,
    color: Studently.color.ink,
  },

  helpGrid: { flexDirection: "row", gap: 14 },
  helpGridNarrow: { flexDirection: "column" },
  helpCard: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Studently.color.border,
    padding: 18,
    gap: 8,
    alignItems: "flex-start",
  },
  helpIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  helpTitle: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    color: Studently.color.ink,
  },
  helpMeta: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    color: Studently.color.inkMuted,
  },

  footer: {
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: Studently.color.border,
    paddingTop: 40,
    paddingBottom: 32,
  },
  footerInner: { maxWidth: 1400, width: "100%", alignSelf: "center" },
  footerGrid: { flexDirection: "row", gap: 40, marginBottom: 28 },
  footerGridNarrow: { flexDirection: "column", gap: 24 },
  footerBrandCol: { flex: 1.3, gap: 10, maxWidth: 320 },
  footerBrand: {
    fontFamily: Studently.type.display,
    fontSize: 24,
    color: Studently.color.primary,
  },
  footerTag: {
    fontFamily: Studently.type.body,
    fontSize: 14,
    lineHeight: 21,
    color: Studently.color.inkMuted,
  },
  footerHead: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 12,
    color: Studently.color.ink,
    marginBottom: 10,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  footerLink: {
    fontFamily: Studently.type.body,
    fontSize: 14,
    color: Studently.color.inkMuted,
    marginBottom: 8,
  },
  footerCopy: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    color: Studently.color.inkFaint,
  },

  homeBackdrop: {
    position: "fixed" as unknown as "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: "100vw" as unknown as number,
    height: "100vh" as unknown as number,
    zIndex: 99,
  },
  homeDropdownMenu: {
    position: "absolute",
    top: 44,
    right: 0,
    width: 220,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingVertical: 8,
    paddingHorizontal: 6,
    zIndex: 100,
    boxShadow: "0 6px 16px rgba(0, 0, 0, 0.12)",
  },
  homeLoginBanner: {
    backgroundColor: "#F1F5F9",
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 6,
  },
  homeLoginBannerText: {
    fontFamily: Studently.type.bodyBold,
    fontStyle: "italic",
    fontSize: 15,
    color: "#2C3E50",
  },
  homeMenuItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    gap: 12,
  },
  homeMenuText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: "#334155",
  },
  homeMenuDivider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 4,
  },
});

const mobileHeaderStyles = StyleSheet.create({
  home: { height: 64, minHeight: 64, maxWidth: '100%' },
  inner: { height: 64, paddingHorizontal: 16, paddingVertical: 10, gap: 12, minWidth: 0 },
  brand: { flexShrink: 0 },
  links: { gap: 0, flexShrink: 0 },
  account: { width: 44, height: 44, borderRadius: 22 },
});
