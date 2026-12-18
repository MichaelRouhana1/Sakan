import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { usePathname, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DesktopScaleToggle } from "@/components/ui/DesktopScaleToggle";
import { ProductSwitchControl } from "@/components/campus/ProductSwitchControl";
import { StudentlyLogo } from "@/components/common/StudentlyLogo";
import { CAMPUS_TOOLS } from "@/components/campus/campusTools";
import { DownloadAppButton } from "@/components/web/DownloadAppButton";
import { WebProfileMenu } from "@/components/web/WebProfileMenu";
import {
  CAMPUS_MOBILE_DEFAULT_HREF,
  MOBILE_FOOTER_MAX_WIDTH,
} from "@/constants/mobileNavConfig";
import { Studently } from "@/constants/theme";
import { useSuppressMobileFooter } from "@/features/navigation/mobileFooterStore";
import { safeBack } from "@/lib/safeBack";
import { setStudentlyProduct } from "@/lib/studentlyProduct";
import {
  WEB_CONTENT_MAX,
  WEB_CONTENT_PAD_X,
  WEB_NAV_HEIGHT,
} from "@/constants/webLayout";

const MOBILE_NAV_BREAKPOINT = 900;
const MOBILE_HEADER_HEIGHT = 54;

const NAV_ITEMS = CAMPUS_TOOLS;

function hapticSelect() {
  if (Platform.OS !== "web") {
    void Haptics.selectionAsync().catch(() => {});
  }
}

