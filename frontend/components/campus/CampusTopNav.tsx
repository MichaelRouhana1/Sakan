import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Ionicons } from "@expo/vector-icons";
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
import { DesktopScaleToggle } from "@/components/ui/DesktopScaleToggle";
import { ProductSwitchControl } from "@/components/campus/ProductSwitchControl";
import { StudentlyLogo } from "@/components/common/StudentlyLogo";
import { DownloadAppButton } from "@/components/web/DownloadAppButton";
import { WebProfileMenu } from "@/components/web/WebProfileMenu";
import { Studently } from "@/constants/theme";
import { useSuppressMobileFooter } from "@/features/navigation/mobileFooterStore";
import { safeBack } from "@/lib/safeBack";
import {
  WEB_CONTENT_MAX,
  WEB_CONTENT_PAD_X,
  WEB_NAV_HEIGHT,
} from "@/constants/webLayout";

const MOBILE_NAV_BREAKPOINT = 900;

const NAV_ITEMS = [
  { href: "/campus", label: "Home", match: "home" as const },
  {
    href: "/campus/calculator",
    label: "Calculator",
    match: "calculator" as const,
  },
  { href: "/campus/calendar", label: "Calendar", match: "calendar" as const },
  { href: "/campus/schedule", label: "Schedule", match: "schedule" as const },
  { href: "/campus/benefits", label: "Benefits", match: "benefits" as const },
] as const;

