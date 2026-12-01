import { Ionicons } from "@expo/vector-icons";
import { usePathname, useRouter } from "expo-router";
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { DesktopScaleToggle } from "@/components/ui/DesktopScaleToggle";
import { useDesktopDesign, useLayoutWidth } from "@/components/ui/DesktopDesign";
import { StudentlyLogo } from "@/components/common/StudentlyLogo";
import { WebProfileMenu } from "@/components/web/WebProfileMenu";
import { HOST_CREDITS_PATH, HOST_LISTINGS_PATH } from "@/constants/hostRoutes";
import { Studently } from "@/constants/theme";
import { WEB_CONTENT_PAD_X, WEB_NAV_HEIGHT } from "@/constants/webLayout";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { useCredits } from "@/features/credits/useCredits";

type Props = {
  showMenuButton?: boolean;
  menuOpen?: boolean;
  onMenuPress?: () => void;
};

export function HostTopNav({
  showMenuButton = false,
  menuOpen = false,
  onMenuPress,
}: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const router = useRouter();
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const layoutWidth = useLayoutWidth();
  const { user, isSignedIn } = useAuthSession();
  const credits = useCredits(isSignedIn);

  const initial =
    user?.firstName?.charAt(0)?.toUpperCase() ||
    user?.email?.charAt(0)?.toUpperCase() ||
    "S";

  const postCredits = credits.data?.postCredits ?? user?.postCredits ?? 0;
  const boostCredits = credits.data?.boostCredits ?? user?.boostCredits ?? 0;
  const creditsLabel =
    boostCredits > 0
      ? `${postCredits} credit${postCredits === 1 ? "" : "s"} · ${boostCredits} boost`
      : `${postCredits} credit${postCredits === 1 ? "" : "s"}`;

  function openTopUp() {
    if (pathname.replace(/\/+$/, "") === HOST_CREDITS_PATH) return;
    router.push(HOST_CREDITS_PATH as never);
  }

  function goHostHome() {
    if (pathname.replace(/\/+$/, "") === HOST_LISTINGS_PATH) return;
    router.push(HOST_LISTINGS_PATH as never);
  }

  return (
    <View style={styles.bar} accessibilityRole="header">
      <View
        style={[styles.inner, showMenuButton && styles.innerCompact]}
      >
        <View style={styles.left}>
          {showMenuButton ? (
            <Pressable
              onPress={onMenuPress}
              accessibilityRole="button"
              accessibilityLabel="Open host menu"
              accessibilityState={{ expanded: menuOpen }}
              style={({ pressed }) => [
                styles.menuBtn,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="menu" size={designSize(22)} color={Studently.color.ink} />
            </Pressable>
          ) : null}

          <Pressable
            onPress={goHostHome}
            accessibilityRole="link"
            accessibilityLabel="Studently Host home"
            style={styles.brandHit}
          >
            <StudentlyLogo size={designSize(showMenuButton ? 36 : 40)} />
            {!(showMenuButton && layoutWidth < 420) ? <Text style={[styles.brand, showMenuButton && styles.brandCompact]}>
              Studently
            </Text> : null}
          </Pressable>
        </View>

        <View style={styles.right}>
          <DesktopScaleToggle />
          {showMenuButton ? null : (
            <Pressable
              onPress={() => router.replace("/(renter)" as never)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.switchLink, pressed && styles.pressed]}
            >
              <Text style={styles.switchLinkText}>Switch to renting</Text>
            </Pressable>
          )}

          {isSignedIn ? (
            <View style={styles.credits}>
              <Pressable
                onPress={openTopUp}
                accessibilityRole="button"
                accessibilityLabel={`${creditsLabel}. Open top up`}
                style={({ pressed }) => [
                  styles.creditsHit,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.creditsText}>{creditsLabel}</Text>
              </Pressable>
              <Pressable
                onPress={openTopUp}
                accessibilityRole="button"
                accessibilityLabel="Top up credits"
                style={({ pressed }) => [
                  styles.creditsPlus,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="add" size={designSize(18)} color={Studently.color.ink} />
              </Pressable>
            </View>
          ) : null}

          <WebProfileMenu initial={initial} avatarBackgroundColor="#FCE7F3" />
        </View>
      </View>
    </View>
  );
}

const webCursor = Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null;

const baseStyles = StyleSheet.create({
  bar: {
    position: "sticky" as unknown as "relative",
    top: 0,
    left: 0,
    right: 0,
    width: "100%",
    height: WEB_NAV_HEIGHT,
    minHeight: WEB_NAV_HEIGHT,
    zIndex: 50,
    flexShrink: 0,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    boxSizing: "border-box",
  },
  inner: {
    width: "100%",
    minHeight: WEB_NAV_HEIGHT,
    paddingLeft: 16,
    paddingRight: WEB_CONTENT_PAD_X,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    boxSizing: "border-box",
  },
  innerCompact: {
    paddingHorizontal: 20,
    gap: 12,
  },
  left: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1,
    minWidth: 0,
  },
  menuBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Studently.color.surfaceMuted,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    ...webCursor,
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
  brand: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 22,
    color: Studently.color.primary,
    letterSpacing: -0.6,
  },
  brandCompact: {
    fontSize: 20,
  },
  right: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    flexShrink: 0,
  },
  switchLink: {
    paddingVertical: 8,
    paddingHorizontal: 4,
    cursor: "pointer",
  },
  switchLinkText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    color: Studently.color.ink,
    textDecorationLine: "underline",
  },
  credits: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  creditsHit: {
    paddingVertical: 8,
    paddingHorizontal: 2,
    cursor: "pointer",
  },
  creditsText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    color: Studently.color.ink,
  },
  creditsPlus: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#DDDDDD",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    cursor: "pointer",
  },
  pressed: {
    opacity: 0.85,
  },
});
