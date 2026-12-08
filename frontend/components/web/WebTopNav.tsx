import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { useCallback, useEffect, useState } from "react";
import { useLocalSearchParams, usePathname, useRouter } from "expo-router";
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { DesktopScaleToggle } from "@/components/ui/DesktopScaleToggle";
import { DesktopSearchHeader } from "./DesktopSearchHeader";
import { DESKTOP_SEARCH_HEADER as H } from "@/constants/desktopSearchMotion";
import { ProductSwitchControl } from "@/components/campus/ProductSwitchControl";
import { DownloadAppButton } from "@/components/web/DownloadAppButton";
import { StudentlyLogo } from "@/components/common/StudentlyLogo";
import { StudentlyAuthModal } from "@/components/auth/StudentlyAuthModal";
import { SearchAutocomplete } from "@/components/search/SearchAutocomplete";
import { isNearby, nearbyFallbackLabel } from "@/components/search/searchDisplay";
import { Studently } from "@/constants/theme";
import { HOST_LISTINGS_PATH } from "@/constants/hostRoutes";
import {
  CAMPUS_MOBILE_DEFAULT_HREF,
  MOBILE_FOOTER_MAX_WIDTH,
} from "@/constants/mobileNavConfig";
import {
  WEB_CONTENT_MAX,
  WEB_CONTENT_PAD_X,
  WEB_NAV_HEIGHT,
} from "@/constants/webLayout";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { useNetwork } from "@/features/network/NetworkProvider";
import { openCreateListing } from "@/features/auth/useEnsureSession";
import { useHostingNavState } from "@/features/listings/useHostingNavState";
import { campusFilterLabel } from "@/features/universities/useInstitutions";
import { useUniversities } from "@/features/universities/useUniversities";
import {
  homeBrowseHref,
  parseCsvParam,
} from "@/lib/browseSearchUrl";
import { applySearchSelection, applySearchText } from '@/features/search/selection';
import { setStudentlyProduct } from "@/lib/studentlyProduct";
import { parseBrowseState, serializeBrowseState, type BrowseState, type BrowseParams } from '@/features/matcher/browseState';
import type { SearchSuggestion } from '@/features/search/types';

type Props = {
  showSearch?: boolean;
  homeSearch?: { value: string; onChangeText: (value: string) => void };
  homeHeaderVisible?: boolean;
};