export function CampusTopNav() {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const pathname = usePathname();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const compact = width < MOBILE_NAV_BREAKPOINT;
  const [drawerOpen, setDrawerOpen] = useState(false);
  useSuppressMobileFooter(drawerOpen);

  const onCalculator = pathname.includes("/calculator");
  const onCalendar = pathname.includes("/calendar");
  const onSchedule = pathname.includes("/schedule");
  const onBenefits = pathname.includes("/benefits");
  const onBenefitDetail = /^\/campus\/benefits\/[^/]+\/?$/.test(pathname);
  const onHome = pathname === "/campus" || pathname === "/campus/";
  const showBack = compact && !onHome;
  const narrowPhone = compact && width <= 430;
  const veryNarrowPhone = compact && width < 380;
  const hideBrandWord = narrowPhone;

  const isActive = (match: (typeof NAV_ITEMS)[number]["match"]) => {
    if (match === "home") return onHome;
    if (match === "calculator") return onCalculator;
    if (match === "calendar") return onCalendar;
    if (match === "schedule") return onSchedule;
    return onBenefits;
  };

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!compact) setDrawerOpen(false);
  }, [compact]);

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
    if (onHome) {
      if (Platform.OS === "web" && typeof document !== "undefined") {
        document.getElementById("studently-campus")?.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }
    if (Platform.OS !== "web" && router.canGoBack()) {
      router.dismissTo("/campus" as never);
      return;
    }
    router.navigate("/campus" as never);
  };

  return (
    <View style={styles.bar} accessibilityRole="header">
      <View
        style={[
          styles.inner,
          compact && styles.innerCompact,
          {
            paddingHorizontal: veryNarrowPhone
              ? 10
              : compact
                ? 14
                : WEB_CONTENT_PAD_X,
          },
        ]}
      >
        <View style={styles.brandGroup}>
          {showBack ? (
            <Pressable
              onPress={() =>
                safeBack((onBenefitDetail ? "/campus/benefits" : "/campus") as never)
              }
              accessibilityRole="button"
              accessibilityLabel={
                onBenefitDetail ? "Back to benefits" : "Back to Campus"
              }
              hitSlop={6}
              style={({ pressed }) => [
                styles.backBtn,
                veryNarrowPhone && styles.backBtnNarrow,
                pressed && styles.menuBtnPressed,
              ]}
            >
              <Ionicons name="chevron-back" size={veryNarrowPhone ? 20 : 22} color={Studently.color.ink} />
            </Pressable>
          ) : null}

          <Pressable
            onPress={goCampusHome}
            accessibilityRole="link"
            accessibilityLabel="Studently Campus home"
            style={[styles.brandHit, narrowPhone && styles.brandHitNarrow]}
          >
            <StudentlyLogo size={designSize(veryNarrowPhone ? 28 : compact ? 32 : 40)} />
            {!hideBrandWord ? (
              <Text style={[styles.brand, compact && styles.brandCompact]}>
                Studently
              </Text>
            ) : null}
            <View
              testID="campus-nav-badge"
              style={[styles.mark, narrowPhone && styles.markNarrow]}
            >
              <Text style={[styles.markText, veryNarrowPhone && styles.markTextNarrow]}>
                Campus
              </Text>
            </View>
          </Pressable>
        </View>

        {compact ? (
          <View
            style={[
              styles.compactActions,
              veryNarrowPhone && styles.compactActionsNarrow,
            ]}
          >
            <ProductSwitchControl
              variant="toHousing"
              label="Housing"
              style={[styles.housingPill, narrowPhone && styles.housingPillNarrow]}
              textStyle={[
                styles.housingPillText,
                veryNarrowPhone && styles.housingPillTextNarrow,
              ]}
            />
            {Platform.OS === "web" ? <WebProfileMenu /> : null}
            <Pressable
              onPress={() => setDrawerOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Open menu"
              accessibilityState={{ expanded: drawerOpen }}
              style={({ pressed }) => [
                styles.menuBtn,
                pressed && styles.menuBtnPressed,
              ]}
            >
              <Ionicons name="menu" size={designSize(24)} color={Studently.color.ink} />
            </Pressable>
          </View>
        ) : (
          <View style={styles.links}>
            {NAV_ITEMS.map((item) => (
              <Pressable
                key={item.href}
                onPress={() => go(item.href)}
                accessibilityRole="link"
                style={styles.navLinkHit}
              >
                <Text
                  style={[
                    styles.navLink,
                    isActive(item.match) && styles.navLinkActive,
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            ))}
            <DesktopScaleToggle />
            <ProductSwitchControl variant="toHousing" />
            <DownloadAppButton />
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
  innerCompact: {
    gap: 8,
    paddingVertical: 10,
  },
  brandGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flexShrink: 1,
    minWidth: 0,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Studently.color.surfaceMuted,
    borderWidth: 1,
    borderColor: Studently.color.border,
    flexShrink: 0,
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null),
  },
  backBtnNarrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  housingPill: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: Studently.radius.pill,
    backgroundColor: Studently.color.surfaceMuted,
    borderWidth: 1,
    borderColor: Studently.color.border,
    minHeight: 38,
    justifyContent: "center",
  },
  housingPillNarrow: {
    paddingHorizontal: 10,
  },
  housingPillText: {
    fontSize: 13,
    textDecorationLine: "none",
    color: Studently.color.ink,
  },
  housingPillTextNarrow: {
    fontSize: 12.5,
  },
  brandHit: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 4,
    paddingRight: 8,
    flexShrink: 1,
    minWidth: 0,
    cursor: "pointer",
  },
  brandHitNarrow: {
    gap: 4,
    paddingRight: 2,
  },
  brand: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 22,
    color: Studently.color.primary,
    letterSpacing: -0.6,
  },
  brandCompact: {
    fontSize: 20,
  },
  mark: {
    marginLeft: 4,
    backgroundColor: Studently.color.primaryMist,
    borderRadius: Studently.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexShrink: 0,
  },
  markNarrow: {
    marginLeft: 0,
    paddingHorizontal: 8,
  },
  markText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 12,
    color: Studently.color.primary,
    letterSpacing: 0.2,
  },
  markTextNarrow: {
    fontSize: 11.5,
  },
  links: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginLeft: "auto",
    flexShrink: 0,
  },
  compactActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginLeft: "auto",
    flexShrink: 0,
  },
  compactActionsNarrow: {
    gap: 6,
  },
  menuBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Studently.color.surfaceMuted,
    borderWidth: 1,
    borderColor: Studently.color.border,
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null),
  },
  menuBtnPressed: {
    opacity: 0.85,
  },
  navLinkHit: {
    paddingVertical: 8,
    paddingHorizontal: 4,
    minHeight: 44,
    justifyContent: "center",
    cursor: "pointer",
  },
  navLink: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 15,
    color: Studently.color.inkMuted,
  },
  navLinkActive: {
    color: Studently.color.ink,
    fontFamily: Studently.type.bodySemi,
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
