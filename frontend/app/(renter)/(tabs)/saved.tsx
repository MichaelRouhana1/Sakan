import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { StudentlyAuthModal } from "@/components/auth/StudentlyAuthModal";
import { Enter } from "@/components/lister/Enter";
import { EmptyState } from "@/components/lister/EmptyState";
import { ListerScreen } from "@/components/lister/Screen";
import { LText } from "@/components/lister/Typography";
import { ListingCard } from "@/components/listings/ListingCard";
import {
  CarouselListScrollContext,
  useCarouselListScrollController,
} from "@/components/listings/carouselListScroll";
import { useRegisterMobileFeedScroller } from "@/features/listings/mobileListingTransitionStore";
import { ConnectionErrorState } from "@/components/network/ConnectionErrorState";
import {
  ContentFadeReveal,
  MobileSearchSkeleton,
} from "@/components/network/SkeletonPulse";
import {
  CollapsingHeaderBar,
  useCollapsingHeader,
} from "@/components/ui/CollapsingHeader";
import { appleTabScrollInset } from "@/components/ui/Glass";
import { HideIosTabScrollFade } from "@/components/ui/HideIosTabScrollFade";
import { Studently } from "@/constants/theme";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { useConnectionLoadState } from "@/features/network/useConnectionLoadState";
import { useSavedListings } from "@/features/saved/useSavedListings";
import type { Listing } from "@/types/listing";

function SavedCard({
  listing,
  index,
}: {
  listing: Listing;
  index: number;
}) {
  const unavailable = listing.status !== "active";

  return (
    <View style={styles.cardWrap}>
      <ListingCard
        listing={listing}
        index={index}
        onPress={() =>
          router.push({
            pathname: "/(renter)/listing/[id]",
            params: { id: listing.id },
          })
        }
      />
      {unavailable ? (
        <View style={styles.unavailable} accessibilityRole="text">
          <LText variant="caption" style={styles.unavailableText}>
            No longer available — still in your shortlist
          </LText>
        </View>
      ) : null}
    </View>
  );
}

export default function SavedScreen() {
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
  } = useSavedListings();
  const connection = useConnectionLoadState({
    enabled: isSignedIn || hasClerkSession,
    isLoading: authLoading || (isSignedIn && isLoading) || (hasClerkSession && !isSignedIn),
    isError,
    error,
    fetchStatus: !isSignedIn && hasClerkSession ? "paused" : fetchStatus,
    hasData: data !== undefined,
    onRetry: async () => {
      if (!isSignedIn && hasClerkSession) {
        await syncWithBackend().catch(() => null);
      }
      await refetch({ cancelRefetch: false });
    },
  });
  const [pullRefreshing, setPullRefreshing] = useState(false);
  const refreshFromPull = async () => {
    setPullRefreshing(true);
    try {
      await connection.handleRetry();
    } finally {
      setPullRefreshing(false);
    }
  };
  const carouselScroll = useCarouselListScrollController();
  const [authOpen, setAuthOpen] = useState(false);
  const header = useCollapsingHeader({ defaultThreshold: 64 });
  const feedScroller = useRegisterMobileFeedScroller({
    scopeKey: "native-saved",
    listRef: carouselScroll.listRef as never,
    bottomObstruction: 72,
    getCurrentScrollOffset: () => header.scrollY.value,
  });

  const hasSession = isSignedIn || hasClerkSession;
  const listData = connection.phase === "ready" ? (data ?? []) : [];

  return (
    <CarouselListScrollContext.Provider value={carouselScroll.value}>
    <ListerScreen>
      <View
        ref={feedScroller.stageRef}
        collapsable={false}
        onLayout={feedScroller.onStageLayout}
        style={styles.listStage}
      >
      <HideIosTabScrollFade style={styles.listFadeWrap}>
      <Animated.FlatList
        ref={carouselScroll.listRef as never}
        data={listData}
        keyExtractor={(item) => item.id}
        onScroll={header.onScroll}
        onContentSizeChange={feedScroller.onFeedContentSizeChange}
        scrollEventThrottle={header.scrollEventThrottle}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        nestedScrollEnabled
        directionalLockEnabled
        onRefresh={() => void refreshFromPull()}
        refreshing={pullRefreshing}
        ListHeaderComponent={
          <Enter>
            <View style={styles.header}>
              <LText variant="label" tone="brass">
                Your shortlist
              </LText>
              <Animated.View
                style={header.largeTitleStyle}
                onLayout={header.onLargeTitleLayout}
              >
                <LText variant="display">Saved</LText>
              </Animated.View>
              <LText variant="body" tone="muted">
                Synced to your account — tap the heart on any listing to keep
                it here across devices.
              </LText>
            </View>
          </Enter>
        }
        renderItem={({ item, index }) => (
          <ContentFadeReveal>
            <SavedCard listing={item} index={index} />
          </ContentFadeReveal>
        )}
        ListEmptyComponent={
          !hasSession && !authLoading ? (
            <EmptyState
              title="Sign in to see saved"
              body="Hearts sync to your account so you can compare places across devices."
              ctaLabel="Sign in"
              onCta={() => setAuthOpen(true)}
              icon="heart-outline"
            />
          ) : connection.phase === "skeleton" || (authLoading && !hasSession) ? (
            <View style={styles.skeletonWrap}>
              <MobileSearchSkeleton count={2} />
            </View>
          ) : connection.phase === "offline_error" ||
            connection.phase === "server_error" ||
            connection.phase === "client_error" ? (
            <ConnectionErrorState
              variant={
                connection.phase === "offline_error" ? "offline" : "server_error"
              }
              onAction={() => void connection.handleRetry()}
            />
          ) : (
            <EmptyState
              title="Nothing saved yet"
              body="When a place feels right, tap the heart. It’ll stay on your account for quick return visits."
              ctaLabel="Browse listings"
              onCta={() => router.navigate("/(renter)/(tabs)/(explore)" as never)}
              icon="heart-outline"
            />
          )
        }
        ListFooterComponent={<View style={{ height: 24 }} />}
      />
      </HideIosTabScrollFade>
      <CollapsingHeaderBar
        controller={header}
        title="Saved"
        variant="overlay"
        backgroundColor={Studently.color.bg}
        borderColor={Studently.color.border}
        titleColor={Studently.color.ink}
        testID="saved-collapsing-header"
      />
      </View>
      <StudentlyAuthModal
        trigger="save_listing"
        visible={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={() => setAuthOpen(false)}
        title="Sign in to save listings"
      />
    </ListerScreen>
    </CarouselListScrollContext.Provider>
  );
}

const styles = StyleSheet.create({
  listStage: {
    flex: 1,
    position: "relative",
  },
  listFadeWrap: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Studently.space.lg,
    paddingBottom: appleTabScrollInset,
    flexGrow: 1,
  },
  header: {
    paddingTop: Studently.space.sm,
    paddingBottom: Studently.space.md,
    gap: 4,
  },
  skeletonWrap: {
    marginHorizontal: -Studently.space.lg,
  },
  cardWrap: {
    marginBottom: Studently.space.md,
    gap: 6,
  },
  unavailable: {
    alignSelf: "flex-start",
    backgroundColor: Studently.color.warningSoft,
    borderRadius: Studently.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: Studently.color.warning,
  },
  unavailableText: {
    color: Studently.color.warning,
    fontFamily: Studently.type.bodySemi,
  },
});
