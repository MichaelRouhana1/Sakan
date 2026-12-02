import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { PromotionAction } from "./PromotionAction";
import axios from "axios";
import { useRouter } from "expo-router";
import { safeBack } from "@/lib/safeBack";
import type { ComponentType, ReactNode } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ConnectionErrorState } from "@/components/network/ConnectionErrorState";
import { DashboardSkeleton } from "@/components/network/SkeletonPulse";
import {
  AnalyticsCardIconMark,
  HostAnalyticsGlassPane,
  HostAnalyticsStatCard,
} from "@/components/web/host/analytics/HostAnalyticsStatCard";
import { SilenceNextStep } from "@/components/web/host/analytics/SilenceNextStep";
import {
  formatAnalyticsDate,
  formatAnalyticsDaysLeft,
  formatAnalyticsViews,
} from "@/components/web/host/analytics/hostAnalyticsFormat";
import { ListingAvailabilityControl } from "@/components/listings/ListingAvailabilityControl";
import { HostStatusPill } from "@/components/web/host/HostStatusPill";
import {
  hostListingStatus,
  isExpiringSoon,
  isPastExpiry,
  type HostListingStatusTone,
} from "@/components/web/host/hostListingStatus";
import { ListingResultCard } from "@/components/web/ListingResultCard";
import { appleTabScrollInset } from "@/components/ui/Glass";
import {
  HOST_ANALYTICS_PATH,
  POSTER_ANALYTICS_TAB,
  type HostEditSection,
} from "@/constants/hostRoutes";
import { WEB_CONTENT_PAD_X } from "@/constants/webLayout";
import { Studently } from "@/constants/theme";
import { openListingEdit } from "@/features/listings/edit/openListingEdit";
import type { HostAnalyticsListing } from "@/features/listings/hostAnalytics";
import { useListing } from "@/features/listings/useListing";
import { useListingAnalytics } from "@/features/listings/useListingAnalytics";
import { useMyListings } from "@/features/listings/useMyListings";
import { useConnectionLoadState } from "@/features/network/useConnectionLoadState";
import type { Listing } from "@/types/listing";
import { useBreakpoint } from "@/lib/breakpoints";

export type HostListingAnalyticsWebProps = {
  listingId: string;
  listing: HostAnalyticsListing | null;
  cardListing: Listing | null;
  compact: boolean;
  refreshing: boolean;
  unavailable: ReactNode;
  status: { label: string; tone: HostListingStatusTone } | null;
  canViewPublic: boolean;
  onBack: () => void;
  onViewPublic: () => void;
  onEdit: (section?: HostEditSection) => void;
  onPromote: (product?: string) => void;
  onRenew: () => void;
};

type Props = {
  listingId: string;
  WebLayout?: ComponentType<HostListingAnalyticsWebProps>;
};

function errorStatus(error: unknown): number | null {
  if (!axios.isAxiosError(error)) return null;
  return error.response?.status ?? null;
}

