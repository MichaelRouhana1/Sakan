import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { StudentlyAuthModal } from "@/components/auth/StudentlyAuthModal";
import { LText } from "@/components/lister/Typography";
import { ConnectionErrorState } from "@/components/network/ConnectionErrorState";
import {
  ContentFadeReveal,
  ExploreRailSkeleton,
} from "@/components/network/SkeletonPulse";
import { ListingResultCard } from "@/components/web/ListingResultCard";
import { WebEmptyState } from "@/components/web/WebEmptyState";
import { useDesktopDesign, useLayoutWidth } from "@/components/ui/DesktopDesign";
import { Studently } from "@/constants/theme";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { useConnectionLoadState } from "@/features/network/useConnectionLoadState";
import { useSavedListings } from "@/features/saved/useSavedListings";
import type { Listing } from "@/types/listing";

export function SavedWeb() {
  const { styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const layoutWidth = useLayoutWidth();
  const {
    isSignedIn,
    hasClerkSession,
    isLoading: authLoading,
    syncWithBackend,
  } = useAuthSession();
  const {
    data,
    isLoading,
    isError,
    error,
    fetchStatus,
    refetch,
    isFetching,
  } = useSavedListings();
  const [authOpen, setAuthOpen] = useState(false);

  const hasSession = isSignedIn || hasClerkSession;
  const connection = useConnectionLoadState({
    enabled: hasSession,
    isLoading: authLoading || (isSignedIn && isLoading) || (hasClerkSession && !isSignedIn),
    isError,
    error,
    fetchStatus: !isSignedIn && hasClerkSession ? "paused" : fetchStatus,
    hasData: data !== undefined,
    onRetry: async () => {
      if (!isSignedIn && hasClerkSession) {
        await syncWithBackend().catch(() => null);
      }
      await refetch();
    },
  });

  if (!hasSession && !authLoading) {
    return (
      <>
        <WebEmptyState
          icon="heart-outline"
          title="Sign in to see saved listings"
          message="Hearts sync to your account so you can compare places across devices."
          actionLabel="Sign in"
          onAction={() => setAuthOpen(true)}
        />
        <StudentlyAuthModal
          trigger="save_listing"
          visible={authOpen}
          onClose={() => setAuthOpen(false)}
          onSuccess={() => setAuthOpen(false)}
          title="Sign in to save listings"
        />
      </>
    );
  }

  if (connection.phase === "skeleton" || (authLoading && !hasSession)) {
    return (
      <View style={styles.page}>
        <View style={styles.header}>
          <LText variant="display" style={styles.title}>
            Saved listings
          </LText>
        </View>
        <ExploreRailSkeleton columns={layoutWidth < 768 ? 2 : 3} sections={1} />
      </View>
    );
  }

  if (
    connection.phase === "offline_error" ||
    connection.phase === "server_error" ||
    connection.phase === "client_error"
  ) {
    return (
      <View style={styles.page}>
        <View style={styles.header}>
          <LText variant="display" style={styles.title}>
            Saved listings
          </LText>
        </View>
        <ConnectionErrorState
          variant={
            connection.phase === "offline_error" ? "offline" : "server_error"
          }
          onAction={() => void connection.handleRetry()}
        />
      </View>
    );
  }

  const listings = data ?? [];

  if (listings.length === 0) {
    return (
      <View style={styles.page}>
        <View style={styles.header}>
          <LText variant="display" style={styles.title}>
            Saved listings
          </LText>
        </View>
        <WebEmptyState
          icon="heart-outline"
          title="Nothing saved yet"
          message="Save places you like while browsing — they’ll show up here for easy comparison."
          actionLabel="Browse listings"
          onAction={() => router.push("/search" as never)}
        />
      </View>
    );
  }

  return (
    <ContentFadeReveal style={styles.page}>
      <View style={styles.header}>
        <LText variant="display" style={styles.title}>
          Saved listings
        </LText>
        <LText variant="body" tone="muted">
          {listings.length} place{listings.length === 1 ? "" : "s"} in your
          shortlist
          {isFetching ? " · updating…" : ""}
        </LText>
      </View>

      <View style={styles.grid}>
        {listings.map((listing: Listing) => {
          const unavailable = listing.status !== "active";
          return (
            <View key={listing.id} style={styles.cardWrap}>
              <ListingResultCard listing={listing} />
              {unavailable ? (
                <View style={styles.unavailable}>
                  <LText variant="caption" style={styles.unavailableText}>
                    No longer available — still in your shortlist
                  </LText>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </ContentFadeReveal>
  );
}

const baseStyles = StyleSheet.create({
  page: {
    flex: 1,
    gap: 24,
    paddingTop: 8,
  },
  header: {
    gap: 6,
  },
  title: {
    fontSize: 32,
    color: Studently.color.primaryDeep,
    letterSpacing: -0.5,
  },
  center: {
    paddingVertical: 80,
    alignItems: "center",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
    gap: 16,
  } as Record<string, unknown>,
  cardWrap: {
    position: "relative",
  },
  unavailable: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 12,
    backgroundColor: "rgba(18, 24, 38, 0.82)",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  unavailableText: {
    color: "#fff",
    textAlign: "center",
    fontSize: 12,
  },
});
