import { Ionicons } from "@expo/vector-icons";
import { AnalyticsPreference } from "@/components/profile/AnalyticsPreference";
import { DesktopScaleToggle } from "@/components/ui/DesktopScaleToggle";
import { DesktopDesignProvider } from "@/components/ui/DesktopDesign";
import { track } from "@/features/analytics/analytics";
import { Image } from "expo-image";
import { useUser } from "@clerk/expo";
import { router } from "expo-router";
import { useEffect, useLayoutEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { DeviceHistoryMobileSection } from "@/components/profile/DeviceHistoryMobileSection";
import { ProfileDeviceHistory } from "@/components/web/ProfileDeviceHistory";
import { ProfileIdentityPanel } from "@/components/web/ProfileIdentityPanel";
import { ProfileModePill, type ProfileMode } from "@/components/profile/ProfileModePill";
import { InstitutionCampusPicker } from "@/components/auth/InstitutionCampusPicker";
import { StudentlyAuthModal } from "@/components/auth/StudentlyAuthModal";
import { LText } from "@/components/lister/Typography";
import { ConnectionErrorState } from "@/components/network/ConnectionErrorState";
import { ProfileSkeleton } from "@/components/network/SkeletonPulse";
import { InstitutionLogo } from "@/components/universities/InstitutionLogo";
import { CAMPUS_MOBILE_DEFAULT_HREF } from "@/constants/mobileNavConfig";
import { Studently } from "@/constants/theme";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { useNetwork } from "@/features/network/NetworkProvider";
import { useConnectionLoadState } from "@/features/network/useConnectionLoadState";
import { useSavedListings } from "@/features/saved/useSavedListings";
import { api } from "@/lib/api";
import { classifyRequestError } from "@/lib/networkError";
import { formatFreshUsd } from "@/lib/format";
import { listingCardTitle } from "@/lib/listingCardMeta";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { useDesktopDesign, useLayoutWidth } from "@/components/ui/DesktopDesign";
import { desktopCssLengths } from "@/constants/desktopDesign";
import { PROFILE_CSS } from "@/styles/profileCssText";
import type { Listing } from "@/types/listing";
import type { User } from "@/types/user";

type PressState = { pressed: boolean; hovered?: boolean };

const web = Platform.OS === "web";
const SUPPORT_EMAIL = "hello@studently.app";

function displayNameOf(
  user: User | null,
  clerk?: { firstName?: string | null; lastName?: string | null } | null,
): string {
  const first = clerk?.firstName?.trim() || user?.firstName;
  const last = clerk?.lastName?.trim() || user?.lastName;
  if (first || last) return [first, last].filter(Boolean).join(" ");
  if (!user) return "Guest";
  return user.email || "Signed in";
}

function initialsOf(
  user: User | null,
  clerk?: { firstName?: string | null; lastName?: string | null } | null,
): string {
  const first = (clerk?.firstName?.trim() || user?.firstName?.trim() || "").charAt(0);
  const last = (clerk?.lastName?.trim() || user?.lastName?.trim() || "").charAt(0);
  if (first && last) return `${first}${last}`.toUpperCase();
  if (first) return first.toUpperCase();
  return (user?.email?.trim().charAt(0) || "S").toUpperCase();
}

function firstNameOf(
  user: User | null,
  clerk?: { firstName?: string | null } | null,
): string {
  return clerk?.firstName?.trim() || user?.firstName?.trim() || displayNameOf(user, clerk);
}

function memberSince(iso?: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-GB", { month: "short", year: "numeric" });
}

function coverOf(listing: Listing): string | null {
  return resolveMediaUrl(listing.coverUrl ?? listing.photos[0]?.url ?? null);
}

const profileCss = desktopCssLengths(PROFILE_CSS);

export function ProfileWeb({ mode = "renter" }: { mode?: ProfileMode }) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const {
    isSignedIn,
    hasClerkSession,
    isLoading: authLoading,
    user,
    userError,
    userFetchStatus,
    logout,
    refreshUser,
    syncWithBackend,
  } = useAuthSession();
  const { user: clerkUser } = useUser();
  const saved = useSavedListings();
  const profileConnection = useConnectionLoadState({
    enabled: hasClerkSession,
    isLoading: authLoading || (hasClerkSession && !user && userFetchStatus !== "idle"),
    isError: Boolean(userError) && !user,
    error: userError,
    fetchStatus: userFetchStatus,
    hasData: Boolean(user),
    onRetry: () => syncWithBackend().catch(() => null),
  });
  const width = useLayoutWidth();
  const compact = width < 640;
  const mobile = width < 768;
  const stacked = width < 900;

  const { isOnline, isOffline, reportOfflineFailure } = useNetwork();
  const [authOpen, setAuthOpen] = useState(false);
  const [campusOpen, setCampusOpen] = useState(false);
  const [campusSaving, setCampusSaving] = useState(false);
  const [campusError, setCampusError] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (typeof document === "undefined") return;
    const id = "studently-profile-css";
    let style = document.getElementById(id) as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement("style");
      style.id = id;
      document.head.appendChild(style);
    }
    if (style.textContent !== profileCss) {
      style.textContent = profileCss;
    }
  }, []);

  useEffect(() => {
    if (isSignedIn) void refreshUser().catch(() => {});
  }, [isSignedIn, refreshUser]);

  const requireAuth = (action: () => void) => {
    if (isSignedIn) action();
    else setAuthOpen(true);
  };

  const listings = saved.data ?? [];
  const mosaic = listings.slice(0, 3);
  const campus = user?.campus ?? null;
  const since = memberSince(user?.createdAt);
  const hello = firstNameOf(user, clerkUser);
  const initials = initialsOf(user, clerkUser);
  const ledeEmail =
    clerkUser?.primaryEmailAddress?.emailAddress || user?.email;

  if (profileConnection.phase === "skeleton" || (authLoading && !user && !hasClerkSession)) {
    return (
      <View nativeID="studently-profile" style={[styles.page, mobile && styles.pageMobile]}>
        <ProfileSkeleton />
      </View>
    );
  }

  if (
    profileConnection.phase === "offline_error" ||
    profileConnection.phase === "server_error" ||
    profileConnection.phase === "client_error"
  ) {
    return (
      <View nativeID="studently-profile" style={[styles.page, mobile && styles.pageMobile]}>
        <ConnectionErrorState
          variant={
            profileConnection.phase === "offline_error"
              ? "offline"
              : "server_error"
          }
          onAction={() => void profileConnection.handleRetry()}
        />
      </View>
    );
  }

  return (
    <View nativeID="studently-profile" style={[styles.page, mobile && styles.pageMobile]}>
      <View style={styles.hero}>
        <View style={styles.kickerRow}>
          <View style={styles.kicker}>
            <LText style={styles.kickerText}>Account</LText>
          </View>
          {isSignedIn && since ? (
            <LText variant="caption" tone="muted">
              Member since {since}
            </LText>
          ) : null}
        </View>

        <View style={styles.identityRow}>
          <View style={styles.monogram}>
              <LText style={styles.monogramText}>{initials}</LText>
          </View>
          <View style={styles.heroText}>
            <LText
              accessibilityRole="header"
              variant="display"
              style={[styles.title, compact && styles.titleCompact]}
            >
              {isSignedIn ? hello : "Browse as yourself"}
            </LText>
            <LText
              variant="body"
              tone="muted"
              style={[styles.lede, compact && styles.ledeCompact]}
            >
              {isSignedIn
                ? [ledeEmail, campus?.displayName]
                    .filter(Boolean)
                    .join("  ·  ") || "Studently member"
                : "Pin a campus, keep a shortlist, and pick up where you left off on any device."}
            </LText>
          </View>
        </View>

        {!isSignedIn ? (
          <Pressable
            onPress={() => setAuthOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Sign in"
            style={({ pressed, hovered }: PressState) => [
              styles.cta,
              styles.motion,
              (hovered || pressed) && styles.ctaHover,
            ]}
          >
            <LText style={styles.ctaText}>Sign in</LText>
            <Ionicons name="arrow-forward" size={designSize(16)} color={Studently.color.ink} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.boardWrap}>
        <View style={styles.rule} />
        <View
          style={[
            styles.board,
            stacked ? styles.boardStacked : styles.boardSplit,
          ]}
        >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            campus ? `Campus, ${campus.displayName}` : "Choose your campus"
          }
          onPress={() => requireAuth(() => setCampusOpen(true))}
          style={({ pressed, hovered }: PressState) => [
            styles.pane,
            stacked && styles.paneRuleBottom,
            (hovered || pressed) && styles.paneHover,
          ]}
        >
          <View style={styles.campusTop}>
            {campus ? (
              <InstitutionLogo
                shortName={
                  campus.institutionShortName ||
                  campus.institutionName ||
                  campus.name
                }
                slug={campus.institutionSlug}
                logoUrl={campus.logoUrl}
                size={designSize(48)}
              />
            ) : (
              <Ionicons
                name="school-outline"
                size={designSize(22)}
                color={Studently.color.primary}
              />
            )}
            <View style={styles.campusCopy}>
              <LText variant="label" tone="muted">
                My campus
              </LText>
              <LText variant="subtitle" style={styles.campusName}>
                {campus?.displayName ?? "Not set yet"}
              </LText>
              <LText variant="caption" tone="muted" style={styles.campusHint}>
                {campus
                  ? "Listings, benefits, and walk times follow this campus."
                  : "Choose where you study so rooms and campus tools match you."}
              </LText>
            </View>
          </View>
          <View style={styles.campusActions}>
            <View style={styles.inlineLink}>
              <LText style={styles.inlineLinkText}>
                {campus ? "Change campus" : "Choose campus"}
              </LText>
              <Ionicons
                name="arrow-forward"
                size={designSize(14)}
                color={Studently.color.primary}
              />
            </View>
            {campus ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Open campus"
                onPress={(e) => {
                  e.stopPropagation();
                  router.push((mobile ? CAMPUS_MOBILE_DEFAULT_HREF : "/campus") as never);
                }}
                style={styles.inlineLink}
              >
                <LText style={styles.inlineGhostText}>Campus tools</LText>
              </Pressable>
            ) : null}
          </View>
        </Pressable>

        {!stacked ? <View style={styles.vRule} /> : null}

        <Pressable
          nativeID="studently-profile-shortlist"
          accessibilityRole="link"
          accessibilityLabel="Shortlist and saved listings"
          onPress={() => {
            if (!isSignedIn) {
              setAuthOpen(true);
              return;
            }
            router.push(
              (listings.length > 0 ? "/saved" : "/search") as never,
            );
          }}
          style={({ pressed, hovered }: PressState) => [
            styles.pane,
            (hovered || pressed) && styles.paneHover,
          ]}
        >
          <View style={styles.tileHead}>
            <View>
              <LText variant="label" tone="muted">
                Shortlist
              </LText>
              <LText variant="subtitle" style={styles.tileTitle}>
                {isSignedIn
                  ? listings.length === 0
                    ? "Nothing saved yet"
                    : `${listings.length} place${listings.length === 1 ? "" : "s"} saved`
                  : "Rooms you’re comparing"}
              </LText>
            </View>
            <View style={styles.inlineLink}>
              <LText style={styles.inlineLinkText}>
                {listings.length > 0 ? "Open shortlist" : "Browse rooms"}
              </LText>
              <Ionicons
                name="arrow-forward"
                size={designSize(14)}
                color={Studently.color.primary}
              />
            </View>
          </View>

          {mosaic.length > 0 ? (
            <View nativeID="studently-profile-mosaic" style={styles.mosaicRow}>
              {mosaic.map((listing, i) => {
                const uri = coverOf(listing);
                return (
                  <Pressable
                    key={listing.id}
                    accessibilityRole="link"
                    accessibilityLabel={listingCardTitle(listing)}
                    onPress={(e) => {
                      e.stopPropagation();
                      router.push(`/listing/${listing.id}` as never);
                    }}
                    style={[styles.shot, i === 0 && styles.shotFirst]}
                  >
                    {uri ? (
                      <Image
                        source={{ uri }}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                        transition={200}
                      />
                    ) : (
                      <View style={styles.shotFallback}>
                        <Ionicons
                          name="image-outline"
                          size={designSize(18)}
                          color={Studently.color.inkFaint}
                        />
                      </View>
                    )}
                    <View style={styles.shotCaption}>
                      <LText numberOfLines={1} style={styles.shotCaptionText}>
                        {formatFreshUsd(listing.monthlyRentUsd)}
                      </LText>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <LText variant="caption" tone="muted" style={styles.emptyHint}>
              Heart a listing while browsing — it lands here so you can compare
              rooms side by side.
            </LText>
          )}
        </Pressable>
        </View>
      </View>

      {isSignedIn ? <ProfileIdentityPanel stacked={stacked} /> : null}

      {isSignedIn ? (
        mobile ? (
          <DeviceHistoryMobileSection enabled variant="inline" />
        ) : (
          <ProfileDeviceHistory stacked={stacked} />
        )
      ) : null}

      <View style={styles.trioWrap}>
        <View style={styles.rule} />
        <View style={[styles.trio, stacked ? styles.trioStacked : styles.trioSplit]}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Help and support"
          onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => {})}
          style={({ pressed, hovered }: PressState) => [
            styles.col,
            stacked && styles.colCompact,
            stacked && styles.colRuleBottom,
            (hovered || pressed) && styles.colHover,
          ]}
        >
          <Ionicons
            name="help-circle-outline"
            size={designSize(22)}
            color={Studently.color.primary}
          />
          <LText variant="subtitle" style={styles.colTitle}>
            Help & support
          </LText>
          <LText variant="caption" tone="muted" style={styles.colBody}>
            Write {SUPPORT_EMAIL}. We read every note — listings, campus,
            account.
          </LText>
        </Pressable>

        {!stacked ? <View style={styles.vRule} /> : null}

        <View style={[styles.colStatic, stacked && styles.colCompact, stacked && styles.colRuleBottom]}>
          <Ionicons
            name="shield-checkmark-outline"
            size={designSize(22)}
            color={Studently.color.primary}
          />
          <LText variant="subtitle" style={styles.colTitle}>
            {mobile ? "Privacy & data" : "Privacy"}
          </LText>
          {mobile ? <DesktopDesignProvider enabled><DesktopScaleToggle showOnMobile /></DesktopDesignProvider> : <DesktopScaleToggle />}
          <LText variant="caption" tone="muted" style={styles.colBody}>
            Classifieds only — no booking fees, no card on file, no landlord
            middleman.
          </LText>
          <AnalyticsPreference />
        </View>

        {!stacked ? <View style={styles.vRule} /> : null}

        <View style={[styles.colStatic, stacked && styles.colCompact]}>
          <Ionicons
            name="map-outline"
            size={designSize(22)}
            color={Studently.color.primary}
          />
          <LText variant="subtitle" style={styles.colTitle}>
            Data & licenses
          </LText>
          <LText variant="caption" tone="muted" style={styles.colBody}>
            Lebanon localities from{" "}
            <LText
              variant="caption"
              style={{ color: Studently.color.primary, textDecorationLine: "underline" }}
              onPress={() => void Linking.openURL("https://data.humdata.org/dataset/cod-ab-lbn").catch(() => {})}
            >
              UN OCHA / HDX COD-AB
            </LText>{" "}
            and alternate names from{" "}
            <LText
              variant="caption"
              style={{ color: Studently.color.primary, textDecorationLine: "underline" }}
              onPress={() => void Linking.openURL("https://www.geonames.org/").catch(() => {})}
            >
              GeoNames
            </LText>
            , licensed under{" "}
            <LText
              variant="caption"
              style={{ color: Studently.color.primary, textDecorationLine: "underline" }}
              onPress={() => void Linking.openURL("https://creativecommons.org/licenses/by/4.0/").catch(() => {})}
            >
              CC BY 4.0
            </LText>
            .
          </LText>
        </View>
        </View>
      </View>

      {isSignedIn || hasClerkSession ? (
        <View style={styles.signOutWrap}>
          <Pressable
            onPress={() => void logout()}
            disabled={isOffline}
            accessibilityRole="button"
            accessibilityLabel={isOffline ? "Log out, unavailable while offline" : "Log out"}
            accessibilityState={{ disabled: isOffline }}
            style={({ pressed, hovered }: PressState) => [
              styles.signOut,
              !isOffline && (hovered || pressed) && styles.signOutHover,
              isOffline && styles.signOutDisabled,
            ]}
          >
            <Ionicons
              name="log-out-outline"
              size={designSize(16)}
              color={Studently.color.danger}
            />
            <LText style={styles.signOutText}>Log out</LText>
          </Pressable>
          {isOffline ? (
            <LText variant="caption" tone="muted" testID="profile-logout-offline-hint">
              Connect to log out
            </LText>
          ) : null}
        </View>
      ) : null}

      <StudentlyAuthModal
        trigger="profile"
        visible={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={() => setAuthOpen(false)}
      />

      <Modal
        visible={campusOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!campusSaving) setCampusOpen(false);
        }}
      >
        <View style={styles.dialogRoot}>
          <Pressable
            style={styles.dialogBackdrop}
            onPress={() => {
              if (!campusSaving) setCampusOpen(false);
            }}
            accessibilityLabel="Close campus picker"
          />
          <View nativeID="studently-profile-dialog" style={styles.dialog}>
            <View style={styles.dialogHead}>
              <LText variant="subtitle">Your campus</LText>
              <Pressable
                onPress={() => {
                  if (!campusSaving) setCampusOpen(false);
                }}
                disabled={campusSaving}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={styles.dialogClose}
              >
                <Ionicons name="close" size={designSize(20)} color={Studently.color.ink} />
              </Pressable>
            </View>
            <ScrollView
              contentContainerStyle={styles.dialogBody}
              showsVerticalScrollIndicator={false}
            >
              {campusError ? (
                <View style={styles.campusErrorBanner} accessibilityRole="alert">
                  <Ionicons
                    name="alert-circle-outline"
                    size={designSize(16)}
                    color={Studently.color.danger}
                  />
                  <LText variant="caption" tone="danger" style={styles.campusErrorText}>
                    {campusError}
                  </LText>
                </View>
              ) : null}
              {campusOpen ? (
                <InstitutionCampusPicker
                  selectedCampusId={user?.campusId ?? null}
                  onSelectCampus={async (campusRow) => {
                    if (isOffline) {
                      setCampusError("You’re offline. Connect to change your campus.");
                      reportOfflineFailure({ force: true });
                      return;
                    }
                    setCampusError(null);
                    setCampusSaving(true);
                    try {
                      await api.patch<{ data: User }>("/api/users/me/campus", {
                        campusId: campusRow.id,
                      });
                      track("campus_set", { campus_id: campusRow.id, institution_slug: campusRow.institutionSlug ?? null, source: "profile_settings", is_change: Boolean(user?.campusId && user.campusId !== campusRow.id) });
                      await refreshUser();
                      setCampusOpen(false);
                    } catch (err) {
                      if (classifyRequestError(err, isOnline) === "offline") {
                        setCampusError("You’re offline. Connect to change your campus.");
                        reportOfflineFailure({ force: true });
                      } else {
                        setCampusError("Couldn’t update your campus. Please try again.");
                      }
                    } finally {
                      setCampusSaving(false);
                    }
                  }}
                />
              ) : null}
            </ScrollView>
            {campusSaving ? (
              <View style={styles.dialogBusy}>
                <ActivityIndicator color={Studently.color.primary} />
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
      {stacked ? (
        <ProfileModePill
          mode={mode}
          onRequireAuth={() => setAuthOpen(true)}
          webFixed
        />
      ) : null}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  page: {
    width: "100%",
    maxWidth: 1120,
    alignSelf: "center",
    gap: 32,
    paddingTop: 8,
    paddingBottom: 8,
  },
  pageMobile: {
    paddingBottom: 96,
  },
  center: {
    paddingVertical: 80,
    alignItems: "center",
  },
  hero: {
    gap: 18,
  },
  kickerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  kicker: {
    alignSelf: "flex-start",
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: Studently.color.primary,
  },
  kickerText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.2,
    color: "#FFFFFF",
  },
  identityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
    flexWrap: "wrap",
  },
  monogram: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Studently.color.primaryDeep,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  monogramText: {
    fontFamily: Studently.type.display,
    fontSize: 22,
    lineHeight: 26,
    color: "#FFFFFF",
    letterSpacing: 0.4,
  },
  heroText: {
    flex: 1,
    minWidth: 0,
    gap: 8,
  },
  title: {
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -1.1,
    color: Studently.color.primaryDeep,
  },
  titleCompact: {
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.6,
  },
  lede: {
    fontSize: 16,
    lineHeight: 24,
    maxWidth: 560,
  },
  ledeCompact: {
    fontSize: 15,
    lineHeight: 22,
  },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: Studently.color.ink,
    cursor: "pointer",
  },
  ctaHover: {
    borderColor: Studently.color.primary,
    backgroundColor: Studently.color.primaryMist,
  },
  ctaText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    lineHeight: 18,
    color: Studently.color.ink,
  },
  motion: web
    ? ({
        transitionProperty: "background-color, border-color",
        transitionDuration: "160ms",
        transitionTimingFunction: "ease",
      } as object)
    : {},
  rule: {
    width: "100%",
    height: 1,
    backgroundColor: Studently.color.border,
  },
  boardWrap: {
    width: "100%",
  },
  board: {
    width: "100%",
  },
  boardSplit: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  boardStacked: {
    flexDirection: "column",
  },
  pane: {
    flex: 1,
    minWidth: 0,
    gap: 16,
    paddingVertical: 24,
    paddingHorizontal: 28,
    cursor: "pointer",
    justifyContent: "space-between",
  },
  paneRuleBottom: {
    borderBottomWidth: 1,
    borderBottomColor: Studently.color.border,
  },
  vRule: {
    width: 1,
    alignSelf: "stretch",
    backgroundColor: Studently.color.border,
    marginVertical: 24,
  },
  paneHover: {
    backgroundColor: "rgba(47, 111, 237, 0.04)",
  },
  campusTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
  },
  campusCopy: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  campusName: {
    fontSize: 18,
    lineHeight: 24,
    color: Studently.color.primaryDeep,
  },
  campusHint: {
    lineHeight: 20,
  },
  campusActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 16,
  },
  tileHead: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  tileTitle: {
    marginTop: 4,
    color: Studently.color.primaryDeep,
  },
  inlineLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    cursor: "pointer",
  },
  inlineLinkText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13,
    lineHeight: 18,
    color: Studently.color.primary,
  },
  inlineGhostText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13,
    lineHeight: 18,
    color: Studently.color.ink,
  },
  mosaicRow: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    height: 128,
  },
  shot: {
    width: 152,
    height: 112,
    marginLeft: -36,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: Studently.color.primaryMist,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    cursor: "pointer",
  },
  shotFirst: {
    marginLeft: 0,
  },
  shotFallback: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Studently.color.primaryMist,
  },
  shotCaption: {
    position: "absolute",
    left: 8,
    bottom: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: "rgba(18, 24, 38, 0.78)",
  },
  shotCaptionText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 11,
    color: "#FFFFFF",
  },
  emptyHint: {
    lineHeight: 21,
    maxWidth: 420,
  },
  trioWrap: {
    width: "100%",
  },
  trio: {
    width: "100%",
  },
  trioSplit: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  trioStacked: {
    flexDirection: "column",
  },
  col: {
    flex: 1,
    minWidth: 0,
    gap: 12,
    paddingVertical: 24,
    paddingHorizontal: 28,
    cursor: "pointer",
  },
  colStatic: {
    flex: 1,
    minWidth: 0,
    gap: 12,
    paddingVertical: 24,
    paddingHorizontal: 28,
  },
  colRuleBottom: {
    borderBottomWidth: 1,
    borderBottomColor: Studently.color.border,
  },
  colCompact: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: "auto",
    paddingHorizontal: 16,
  },
  colHover: {
    backgroundColor: "rgba(47, 111, 237, 0.04)",
  },
  colTitle: {
    fontSize: 17,
    lineHeight: 24,
    marginTop: 2,
  },
  colBody: {
    fontSize: 14,
    lineHeight: 22,
    maxWidth: 280,
  },
  signOutWrap: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  signOut: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 4,
    cursor: "pointer",
  },
  signOutHover: {
    opacity: 0.72,
  },
  signOutDisabled: {
    opacity: 0.45,
    cursor: "not-allowed" as unknown as "pointer",
  },
  signOutText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: Studently.color.danger,
  },
  campusErrorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Studently.color.dangerSoft,
    marginBottom: 12,
  },
  campusErrorText: {
    flex: 1,
  },
  dialogRoot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  dialogBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: Studently.color.overlay,
  },
  dialog: {
    width: "100%",
    maxWidth: 480,
    maxHeight: 640,
    backgroundColor: Studently.color.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Studently.color.border,
    overflow: "hidden",
    zIndex: 2,
  },
  dialogHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: Studently.color.border,
  },
  dialogClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
  },
  dialogBody: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 28,
  },
  dialogBusy: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(255,255,255,0.6)",
    alignItems: "center",
    justifyContent: "center",
  },
});