function leadTotal(value: number | null | undefined): number {
  if (value == null || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

export function HostListingAnalyticsPage({ listingId, WebLayout }: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const router = useRouter();
  const bp = useBreakpoint();
  const compact = bp === "mobile" || Platform.OS !== "web";
  const { data, isPending, isError, error, refetch, isFetching, fetchStatus } =
    useListingAnalytics(listingId);
  const mine = useMyListings(Boolean(listingId));
  const publicListing = useListing(listingId);
  const statusCode = errorStatus(error);
  const isAuthOrNotFound = statusCode === 404 || statusCode === 403;
  const connection = useConnectionLoadState({
    enabled: Boolean(listingId),
    isLoading: isPending && fetchStatus !== "idle",
    isError: isError && !isAuthOrNotFound,
    error,
    fetchStatus,
    hasData: data != null,
    onRetry: () => Promise.all([refetch(), mine.refetch(), publicListing.refetch()]),
  });
  const cardListing =
    mine.data?.find((row) => row.id === listingId) ??
    publicListing.data ??
    null;
  const cardPending =
    !cardListing && (mine.isLoading || publicListing.isLoading);

  const status = data ? hostListingStatus(data) : null;
  const title = data?.title?.trim() || data?.area || "Listing analytics";
  const isLoading = isPending && fetchStatus !== "idle";
  const daysLeft = data?.daysLeft ?? null;
  const isLive = data?.status === "active";
  const endingSoon = data ? isExpiringSoon(data.expiresAt) : false;
  const showDaysCard = Boolean(isLive && data?.expiresAt);
  const canViewPublic =
    data != null &&
    data.status !== "archived" &&
    data.status !== "removed" &&
    !isPastExpiry(data.expiresAt);

  const analyticsHome =
    Platform.OS === "web" ? HOST_ANALYTICS_PATH : POSTER_ANALYTICS_TAB;

  function goOverview() {
    safeBack(analyticsHome as never);
  }

  function openPublicListing() {
    router.push(`/(renter)/listing/${listingId}` as never);
  }

  function openEdit(section?: HostEditSection) {
    openListingEdit(router, listingId, section ?? null);
  }

  function openPromote(product?: string) {
    if (product) {
      router.push({
        pathname: "/hosting/listing/[id]/promote",
        params: { id: listingId, product },
      } as never);
      return;
    }
    router.push(`/hosting/listing/${listingId}/promote` as never);
  }

  function openRenew() {
    router.push(`/hosting/listing/${listingId}/renew` as never);
  }

  const viewCta =
    canViewPublic ? (
      <Pressable
        onPress={openPublicListing}
        accessibilityRole="link"
        accessibilityLabel="View listing"
        style={({ pressed }) => [
          styles.viewBtn,
          pressed && styles.viewBtnPressed,
        ]}
      >
        <Text style={styles.viewBtnText}>View listing</Text>
      </Pressable>
    ) : null;

  const inlineError = null;

  let unavailable: ReactNode = null;
  if (!listingId) {
    unavailable = (
      <View style={styles.empty} accessibilityRole="alert">
        <Text style={styles.emptyTitle}>Listing not found</Text>
        <Text style={styles.emptyBody}>
          Go back to analytics to see listings you host.
        </Text>
        <Pressable
          onPress={goOverview}
          style={styles.retryBtn}
          accessibilityRole="button"
          accessibilityLabel="Back to analytics"
        >
          <Text style={styles.retryText}>Back to analytics</Text>
        </Pressable>
      </View>
    );
  } else if (connection.phase === "skeleton") {
    unavailable = <DashboardSkeleton statCount={3} rows={3} />;
  } else if (
    connection.phase === "offline_error" ||
    connection.phase === "server_error"
  ) {
    unavailable = (
      <ConnectionErrorState
        variant={
          connection.phase === "offline_error" ? "offline" : "server_error"
        }
        onAction={() => void connection.handleRetry()}
      />
    );
  } else if (!data) {
    const is404 = statusCode === 404;
    const is403 = statusCode === 403;
    unavailable = (
      <View style={styles.empty} accessibilityRole="alert">
        <Text style={styles.emptyTitle}>
          {is404
            ? "Listing not found"
            : is403
              ? "You don’t own this listing"
              : "Couldn’t load analytics"}
        </Text>
        <Text style={styles.emptyBody}>
          {is404 || is403
            ? "Go back to analytics to see listings you host."
            : "Check that the API is reachable, then try again."}
        </Text>
        {is404 || is403 ? (
          <Pressable
            onPress={goOverview}
            style={styles.retryBtn}
            accessibilityRole="button"
            accessibilityLabel="Back to analytics"
          >
            <Text style={styles.retryText}>Back to analytics</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => void connection.handleRetry()}
            style={styles.retryBtn}
            accessibilityRole="button"
            accessibilityLabel="Retry loading analytics"
          >
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        )}
      </View>
    );
  }

  const refreshing = isFetching && !isLoading;

  if (WebLayout && Platform.OS === "web") {
    return (
      <ScrollView
        contentContainerStyle={[styles.scroll, compact && styles.scrollCompact]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refetch()}
            tintColor={Studently.color.primary}
            colors={[Studently.color.primary]}
          />
        }
      >
        <WebLayout
          listingId={listingId}
          listing={data ?? null}
          cardListing={cardListing}
          compact={compact}
          refreshing={refreshing}
          unavailable={unavailable}
          status={status}
          canViewPublic={canViewPublic}
          onBack={goOverview}
          onViewPublic={openPublicListing}
          onEdit={openEdit}
          onPromote={openPromote}
          onRenew={openRenew}
        />
      </ScrollView>
    );
  }

  let body: ReactNode;
  if (unavailable) {
    body = unavailable;
  } else if (data && status) {
    const identity = (
      <IdentityColumn
        listing={data}
        cardListing={cardListing}
        cardPending={cardPending}
        compact={compact}
      />
    );
    const numbers = (
      <NumbersColumn
        listing={data}
        cardListing={cardListing}
        compact={compact}
        showDaysCard={showDaysCard}
        endingSoon={endingSoon}
        daysLeft={daysLeft}
        statusLabel={status.label}
        statusTone={status.tone}
        viewCta={viewCta}
      />
    );

    body = (
      <View
        style={[styles.layout, compact ? styles.layoutCompact : null]}
      >
        <View style={styles.identitySlot}>{identity}</View>
        <View style={styles.numbersSlot}>
          {numbers}
          {inlineError}
        </View>
      </View>
    );
  } else {
    body = null;
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.scroll, compact && styles.scrollCompact]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void refetch()}
          tintColor={Studently.color.primary}
          colors={[Studently.color.primary]}
        />
      }
    >
      <View style={[styles.page, compact && styles.pageCompact]}>
        <View style={styles.backRow}>
          <Pressable
            onPress={goOverview}
            accessibilityRole="button"
            accessibilityLabel="Back to analytics"
            style={({ pressed }) => [
              styles.backLink,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.backLinkText}>Analytics</Text>
          </Pressable>
        </View>

        {!data ? (
          <View style={styles.fallbackHeader}>
            <PromotionAction listingId={listingId} label="Manage promotions & results" />
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <Text style={styles.trust}>
              Views count when someone opens the listing. Search appearances
              aren’t counted yet.
            </Text>
          </View>
        ) : null}

        {body}

        {isFetching && !isLoading ? (
          <Text style={styles.refreshHint}>Refreshing…</Text>
        ) : null}
      </View>
    </ScrollView>
  );
}

