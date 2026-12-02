import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { useRouter } from "expo-router";
import { useMemo, type ComponentType, type ReactNode } from "react";
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { ConnectionErrorState } from "@/components/network/ConnectionErrorState";
import {
  ContentFadeReveal,
  DashboardSkeleton,
} from "@/components/network/SkeletonPulse";
import {
  CollapsingHeaderBar,
  useCollapsingHeader,
} from "@/components/ui/CollapsingHeader";
import { HostAnalyticsListingTable } from "@/components/web/host/analytics/HostAnalyticsListingRow";
import { HostAnalyticsStatCard } from "@/components/web/host/analytics/HostAnalyticsStatCard";
import {
  formatAnalyticsAvgViews,
  formatAnalyticsViews,
  sortHostAnalyticsListings,
} from "@/components/web/host/analytics/hostAnalyticsFormat";
import { appleTabScrollInset } from "@/components/ui/Glass";
import { WEB_CONTENT_PAD_X } from "@/constants/webLayout";
import {
  hostListingAnalyticsPath,
  posterListingAnalyticsPath,
} from "@/constants/hostRoutes";
import { Studently } from "@/constants/theme";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { openNewCreateListing } from "@/features/auth/useEnsureSession";
import type {
  HostAnalyticsListing,
  HostAnalyticsTotals,
} from "@/features/listings/hostAnalytics";
import { useHostAnalytics } from "@/features/listings/useHostAnalytics";
import { useConnectionLoadState } from "@/features/network/useConnectionLoadState";
import { useServiceStatus } from "@/features/network/ServiceStatusProvider";
import { MaintenanceReadOnlyNotice } from "@/components/network/MaintenanceNotice";
import { useBreakpoint } from "@/lib/breakpoints";

export type HostAnalyticsWebProps = {
  classic: ReactNode;
  unavailable: ReactNode;
  empty: ReactNode;
  listings: HostAnalyticsListing[];
  totals?: HostAnalyticsTotals;
  compact: boolean;
  refreshing: boolean;
};

export const hostAnalyticsViewDefinition =
  "Views count when someone opens the listing. Search appearances aren’t counted yet.";