export function WebTopNav({ showSearch = false, homeSearch, homeHeaderVisible = true }: Props) {
  const { width } = useWindowDimensions();
  const mobile = width < 900;
  const desktop = Platform.OS === "web" && !mobile;
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);

  const router = useRouter();
  const pathname = usePathname();
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const params = useLocalSearchParams() as BrowseParams;
  const onBrowse = pathname.includes("/search");
  const universities = useUniversities();
  const { isSignedIn, hasClerkSession, user, logout } = useAuthSession();
  const { isOffline } = useNetwork();
  const displayName = user
    ? [user.firstName, user.lastName].filter(Boolean).join(" ") ||
      user.email ||
      "Account"
    : "Account";

  const [menuOpen, setMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [searchVal, setSearchVal] = useState("");
  const [selectedPlace,setSelectedPlace]=useState<{id:string;label:string}|null>(null);
  const selectedAreas=parseCsvParam(params.areas);
  const selectedCity=typeof params.city==='string'?params.city:'';
  const selectedCampus=universities.data?.find(u=>u.id===params.campusId||parseCsvParam(params.universitySlugs).includes(u.slug));
  const selectionLabel=homeSearch?'':selectedAreas[0]||(selectedCity?selectedCity.split('-').map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(' '):'')||
    (selectedCampus?.displayName??selectedCampus?.name)||
    (params.placeId?(selectedPlace?.id===params.placeId?selectedPlace.label:'Selected property'):'')||
    (params.locationId?(selectedPlace?.id===params.locationId?selectedPlace.label:nearbyFallbackLabel(params.kind)):'');

  useEffect(() => {
    if (!showSearch || homeSearch) return;
    const q = typeof params.q === "string" ? params.q.trim() : "";
    const areas = parseCsvParam(params.areas);
    const slugs = parseCsvParam(params.universitySlugs);
    const campusId =
      typeof params.campusId === "string" ? params.campusId.trim() : "";

    if (q) {
      setSearchVal(q);
      return;
    }
    if (typeof params.city === 'string' && params.city) {
      setSearchVal(params.city.split('-').map(word=>word.charAt(0).toUpperCase()+word.slice(1)).join(' '));
      return;
    }
    if (params.placeId) { setSearchVal(value=>value || 'Selected property'); return; }
    if (params.locationId) { setSearchVal(value=>value || nearbyFallbackLabel(params.kind)); return; }
    if (areas.length > 0) {
      setSearchVal(areas[0]!);
      return;
    }
    if (campusId || slugs.length > 0) {
      const campus = campusId
        ? universities.data?.find((u) => u.id === campusId)
        : universities.data?.find((u) => u.slug === slugs[0]);
      if (campus) {
        setSearchVal(campus.displayName ?? campus.name);
      }
      return;
    }
    setSearchVal("");
  }, [
    showSearch,
    params.q,
    params.city,
    params.placeId,
    params.locationId,
    params.kind,
    params.areas,
    params.campusId,
    params.universitySlugs,
    universities.data,
  ]);

  const writeSearch = useCallback((next: BrowseState, label: string) => {
    setSearchVal(label);
    if (onBrowse) router.setParams(serializeBrowseState(next) as never);
    else router.push(homeBrowseHref(next.filters) as never);
  }, [onBrowse,router]);
  const onSelectSearch = useCallback((suggestion: SearchSuggestion) => {
    const next=applySearchSelection(parseBrowseState(params),suggestion);
    const selectedId=suggestion.type==='place'?next.filters.placeId:isNearby(suggestion)?next.filters.locationId:null;
    setSelectedPlace(selectedId?{id:selectedId,label:suggestion.label.en}:null);
    writeSearch(next,suggestion.label.en);
  }, [params,writeSearch]);
  const onSubmitText = useCallback((query: string) => {
    writeSearch(applySearchText(parseBrowseState(params),query),query);
  }, [params,writeSearch]);
  const onClearSearch = useCallback(() => onSubmitText(''), [onSubmitText]);

  const handleProfileTriggerClick = () => {
    setMenuOpen((prev) => !prev);
  };

  const handleLogoutClick = async () => {
    setMenuOpen(false);
    await logout();
  };

  const { showBecomeAHost, showSwitchToHosting } = useHostingNavState();

  const handleBecomeAHostClick = () => {
    if (!isSignedIn) {
      setAuthModalOpen(true);
      return;
    }
    openCreateListing(router);
  };

  const handleSwitchToHostingClick = () => {
    if (!isSignedIn) {
      setAuthModalOpen(true);
      return;
    }
    router.push(HOST_LISTINGS_PATH as never);
  };


  const content = (
    <View testID="search-page-header" style={[styles.bar, mobile && mobileHeaderStyles.bar, desktop && { position: 'relative', height: designSize(H.height), minHeight: designSize(H.height) }]}>
      <View style={[styles.inner, showSearch && styles.innerSearch, mobile && mobileHeaderStyles.inner, desktop && { height: designSize(H.innerHeight), minHeight: designSize(H.innerHeight), paddingVertical: 0 }]}>
        <Pressable
          onPress={() => {
            if (pathname === "/" || pathname === "") {
              if (Platform.OS === "web" && typeof document !== "undefined") {
                document.getElementById("studently-web-shell")?.scrollTo({ top: 0, behavior: "smooth" });
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
              return;
            }
            router.push("/");
          }}
          accessibilityRole="link"
          accessibilityLabel="Studently home"
          style={StyleSheet.flatten([styles.brandHit, mobile && mobileHeaderStyles.brand, desktop && { flexShrink: 0 }])}
        >
          <StudentlyLogo size={mobile ? 32 : designSize(40)} />
          {(!mobile || !showSearch) && <Text style={styles.brand}>Studently</Text>}
        </Pressable>

        {showSearch ? (
          <View style={[styles.searchWrap, mobile && mobileHeaderStyles.search, desktop && { minWidth: 0, maxWidth: "100%" }]}>
            <SearchAutocomplete
              value={homeSearch?.value ?? searchVal}
              onChangeText={homeSearch?.onChangeText ?? setSearchVal}
              {...(desktop ? {desktopActive:homeHeaderVisible,desktopSelectionLabel:selectionLabel} : {})}
              placeholder="Search by city, area, university, or listing"
              onSelect={onSelectSearch}
              onSubmitText={onSubmitText}
              onClear={onClearSearch}
              containerStyle={styles.searchAutocomplete}
            />
          </View>
        ) : null}

        <View nativeID={desktop ? "studently-header-controls" : undefined} style={[styles.links, mobile && mobileHeaderStyles.links]}>
          {!mobile && <>
          {homeHeaderVisible ? <DesktopScaleToggle /> : null}
          <ProductSwitchControl variant="toCampus" />
          <DownloadAppButton />

          {!isSignedIn || showBecomeAHost ? (
            <Pressable
              onPress={handleBecomeAHostClick}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.hostCta,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.hostCtaText}>Become a host</Text>
            </Pressable>
          ) : null}

          {showSwitchToHosting ? (
            <Pressable
              onPress={handleSwitchToHostingClick}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.hostCta,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.hostCtaText}>Switch to hosting</Text>
            </Pressable>
          ) : null}

          </>}

          {/* PROFILE & LOGIN HEADER CONTAINER */}
          <View style={[styles.profileNavWrap, mobile && mobileHeaderStyles.profile]}>
            <Pressable
              onPress={handleProfileTriggerClick}
              style={({ pressed }) => [
                styles.profileAvatarTrigger,
                mobile && mobileHeaderStyles.account,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="User profile menu"
            >
              <View style={styles.avatarFallback}>
                <Ionicons
                  name="person-outline"
                  size={designSize(18)}
                  color={Studently.color.ink}
                />
              </View>
            </Pressable>

            {/* DESKTOP PROFILE DROPDOWN MENU */}
            {menuOpen ? (
              <>
                <Pressable
                  style={styles.backdropOverlay}
                  onPress={() => setMenuOpen(false)}
                />

                <View style={styles.dropdownMenu}>
                  {!isSignedIn ? (
                    <Pressable
                      style={({ pressed }) => [
                        styles.loginToContinueBanner,
                        pressed && styles.pressed,
                      ]}
                      onPress={() => {
                        setMenuOpen(false);
                        setAuthModalOpen(true);
                      }}
                    >
                      <Text style={styles.loginToContinueText}>
                        Login or sign up
                      </Text>
                    </Pressable>
                  ) : (
                    <View style={styles.loginToContinueBanner}>
                      <Text style={styles.loginToContinueText} numberOfLines={1}>
                        {displayName}
                      </Text>
                    </View>
                  )}

                  {/* Menu Items */}
                  <Pressable
                    style={({ pressed }) => [
                      styles.menuItem,
                      pressed && styles.menuItemHover,
                    ]}
                    onPress={() => {
                      setMenuOpen(false);
                      if (isSignedIn) {
                        if (normalizedPath !== "/profile") router.push("/profile");
                      } else {
                        setAuthModalOpen(true);
                      }
                    }}
                  >
                    <Ionicons
                      name="person-outline"
                      size={designSize(20)}
                      color="#334155"
                      style={styles.menuIcon}
                    />
                    <Text style={styles.menuText}>Profile</Text>
                  </Pressable>

                  <Pressable
                    style={({ pressed }) => [
                      styles.menuItem,
                      pressed && styles.menuItemHover,
                    ]}
                    onPress={() => {
                      setMenuOpen(false);
                      if (isSignedIn) {
                        if (normalizedPath !== "/saved") router.push("/saved");
                      } else {
                        setAuthModalOpen(true);
                      }
                    }}
                  >
                    <Ionicons
                      name="heart-outline"
                      size={designSize(20)}
                      color="#334155"
                      style={styles.menuIcon}
                    />
                    <Text style={styles.menuText}>Shortlist</Text>
                  </Pressable>

                  {mobile ? (
                    <>
                      <View style={styles.menuDivider} />
                      <Pressable
                        style={({ pressed }) => [
                          styles.menuItem,
                          pressed && styles.menuItemHover,
                        ]}
                        onPress={() => {
                          setMenuOpen(false);
                          void setStudentlyProduct("campus");
                          const target =
                            width > 0 && width <= MOBILE_FOOTER_MAX_WIDTH
                              ? CAMPUS_MOBILE_DEFAULT_HREF
                              : "/campus";
                          router.push(target as never);
                        }}
                      >
                        <Ionicons
                          name="school-outline"
                          size={designSize(20)}
                          color="#334155"
                          style={styles.menuIcon}
                        />
                        <Text style={styles.menuText}>Campus</Text>
                      </Pressable>

                      <Pressable
                        style={({ pressed }) => [
                          styles.menuItem,
                          pressed && styles.menuItemHover,
                        ]}
                        onPress={() => {
                          setMenuOpen(false);
                          if (showSwitchToHosting) handleSwitchToHostingClick();
                          else handleBecomeAHostClick();
                        }}
                      >
                        <Ionicons
                          name={showSwitchToHosting ? "swap-horizontal-outline" : "home-outline"}
                          size={designSize(20)}
                          color="#334155"
                          style={styles.menuIcon}
                        />
                        <Text style={styles.menuText}>
                          {showSwitchToHosting ? "Switch to hosting" : "Become a host"}
                        </Text>
                      </Pressable>
                    </>
                  ) : null}

                  {Platform.OS === "web" ? (
                    <Pressable
                      style={({ pressed }) => [
                        styles.menuItem,
                        pressed && styles.menuItemHover,
                      ]}
                      onPress={() => {
                        setMenuOpen(false);
                      }}
                    >
                      <Ionicons
                        name="download-outline"
                        size={designSize(20)}
                        color="#334155"
                        style={styles.menuIcon}
                      />
                      <Text style={styles.menuText}>Download App</Text>
                    </Pressable>
                  ) : null}

                  {/* LOGOUT (WHEN SIGNED IN) */}
                  {isSignedIn || hasClerkSession ? (
                    <>
                      <View style={styles.menuDivider} />
                      <Pressable
                        disabled={isOffline}
                        accessibilityRole="button"
                        accessibilityLabel={isOffline ? "Logout, unavailable while offline" : "Logout"}
                        accessibilityState={{ disabled: isOffline }}
                        style={({ pressed }) => [
                          styles.menuItem,
                          !isOffline && pressed && styles.menuItemHover,
                          isOffline && { opacity: 0.48 },
                        ]}
                        onPress={handleLogoutClick}
                      >
                        <Ionicons
                          name="log-out-outline"
                          size={designSize(20)}
                          color="#334155"
                          style={styles.menuIcon}
                        />
                        <View>
                          <Text style={styles.menuText}>Logout</Text>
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

      {/* STUDENTLY CUSTOM AMBER-STYLE AUTH MODAL */}
      <StudentlyAuthModal
        visible={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={() => setAuthModalOpen(false)}
      />
    </View>
  );
  return desktop ? <DesktopSearchHeader home={!!homeSearch} visible={homeHeaderVisible}>{content}</DesktopSearchHeader> : content;
}

const baseStyles = StyleSheet.create({
  bar: {
    position: "sticky" as unknown as "relative",
    top: 0,
    left: 0,
    right: 0,
    width: "100%",
    maxWidth: "100%",
    height: WEB_NAV_HEIGHT,
    minHeight: WEB_NAV_HEIGHT,
    zIndex: 200,
    flexShrink: 0,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    boxSizing: "border-box",
    overflow: "visible",
  },
  inner: {
    maxWidth: WEB_CONTENT_MAX,
    width: "100%",
    minHeight: WEB_NAV_HEIGHT,
    marginHorizontal: "auto" as unknown as number,
    alignSelf: "center",
    paddingHorizontal: WEB_CONTENT_PAD_X,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 20,
    boxSizing: "border-box",
  },
  innerSearch: {
    justifyContent: "flex-start",
  },
  brandHit: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 4,
    paddingRight: 8,
  },
  brand: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 22,
    color: Studently.color.primary,
    letterSpacing: -0.6,
  },
  searchWrap: {
    flex: 1,
    maxWidth: 520,
    zIndex: 50,
    overflow: "visible",
  },
  searchAutocomplete: {
    flex: 1,
    maxWidth: 520,
  },
  links: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginLeft: "auto",
    flexShrink: 0,
  },
  hostCta: {
    paddingVertical: 8,
    paddingHorizontal: 4,
    cursor: "pointer",
  },
  hostCtaText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    color: Studently.color.ink,
    textDecorationLine: "underline",
  },

  // PROFILE & DROPDOWN STYLES
  profileNavWrap: {
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginLeft: 4,
  },
  profileAvatarTrigger: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarImg: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  avatarFallback: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    opacity: 0.8,
  },
  backdropOverlay: {
    position: "fixed" as unknown as "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: "100vw" as unknown as number,
    height: "100vh" as unknown as number,
    zIndex: 99,
  },
  dropdownMenu: {
    position: "absolute",
    top: 48,
    right: 0,
    width: 230,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingVertical: 8,
    paddingHorizontal: 6,
    zIndex: 100,
    boxShadow: "0 6px 16px rgba(0, 0, 0, 0.12)",
  },
  loginToContinueBanner: {
    backgroundColor: "#F1F5F9",
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 6,
  },
  loginToContinueText: {
    fontFamily: Studently.type.bodyBold,
    fontStyle: "italic",
    fontSize: 15,
    color: "#2C3E50",
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    gap: 12,
  },
  menuItemHover: {
    backgroundColor: "#F8FAFC",
  },
  menuIcon: {
    width: 22,
  },
  menuText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    color: "#334155",
  },
  menuDivider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 4,
  },
});

const mobileHeaderStyles = StyleSheet.create({
  bar: { height: 64, minHeight: 64 },
  inner: { minHeight: 64, height: 64, paddingHorizontal: 12, paddingVertical: 10, gap: 10 },
  brand: { minWidth: 36, height: 44, paddingRight: 0, paddingVertical: 0, flexShrink: 0, justifyContent: 'center' },
  search: { minWidth: 0, flexShrink: 1 },
  links: { gap: 0, marginLeft: 0 },
  profile: { marginLeft: 0 },
  account: { width: 44, height: 44, borderRadius: 22 },
});