export function CampusTopNav() {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);

  const pathname = usePathname();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const compact = width < MOBILE_NAV_BREAKPOINT;
  const [drawerOpen, setDrawerOpen] = useState(false);
  useSuppressMobileFooter(drawerOpen);

  const onCalculator = pathname.includes("/calculator");
  const onCalendar = pathname.includes("/calendar");
  const onSchedule = pathname.includes("/schedule");
  const onBenefits = pathname.includes("/benefits");
  const onBenefitDetail = /^\/campus\/benefits\/[^/]+\/?$/.test(pathname);
  const onHome = pathname === "/campus" || pathname === "/campus/";
  const isMobileCampus =
    Platform.OS !== "web" || (width > 0 && width <= MOBILE_FOOTER_MAX_WIDTH);
  const showMenuButton = compact && !isMobileCampus;
  const showBack = isMobileCampus ? onBenefitDetail : compact && !onHome;
  const veryNarrowPhone = compact && width < 360;
  const showSegmentIcons = !veryNarrowPhone;
  const topInset = Platform.OS === "web" ? 0 : insets.top;

  const isActive = (match: (typeof NAV_ITEMS)[number]["match"]) => {
    if (match === "calculator") return onCalculator;
    if (match === "calendar") return onCalendar;
    if (match === "schedule") return onSchedule;
    return onBenefits;
  };

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!showMenuButton) setDrawerOpen(false);
  }, [showMenuButton]);

  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

  const go = (href: string) => {
    setDrawerOpen(false);
    if (normalizedPath === href) {
      if (Platform.OS === "web" && typeof document !== "undefined") {
        document.getElementById("studently-campus")?.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }
    if (href === "/campus" && Platform.OS !== "web" && router.canGoBack()) {
      router.dismissTo("/campus" as never);
      return;
    }
    router.push(href as never);
  };

  const goCampusHome = () => {
    setDrawerOpen(false);
    const homeHref = isMobileCampus ? CAMPUS_MOBILE_DEFAULT_HREF : "/campus";
    const atHome = isMobileCampus ? onCalculator : onHome;
    if (atHome) {
      if (Platform.OS === "web" && typeof document !== "undefined") {
        document.getElementById("studently-campus")?.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }
    if (Platform.OS === "android" && router.canGoBack()) {
      router.dismissTo(homeHref as never);
      return;
    }
    router.navigate(homeHref as never);
  };

  const goHousing = () => {
    hapticSelect();
    setDrawerOpen(false);
    void setStudentlyProduct("housing");
    if (Platform.OS === "web") {
      router.push("/" as never);
      return;
    }
    router.replace("/" as never);
  };

  return (
    <View
      style={[
        styles.bar,
        compact && styles.barCompact,
        topInset > 0 && { paddingTop: topInset },
      ]}
      accessibilityRole="header"
    >
      <View
        style={[
          styles.inner,
          compact && styles.innerCompact,
          {
            paddingHorizontal: veryNarrowPhone
              ? 12
              : compact
                ? 16
                : WEB_CONTENT_PAD_X,
          },
        ]}
      >
        <View style={styles.brandGroup}>
          {showBack ? (
            <Pressable
              onPress={() => {
                hapticSelect();
                safeBack((onBenefitDetail ? "/campus/benefits" : "/campus") as never);
              }}
              accessibilityRole="button"
              accessibilityLabel={
                onBenefitDetail ? "Back to benefits" : "Back to Campus"
              }
              hitSlop={6}
              style={({ pressed }) => [
                styles.backBtn,
                pressed && styles.backBtnPressed,
              ]}
            >
              <Ionicons
                name="chevron-back"
                size={22}
                color={Studently.color.ink}
              />
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => {
              hapticSelect();
              goCampusHome();
            }}
            accessibilityRole="link"
            accessibilityLabel="Studently Campus"
            hitSlop={4}
            style={({ pressed }) => [
              styles.brandHit,
              compact && styles.brandHitCompact,
              pressed && styles.brandHitPressed,
            ]}
          >
            {/* Keep >= 32px so StudentlyLogo uses the full app mark (with cap), not the simplified favicon cut. */}
            <StudentlyLogo size={designSize(compact ? 32 : 40)} />
            {!compact ? (
              <>
                <Text testID="campus-nav-name" style={styles.brand} numberOfLines={1}>
                  Studently
                  <Text style={styles.brandProduct}> Campus</Text>
                </Text>
              </>
            ) : null}
          </Pressable>

          {!compact ? (
            <View style={[styles.tabs, width < 1060 && styles.tabsNarrow]} accessibilityRole={"navigation" as never} accessibilityLabel="Campus tools">
              {NAV_ITEMS.map((item) => (
                <NavTab
                  key={item.href}
                  label={item.shortLabel}
                  active={isActive(item.match)}
                  onPress={() => go(item.href)}
                  styles={styles}
                />
              ))}
            </View>
          ) : null}

          {compact ? (
            <View
              style={styles.segmentTrack}
              accessibilityRole="tablist"
              accessibilityLabel="Switch between Housing and Campus"
            >
              <Pressable
                onPress={goHousing}
                accessibilityRole="tab"
                accessibilityState={{ selected: false }}
                accessibilityLabel="Switch to Housing"
                hitSlop={{ top: 6, bottom: 6, left: 4, right: 2 }}
                style={({ pressed, hovered }) => [
                  styles.segmentBtn,
                  (pressed || hovered) && styles.segmentBtnHover,
                ]}
              >
                {showSegmentIcons ? (
                  <Ionicons
                    name="home-outline"
                    size={13}
                    color={Studently.color.inkMuted}
                  />
                ) : null}
                <Text style={styles.segmentLabel}>Housing</Text>
              </Pressable>

              <Pressable
                testID="campus-nav-badge"
                onPress={() => {
                  hapticSelect();
                  goCampusHome();
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: true }}
                accessibilityLabel="Campus, current section"
                hitSlop={{ top: 6, bottom: 6, left: 2, right: 4 }}
                style={({ pressed }) => [
                  styles.segmentBtn,
                  styles.segmentBtnActive,
                  pressed && styles.segmentBtnActivePressed,
                ]}
              >
                {showSegmentIcons ? (
                  <Ionicons
                    name="school"
                    size={13}
                    color={Studently.color.primary}
                  />
                ) : null}
                <Text style={styles.segmentLabelActive}>Campus</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        {compact ? (
          Platform.OS === "web" ? (
            <View style={styles.compactActions}>
              <WebProfileMenu />
              {showMenuButton ? (
                <Pressable
                  onPress={() => setDrawerOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Open menu"
                  accessibilityState={{ expanded: drawerOpen }}
                  hitSlop={4}
                  style={({ pressed }) => [
                    styles.menuBtn,
                    pressed && styles.menuBtnPressed,
                  ]}
                >
                  <Ionicons name="menu" size={20} color={Studently.color.ink} />
                </Pressable>
              ) : null}
            </View>
          ) : null
        ) : (
          <View style={styles.links}>
            {/* Dev-only control; it would crowd the tabs below 1100px. */}
            {width >= 1100 ? <DesktopScaleToggle /> : null}
            <ProductSwitchControl variant="toHousing" />
            <WebProfileMenu />
          </View>
        )}
      </View>

      <Modal
        visible={drawerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDrawerOpen(false)}
      >
        <View style={styles.drawerRoot}>
          <Pressable
            style={styles.drawerBackdrop}
            onPress={() => setDrawerOpen(false)}
            accessibilityLabel="Close menu"
          />
          <View
            style={styles.drawerPanel}
            accessibilityRole="menu"
            accessibilityLabel="Campus navigation"
          >
            <View style={styles.drawerHeader}>
              <Text style={styles.drawerTitle}>Campus</Text>
              <Pressable
                onPress={() => setDrawerOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Close menu"
                style={styles.drawerClose}
              >
                <Ionicons name="close" size={designSize(22)} color={Studently.color.ink} />
              </Pressable>
            </View>

            <View style={styles.drawerLinks}>
              {NAV_ITEMS.map((item) => {
                const active = isActive(item.match);
                return (
                  <Pressable
                    key={item.href}
                    onPress={() => go(item.href)}
                    accessibilityRole="menuitem"
                    accessibilityState={{ selected: active }}
                    style={({ pressed }) => [
                      styles.drawerLink,
                      active && styles.drawerLinkActive,
                      pressed && styles.drawerLinkPressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.drawerLinkText,
                        active && styles.drawerLinkTextActive,
                      ]}
                    >
                      {item.label}
                    </Text>
                    {active ? (
                      <View style={styles.drawerActiveDot} />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.drawerDivider} />

            <View style={styles.drawerExtras}>
              <ProductSwitchControl
                variant="toHousing"
                style={styles.drawerSwitch}
                textStyle={styles.drawerSwitchText}
              />
              {Platform.OS === "web" ? <DownloadAppButton /> : null}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function NavTab({
  label,
  active,
  onPress,
  styles,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  styles: typeof baseStyles;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      accessibilityRole="link"
      accessibilityState={{ selected: active }}
      {...(Platform.OS === "web"
        ? ({ "aria-current": active ? "page" : undefined } as object)
        : null)}
      style={styles.tab}
    >
      <Text
        style={[
          styles.tabLabel,
          hovered && styles.tabLabelHover,
          active && styles.tabLabelActive,
        ]}
      >
        {label}
      </Text>
      {active ? <View style={styles.tabIndicator} /> : null}
    </Pressable>
  );
}
const baseStyles = StyleSheet.create({
  bar: {
    position: "sticky" as unknown as "relative",
    top: 0,
    left: 0,
    right: 0,
    width: "100%",
    maxWidth: "100%",
    minHeight: WEB_NAV_HEIGHT,
    zIndex: 200,
    flexShrink: 0,
    backgroundColor: Platform.OS === "web" ? "rgba(255, 255, 255, 0.94)" : "#FFFFFF",
    borderBottomWidth: Platform.OS === "web" ? 1 : StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(26, 26, 26, 0.08)",
    boxSizing: "border-box",
    overflow: "visible",
    ...(Platform.OS === "web"
      ? ({
          backdropFilter: "saturate(180%) blur(14px)",
          WebkitBackdropFilter: "saturate(180%) blur(14px)",
        } as object)
      : {
          shadowColor: "#121826",
          shadowOpacity: 0.04,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 2 },
          elevation: 2,
        }),
  },
  barCompact: {
    minHeight: MOBILE_HEADER_HEIGHT,
  },
  inner: {
    maxWidth: WEB_CONTENT_MAX,
    width: "100%",
    minHeight: WEB_NAV_HEIGHT,
    marginHorizontal: "auto" as unknown as number,
    alignSelf: "center",
    paddingHorizontal: WEB_CONTENT_PAD_X,
    paddingVertical: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 20,
    boxSizing: "border-box",
  },
  innerCompact: {
    minHeight: MOBILE_HEADER_HEIGHT,
    gap: 10,
    paddingVertical: 8,
  },
  brandGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1,
    minWidth: 0,
  },
  backBtn: {
    width: 34,
    height: 34,
    marginLeft: -6,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null),
  },
  backBtnPressed: {
    backgroundColor: "#F1F2F4",
  },
  brandHit: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingVertical: 3,
    paddingRight: 4,
    flexShrink: 1,
    minWidth: 0,
    cursor: "pointer",
  },
  brandHitCompact: {
    gap: 0,
    paddingRight: 0,
  },
  brandHitPressed: {
    opacity: 0.72,
  },
  brand: {
    flexShrink: 0,
    fontFamily: Studently.type.bodyBold,
    fontSize: 22,
    color: Studently.color.primary,
    letterSpacing: -0.6,
  },
  brandProduct: {
    fontFamily: Studently.type.body,
    color: Studently.color.inkMuted,
    letterSpacing: -0.4,
  },
  links: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginLeft: "auto",
    flexShrink: 0,
  },
  tabs: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "stretch",
    gap: 28,
    marginLeft: 28,
    flexShrink: 0,
  },
  tabsNarrow: {
    gap: 18,
    marginLeft: 24,
  },
  tab: {
    justifyContent: "center",
    position: "relative",
    paddingHorizontal: 1,
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null),
  },
  tabLabel: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 15,
    letterSpacing: -0.1,
    color: Studently.color.inkMuted,
    ...(Platform.OS === "web"
      ? ({
          transitionProperty: "color",
          transitionDuration: "160ms",
          transitionTimingFunction: "ease-out",
        } as object)
      : null),
  },
  tabLabelHover: {
    color: Studently.color.ink,
  },
  tabLabelActive: {
    fontFamily: Studently.type.bodySemi,
    color: Studently.color.ink,
  },
  // Flush with the header's bottom rule, so the active tab reads as part of the bar's edge.
  tabIndicator: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 2,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    backgroundColor: Studently.color.ink,
  },  compactActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginLeft: "auto",
    flexShrink: 0,
  },
  segmentTrack: {
    flexDirection: "row",
    alignItems: "center",
    height: 36,
    padding: 3,
    borderRadius: Studently.radius.pill,
    backgroundColor: "#F1F2F4",
    borderWidth: 1,
    borderColor: "rgba(26, 26, 26, 0.06)",
  },
  segmentBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    height: 28,
    paddingHorizontal: 11,
    borderRadius: Studently.radius.pill,
    ...(Platform.OS === "web"
      ? ({
          cursor: "pointer",
          transitionProperty: "background-color, color",
          transitionDuration: "160ms",
          transitionTimingFunction: "ease-out",
        } as object)
      : null),
  },
  segmentBtnHover: {
    backgroundColor: "rgba(26, 26, 26, 0.05)",
  },
  segmentBtnActive: {
    backgroundColor: "#FFFFFF",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(26, 26, 26, 0.07)",
    ...(Platform.OS === "web"
      ? ({
          boxShadow: "0 1px 3px rgba(18, 24, 38, 0.1), 0 1px 1px rgba(18, 24, 38, 0.04)",
        } as object)
      : {
          shadowColor: "#121826",
          shadowOpacity: 0.1,
          shadowRadius: 4,
          shadowOffset: { width: 0, height: 1 },
          elevation: 2,
        }),
  },
  segmentBtnActivePressed: {
    opacity: 0.88,
  },
  segmentLabel: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 12.5,
    lineHeight: 16,
    letterSpacing: -0.1,
    color: Studently.color.inkMuted,
  },
  segmentLabelActive: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 12.5,
    lineHeight: 16,
    letterSpacing: -0.1,
    color: Studently.color.ink,
  },
  menuBtn: {
    width: 36,
    height: 36,
    borderRadius: Studently.radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1F2F4",
    borderWidth: 1,
    borderColor: "rgba(26, 26, 26, 0.06)",
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null),
  },
  menuBtnPressed: {
    opacity: 0.78,
  },
  drawerRoot: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  drawerBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(18, 24, 38, 0.42)",
  },
  drawerPanel: {
    width: "100%",
    maxWidth: 340,
    height: "100%",
    backgroundColor: Studently.color.surface,
    paddingTop: Platform.OS === "web" ? 20 : 48,
    paddingBottom: 28,
    paddingHorizontal: 20,
    borderLeftWidth: 1,
    borderLeftColor: Studently.color.border,
    ...(Platform.OS === "web"
      ? ({
          boxShadow: "-12px 0 40px rgba(18, 24, 38, 0.16)",
        } as object)
      : {
          shadowColor: "#121826",
          shadowOpacity: 0.18,
          shadowRadius: 24,
          shadowOffset: { width: -8, height: 0 },
          elevation: 12,
        }),
  },
  drawerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  drawerTitle: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 18,
    color: Studently.color.ink,
    letterSpacing: -0.3,
  },
  drawerClose: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Studently.color.surfaceMuted,
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null),
  },
  drawerLinks: {
    gap: 4,
  },
  drawerLink: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: Studently.radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null),
  },
  drawerLinkActive: {
    backgroundColor: Studently.color.primaryMist,
  },
  drawerLinkPressed: {
    opacity: 0.9,
  },
  drawerLinkText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 16,
    color: Studently.color.inkMuted,
  },
  drawerLinkTextActive: {
    fontFamily: Studently.type.bodyBold,
    color: Studently.color.primary,
  },
  drawerActiveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Studently.color.primary,
  },
  drawerDivider: {
    height: 1,
    backgroundColor: "#E2E8F0",
    marginVertical: 16,
  },
  drawerExtras: {
    gap: 14,
    alignItems: "flex-start",
  },
  drawerSwitch: {
    paddingVertical: 12,
    paddingHorizontal: 4,
    minHeight: 44,
    justifyContent: "center",
  },
  drawerSwitchText: {
    fontSize: 16,
  },
});