function IdentityColumn({
  listing,
  cardListing,
  cardPending,
  compact,
}: {
  listing: HostAnalyticsListing;
  cardListing: Listing | null;
  cardPending: boolean;
  compact: boolean;
}) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  return (
    <View style={[styles.identity, compact && styles.identityCompact]}>
      <View
        style={styles.cardScale}
        accessibilityRole="header"
        accessibilityLabel={listing.title?.trim() || listing.area}
      >
        {cardListing ? (
          <ListingResultCard listing={cardListing} variant="grid" />
        ) : (
          <View
            style={styles.cardSkeleton}
            accessibilityLabel={
              cardPending ? "Loading listing card" : "Listing card unavailable"
            }
          >
            {cardPending ? (
              <ActivityIndicator
                color={Studently.color.primary}
                style={styles.cardSkeletonSpinner}
              />
            ) : null}
          </View>
        )}
      </View>
    </View>
  );
}

function NumbersColumn({
  listing,
  cardListing,
  compact,
  showDaysCard,
  endingSoon,
  daysLeft,
  statusLabel,
  statusTone,
  viewCta,
}: {
  listing: HostAnalyticsListing;
  cardListing: Listing | null;
  compact: boolean;
  showDaysCard: boolean;
  endingSoon: boolean;
  daysLeft: number | null;
  statusLabel: string;
  statusTone: HostListingStatusTone;
  viewCta: ReactNode;
}) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const expired = isPastExpiry(listing.expiresAt);
  return (
    <View style={[styles.numbers, compact && styles.numbersCompact]}>
      <View style={[styles.stats, compact && styles.statsCompact]}>
        <View style={[styles.statSlot, compact && styles.statSlotCompact]}>
          <HostAnalyticsStatCard
            label="Views"
            icon="eye-outline"
            value={formatAnalyticsViews(listing.viewCount)}
            dense={compact || !showDaysCard}
            fill
            glass
          />
        </View>
        <View
          style={[
            styles.statSlot,
            styles.statSlotFront,
            compact && styles.statSlotCompact,
          ]}
        >
          <HostAnalyticsStatCard
            label="Leads"
            icon="chatbubble-ellipses-outline"
            value={formatAnalyticsViews(leadTotal(listing.leadCount))}
            hint="Leads = taps on contact WhatsApp. Not the same as a reply."
            dense={compact || !showDaysCard}
            fill
            glass
          />
        </View>
        {showDaysCard ? (
          <View
            style={[
              styles.statSlot,
              styles.statSlotDays,
              compact && styles.statSlotCompact,
            ]}
          >
            <HostAnalyticsStatCard
              label={expired ? "Expired" : endingSoon ? "Expires soon" : "Days left"}
              icon={expired || endingSoon ? "alarm-outline" : "time-outline"}
              value={expired ? "Expired" : formatAnalyticsDaysLeft(daysLeft)}
              tone={expired || endingSoon ? "warning" : "default"}
              dense={compact}
              fill
              glass
            />
          </View>
        ) : null}
      </View>
      <SilenceNextStep
        live={listing.status === "active"}
        viewCount={listing.viewCount}
        leadCount={leadTotal(listing.leadCount)}
        place={cardListing}
      />
      <Text style={styles.comingLine}>Daily views breakdown coming later.</Text>
      <HostAnalyticsGlassPane
        style={[styles.metaCard, compact && styles.metaCardCompact]}
        contentStyle={[styles.metaCardInner, compact && styles.metaCardInnerCompact]}
      >
        <View style={[styles.metaPrimary, compact && styles.metaPrimaryCompact]}>
          <View style={styles.metaExpires}>
            <View style={styles.metaLabelRow}>
              <AnalyticsCardIconMark name="calendar-outline" />
              <Text style={styles.metaLabel}>Expires</Text>
            </View>
            <Text style={styles.metaExpiresValue}>
              {formatAnalyticsDate(listing.expiresAt)}
            </Text>
          </View>
          <View style={styles.metaPublished}>
            <View style={styles.metaLabelRow}>
              <AnalyticsCardIconMark name="checkmark-circle-outline" />
              <Text style={styles.metaLabel}>Published</Text>
            </View>
            <Text
              style={[
                styles.metaPublishedValue,
                !listing.publishedAt && styles.metaMutedValue,
              ]}
            >
              {listing.publishedAt
                ? formatAnalyticsDate(listing.publishedAt)
                : "Not published"}
            </Text>
          </View>
        </View>
        <Text style={styles.metaCreated}>
          Created {formatAnalyticsDate(listing.createdAt)}
        </Text>
      </HostAnalyticsGlassPane>
      <View style={styles.hostActions}>
        <View style={styles.statusRow}>
          <HostStatusPill label={statusLabel} tone={statusTone} />
          <Text style={styles.daysLeft}>
            {isPastExpiry(listing.expiresAt) ? "Expired" : formatAnalyticsDaysLeft(listing.daysLeft)}
          </Text>
        </View>
        {listing.status === "active" && cardListing ? (
          <ListingAvailabilityControl
            listingId={listing.id}
            availability={cardListing.availability}
          />
        ) : null}
        <Text style={styles.trust}>
          Views count when someone opens the listing. Search appearances aren’t
          counted yet.
        </Text>
        {viewCta}
      </View>
    </View>
  );
}