export function HostAnalyticsPage({
  WebLayout,
}: {
  WebLayout?: ComponentType<HostAnalyticsWebProps>;
} = {}) {
  const { styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const router = useRouter();
  const bp = useBreakpoint();
  const compact = bp === "mobile" || Platform.OS !== "web";
  const mobileHeaderEnabled = Platform.OS !== "web";
  const mobileHeader = useCollapsingHeader({
    defaultThreshold: 44,
    extraTopOffset: 16,
    enabled: mobileHeaderEnabled,
  });
  const { isSignedIn, hasClerkSession, isLoading: authLoading, syncWithBackend } = useAuthSession();
  const { isMaintenance } = useServiceStatus();
  const { data, isLoading, isError, error, fetchStatus, refetch, isFetching } =
    useHostAnalytics(isSignedIn);

  const listings = useMemo(
    () => sortHostAnalyticsListings(data?.listings ?? []),
    [data?.listings],
  );
  const totals = data?.totals;
  const hasData = data != null;
  const connection = useConnectionLoadState({
    enabled: isSignedIn || hasClerkSession,
    isLoading: authLoading || (isSignedIn && isLoading) || (hasClerkSession && !isSignedIn),
    isError,
    error,
    fetchStatus: !isSignedIn && hasClerkSession ? "paused" : fetchStatus,
    hasData,
    onRetry: async () => {
      if (!isSignedIn && hasClerkSession) {
        await syncWithBackend().catch(() => null);
      }
      await refetch();
    },
  });

  function openListing(listing: HostAnalyticsListing) {
    const href =
      Platform.OS === "web"
        ? hostListingAnalyticsPath(listing.id)
        : posterListingAnalyticsPath(listing.id);
    router.push(href as never);
  }

  const refreshing = isFetching && !isLoading;
  const refreshControl = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={() => void refetch()}
      tintColor={Studently.color.primary}
      colors={[Studently.color.primary]}
    />
  );

  const unavailable = connection.phase === "skeleton" ? (
    <DashboardSkeleton statCount={3} rows={4} />
  ) : connection.phase === "offline_error" ||
    connection.phase === "server_error" ||
    connection.phase === "client_error" ? (
    <ConnectionErrorState
      variant={connection.phase === "offline_error" ? "offline" : "server_error"}
      onAction={() => void connection.handleRetry()}
    />
  ) : null;

  const empty = (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>No listings yet</Text>
      <Text style={styles.emptyBody}>
        Start your first listing — it only takes a few minutes.
      </Text>
      <Pressable
        disabled={isMaintenance}
        onPress={() => openNewCreateListing(router)}
        style={[styles.retryBtn, isMaintenance && { opacity: 0.5 }]}
        accessibilityRole="button"
        accessibilityLabel={
          isMaintenance ? "Posting is paused during maintenance" : "Create a listing"
        }
        accessibilityState={{ disabled: isMaintenance }}
      >
        <Text style={styles.retryText}>Create a listing</Text>
      </Pressable>
      {isMaintenance ? <MaintenanceReadOnlyNotice compact /> : null}
    </View>
  );

  const classic = unavailable ?? (
    <ContentFadeReveal>
      {totals ? (
        <View style={[styles.stats, compact && styles.statsCompact]}>
          <HostAnalyticsStatCard
            label="Total views"
            value={formatAnalyticsViews(totals.totalViews)}
            compact={compact}
            glass
          />
          <HostAnalyticsStatCard
            label="Live listings"
            value={formatAnalyticsViews(totals.liveCount)}
            compact={compact}
            glass
          />
          <HostAnalyticsStatCard
            label="Ending in 7 days"
            value={formatAnalyticsViews(totals.endingIn7Days)}
            tone={totals.endingIn7Days > 0 ? "warning" : "default"}
            compact={compact}
            glass
          />
          {totals.avgViewsPerLive != null ? (
            <HostAnalyticsStatCard
              label="Avg views per live"
              value={formatAnalyticsAvgViews(totals.avgViewsPerLive)}
              compact={compact}
              glass
            />
          ) : null}
        </View>
      ) : null}

      {listings.length === 0 ? empty : (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Your listings</Text>
          <HostAnalyticsListingTable
            listings={listings}
            compact={compact}
            onPressListing={openListing}
          />
        </View>
      )}
    </ContentFadeReveal>
  );

  const pageBody = (
    <View style={[styles.page, compact && styles.pageCompact]}>
      <View style={styles.header}>
        <Animated.Text
          accessibilityRole="header"
          style={[styles.title, mobileHeaderEnabled && mobileHeader.largeTitleStyle]}
          onLayout={mobileHeaderEnabled ? mobileHeader.onLargeTitleLayout : undefined}
        >
          Analytics
        </Animated.Text>
        <Text style={styles.trust}>{hostAnalyticsViewDefinition}</Text>
      </View>

      {classic}

      {refreshing ? <Text style={styles.refreshHint}>Refreshing…</Text> : null}
    </View>
  );

  if (mobileHeaderEnabled) {
    return (
      <View style={styles.nativeStage}>
        <Animated.ScrollView
          onScroll={mobileHeader.onScroll}
          scrollEventThrottle={mobileHeader.scrollEventThrottle}
          contentContainerStyle={[styles.scroll, compact && styles.scrollCompact]}
          refreshControl={refreshControl}
        >
          {pageBody}
        </Animated.ScrollView>
        <CollapsingHeaderBar
          controller={mobileHeader}
          title="Analytics"
          variant="overlay"
          backgroundColor={Studently.color.bg}
          borderColor={Studently.color.border}
          titleColor={Studently.color.ink}
          testID="host-analytics-collapsing-header"
        />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.scroll, compact && styles.scrollCompact]}
      refreshControl={refreshControl}
    >
      {WebLayout ? (
        <WebLayout
          classic={pageBody}
          compact={compact}
          unavailable={unavailable}
          empty={empty}
          listings={listings}
          totals={totals}
          refreshing={refreshing}
        />
      ) : pageBody}
    </ScrollView>
  );
}

const baseStyles = StyleSheet.create({
  nativeStage: {
    flex: 1,
    position: "relative",
  },
  scroll: {
    flexGrow: 1,
    paddingBottom: 64,
  },
  scrollCompact: {
    paddingBottom: appleTabScrollInset + 24,
  },
  page: {
    width: "100%",
    paddingHorizontal: WEB_CONTENT_PAD_X,
    paddingTop: 32,
    ...(Platform.OS === "web" ? { boxSizing: "border-box" as const } : null),
  },
  pageCompact: {
    maxWidth: "100%",
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  header: {
    marginBottom: 24,
    gap: 8,
    maxWidth: 560,
  },
  title: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 24,
    color: Studently.color.ink,
    letterSpacing: -0.4,
  },
  trust: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    lineHeight: 18,
    color: Studently.color.inkMuted,
  },
  stats: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 32,
  },
  statsCompact: {
    gap: 10,
  },
  section: {
    gap: 12,
  },
  sectionTitle: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 18,
    color: Studently.color.ink,
    letterSpacing: -0.3,
  },
  loader: {
    marginTop: 48,
  },
  empty: {
    alignItems: "center",
    paddingVertical: 64,
    gap: 12,
  },
  inlineError: {
    alignItems: "center",
    paddingTop: 20,
    gap: 8,
  },
  emptyTitle: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 22,
    color: Studently.color.ink,
  },
  emptyBody: {
    fontFamily: Studently.type.body,
    fontSize: 15,
    color: Studently.color.inkMuted,
    textAlign: "center",
    maxWidth: 360,
  },
  retryBtn: {
    marginTop: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: Studently.color.primary,
    ...(Platform.OS === "web" ? { cursor: "pointer" as const } : null),
  },
  retryText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    color: "#FFFFFF",
  },
  refreshHint: {
    marginTop: 16,
    textAlign: "center",
    fontFamily: Studently.type.body,
    fontSize: 13,
    color: Studently.color.inkMuted,
  },
});
