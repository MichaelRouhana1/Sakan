import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { usePathname, useRouter } from "expo-router";
import { StudentlyAuthModal } from "@/components/auth/StudentlyAuthModal";
import { DownloadAppButton } from "@/components/web/DownloadAppButton";
import { Studently } from "@/constants/theme";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { useNetwork } from "@/features/network/NetworkProvider";

type Props = {
  /** User initial for letter avatar; omit for generic person icon */
  initial?: string;
  avatarBackgroundColor?: string;
};

export function WebProfileMenu({
  initial,
  avatarBackgroundColor = "#F1F5F9",
}: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const router = useRouter();
  const pathname = usePathname();
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const { isSignedIn, hasClerkSession, user, logout } = useAuthSession();
  const { isOffline } = useNetwork();
  const [menuOpen, setMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const anchorRef = useRef<View>(null);
  const [anchor, setAnchor] = useState<{ top: number; right: number } | null>(
    null,
  );

  const displayName = user
    ? [user.firstName, user.lastName].filter(Boolean).join(" ") ||
      user.email ||
      "Account"
    : "Account";

  const avatarInitial =
    initial ??
    (user?.firstName?.charAt(0)?.toUpperCase() ||
      user?.email?.charAt(0)?.toUpperCase() ||
      "S");

  const handleProfileTriggerClick = () => {
    setMenuOpen((prev) => {
      const next = !prev;
      if (next && Platform.OS === "web") {
        const node = anchorRef.current as unknown as HTMLElement | null;
        const rect = node?.getBoundingClientRect();
        if (rect) {
          setAnchor({
            top: rect.bottom + 8,
            right: Math.max(8, window.innerWidth - rect.right),
          });
        }
      }
      return next;
    });
  };

  useEffect(() => {
    if (!menuOpen || Platform.OS !== "web") return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setMenuOpen(false);
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [menuOpen]);

  const handleLogoutClick = async () => {
    setMenuOpen(false);
    await logout();
  };

  const requireAuthOr = (action: () => void) => {
    setMenuOpen(false);
    if (isSignedIn) {
      action();
    } else {
      setAuthModalOpen(true);
    }
  };

  return (
    <>
      <View ref={anchorRef} style={styles.wrap}>
        <Pressable
          onPress={handleProfileTriggerClick}
          style={({ pressed }) => [
            initial ? styles.avatarLetter : styles.avatarIcon,
            initial ? { backgroundColor: avatarBackgroundColor } : null,
            pressed && styles.pressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel="User profile menu"
        >
          {initial ? (
            <Text style={styles.avatarLetterText}>{avatarInitial}</Text>
          ) : (
            <Ionicons name="person-outline" size={designSize(18)} color={Studently.color.ink} />
          )}
        </Pressable>

        {menuOpen ? (
          <ProfileMenuLayer
            anchor={anchor}
            onClose={() => setMenuOpen(false)}
          >
              {!isSignedIn ? (
                <Pressable
                  style={({ pressed }) => [
                    styles.banner,
                    pressed && styles.pressed,
                  ]}
                  onPress={() => {
                    setMenuOpen(false);
                    setAuthModalOpen(true);
                  }}
                >
                  <Text style={styles.bannerText}>Login or sign up</Text>
                </Pressable>
              ) : (
                <View style={styles.banner}>
                  <Text style={styles.bannerText} numberOfLines={1}>
                    {displayName}
                  </Text>
                </View>
              )}

              <Pressable
                style={({ pressed }) => [
                  styles.menuItem,
                  pressed && styles.menuItemHover,
                ]}
                onPress={() =>
                  requireAuthOr(() => {
                    if (normalizedPath !== "/profile") router.push("/profile");
                  })
                }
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
                onPress={() =>
                  requireAuthOr(() => {
                    if (normalizedPath !== "/saved") router.push("/saved");
                  })
                }
              >
                <Ionicons
                  name="heart-outline"
                  size={designSize(20)}
                  color="#334155"
                  style={styles.menuIcon}
                />
                <Text style={styles.menuText}>Shortlist</Text>
              </Pressable>

              {Platform.OS === "web" ? (
                <Pressable
                  style={({ pressed }) => [
                    styles.menuItem,
                    pressed && styles.menuItemHover,
                  ]}
                  accessibilityRole="button"
                  onPress={() => {
                    setMenuOpen(false);
                    setDownloadOpen(true);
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
                      isOffline && styles.menuItemDisabled,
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
                        <Text style={styles.menuOfflineHint}>Connect to log out</Text>
                      ) : null}
                    </View>
                  </Pressable>
                </>
              ) : null}
          </ProfileMenuLayer>
        ) : null}
      </View>

      <StudentlyAuthModal
        visible={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={() => setAuthModalOpen(false)}
      />
      {Platform.OS === "web" ? (
        <DownloadAppButton modalOnly open={downloadOpen} onOpenChange={setDownloadOpen} />
      ) : null}
    </>
  );
}

function ProfileMenuLayer({
  anchor,
  onClose,
  children,
}: {
  anchor: { top: number; right: number } | null;
  onClose: () => void;
  children: ReactNode;
}) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const menu = (
    <>
      <Pressable
        accessibilityLabel="Close menu"
        style={styles.backdrop}
        onPress={onClose}
      />
      <View
        style={[
          styles.dropdown,
          anchor ? styles.dropdownFixed : null,
          anchor ? { top: anchor.top, right: anchor.right } : null,
        ]}
      >
        {children}
      </View>
    </>
  );

  if (Platform.OS === "web" && typeof document !== "undefined" && anchor) {
    return createPortal(menu, document.body);
  }
  return menu;
}

const baseStyles = StyleSheet.create({
  wrap: {
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  avatarIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
  },
  avatarLetter: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
  },
  avatarLetterText: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 16,
    color: Studently.color.ink,
  },
  pressed: {
    opacity: 0.85,
  },
  backdrop: {
    position: "fixed" as unknown as "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: "100vw" as unknown as number,
    height: "100vh" as unknown as number,
    zIndex: 99,
  },
  dropdown: {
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
  dropdownFixed: {
    position: "fixed" as unknown as "absolute",
  },
  banner: {
    backgroundColor: "#F1F5F9",
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 6,
  },
  bannerText: {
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
    cursor: "pointer",
  },
  menuItemHover: {
    backgroundColor: "#F8FAFC",
  },
  menuItemDisabled: {
    opacity: 0.48,
    cursor: "not-allowed" as unknown as "pointer",
  },
  menuOfflineHint: {
    fontFamily: Studently.type.body,
    fontSize: 11,
    color: Studently.color.inkMuted,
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