const web = Platform.OS === "web";

const baseStyles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    paddingBottom: 48,
  },
  scrollCompact: {
    paddingBottom: appleTabScrollInset + 20,
  },
  page: {
    width: "100%",
    paddingHorizontal: WEB_CONTENT_PAD_X,
    paddingTop: 24,
    gap: 8,
    ...(web ? { boxSizing: "border-box" as const } : null),
  },
  pageCompact: {
    maxWidth: "100%",
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  backRow: {
    alignSelf: "flex-start",
    marginBottom: 12,
  },
  backLink: {
    alignSelf: "flex-start",
    paddingVertical: 4,
    ...(web ? { cursor: "pointer" as const } : null),
  },
  backLinkText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    color: Studently.color.ink,
    textDecorationLine: "underline",
  },
  pressed: {
    opacity: 0.85,
  },
  fallbackHeader: {
    marginBottom: 16,
    gap: 6,
    maxWidth: 560,
  },
  layout: {
    width: "100%",
    ...(web
      ? ({
          display: "grid",
          gridTemplateColumns: "minmax(260px, 0.9fr) minmax(300px, 1.2fr)",
          gridTemplateAreas: '"identity numbers"',
          columnGap: 28,
          rowGap: 12,
          alignItems: "start",
          "@media (max-width: 767px)": {
            display: "flex",
            flexDirection: "column",
            gap: 14,
          },
        } as Record<string, unknown>)
      : {
          flexDirection: "column",
          gap: 14,
        }),
  },
  layoutCompact: {
    flexDirection: "column",
    gap: 14,
    ...(web
      ? ({
          display: "flex",
          gridTemplateColumns: "none",
        } as Record<string, unknown>)
      : null),
  },
  identitySlot: {
    minWidth: 0,
    ...(web ? ({ gridArea: "identity" } as Record<string, unknown>) : null),
  },
  numbersSlot: {
    minWidth: 0,
    ...(web ? ({ gridArea: "numbers" } as Record<string, unknown>) : null),
  },
  identity: {
    gap: 10,
  },
  identityCompact: {
    gap: 8,
  },
  cardScale: {
    width: "100%",
    minWidth: 0,
  },
  cardSkeleton: {
    width: "100%",
    aspectRatio: 16 / 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#E2E8F0",
    minHeight: 143,
    justifyContent: "center",
    alignItems: "center",
  },
  cardSkeletonSpinner: {
    marginTop: 48,
  },
  title: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 24,
    color: Studently.color.ink,
    letterSpacing: -0.4,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexWrap: "wrap",
  },
  daysLeft: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    lineHeight: 18,
    color: Studently.color.inkMuted,
  },
  trust: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    lineHeight: 18,
    color: Studently.color.inkMuted,
  },
  numbers: {
    gap: 10,
    width: "100%",
  },
  numbersCompact: {
    gap: 8,
  },
  stats: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  statsCompact: {
    gap: 8,
  },
  statSlot: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 120,
  },
  statSlotFront: {
    zIndex: 2,
    position: "relative",
  },
  statSlotDays: {
    minWidth: 150,
  },
  statSlotCompact: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 120,
  },
  comingLine: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    lineHeight: 18,
    color: Studently.color.inkMuted,
  },
  metaCard: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderRadius: 12,
    gap: 0,
    ...(web ? { boxSizing: "border-box" as const } : null),
  },
  metaCardCompact: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  metaCardInner: {
    gap: 12,
  },
  metaCardInnerCompact: {
    gap: 12,
  },
  metaPrimary: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 20,
    alignItems: "flex-start",
  },
  metaPrimaryCompact: {
    flexDirection: "column",
    gap: 12,
  },
  metaExpires: {
    flexGrow: 1.4,
    flexBasis: 160,
    minWidth: 140,
    gap: 4,
  },
  metaPublished: {
    flexGrow: 1,
    flexBasis: 130,
    minWidth: 130,
    gap: 4,
  },
  metaLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  metaLabel: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 11,
    color: "#8B95A1",
    textTransform: "uppercase",
    letterSpacing: 1.2,
  },
  metaExpiresValue: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.3,
    color: Studently.color.ink,
  },
  metaPublishedValue: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    lineHeight: 20,
    color: Studently.color.ink,
  },
  metaMutedValue: {
    fontFamily: Studently.type.body,
    color: Studently.color.inkMuted,
  },
  metaCreated: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    lineHeight: 18,
    color: Studently.color.inkMuted,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  hostActions: {
    gap: 10,
    marginTop: 4,
  },
  viewBtn: {
    alignSelf: "flex-start",
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#DDDDDD",
    backgroundColor: Studently.color.surface,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    ...(web
      ? {
          cursor: "pointer" as const,
          transitionProperty: "border-color, background-color",
          transitionDuration: "160ms",
        }
      : null),
  },
  viewBtnPressed: {
    borderColor: Studently.color.primarySoft,
    backgroundColor: Studently.color.surfaceMuted,
  },
  viewBtnText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: Studently.color.ink,
  },
  loader: {
    marginTop: 48,
  },
  empty: {
    alignItems: "center",
    paddingVertical: 48,
    gap: 12,
  },
  inlineError: {
    alignItems: "center",
    paddingTop: 12,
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
    ...(web ? { cursor: "pointer" as const } : null),
  },
  retryText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    color: "#FFFFFF",
  },
  refreshHint: {
    marginTop: 12,
    textAlign: "center",
    fontFamily: Studently.type.body,
    fontSize: 13,
    color: Studently.color.inkMuted,
  },
});
