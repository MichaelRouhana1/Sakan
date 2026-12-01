import React, { useEffect, useRef } from "react";
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useReducedMotion } from "@/lib/useReducedMotion";

const PULSE_CSS = `
@keyframes sk-tonal-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.52; }
}
.sk-skel-pulse,
[data-skel-pulse="1"] {
  animation: sk-tonal-pulse 1.45s ease-in-out infinite;
  will-change: opacity;
}
@media (prefers-reduced-motion: reduce) {
  .sk-skel-pulse,
  [data-skel-pulse="1"] {
    animation: none !important;
    opacity: 1 !important;
  }
}
`;

let cssInjected = false;
function ensurePulseCss() {
  if (Platform.OS !== "web" || typeof document === "undefined" || cssInjected) {
    return;
  }
  const id = "studently-tonal-pulse-css";
  let node = document.getElementById(id) as HTMLStyleElement | null;
  if (!node) {
    node = document.createElement("style");
    node.id = id;
    document.head.appendChild(node);
  }
  node.textContent = PULSE_CSS;
  cssInjected = true;
}

/**
 * Calm tonal breathing skeleton bone matching the w99.mp4 reference:
 * subtle neutral warm-gray pulse (#EAECEF <-> #F4F5F7) with zero harsh glare,
 * respecting prefers-reduced-motion on web and native.
 */
export function SkeletonBone({
  style,
}: {
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (Platform.OS === "web") {
      ensurePulseCss();
      return;
    }
    if (reduced) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.52,
          duration: 725,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 725,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduced, pulse]);

  if (Platform.OS === "web") {
    ensurePulseCss();
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        {...(!reduced
          ? ({ className: "sk-skel-pulse", dataSet: { skelPulse: "1" } } as object)
          : {})}
        style={[styles.bone, style]}
      />
    );
  }

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.bone, style, !reduced && { opacity: pulse }]}
    />
  );
}

/**
 * Smooth 200ms opacity crossfade when real listings replace skeletons.
 */
export function ContentFadeReveal({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(reduced ? 1 : 0)).current;

  useEffect(() => {
    if (reduced) {
      opacity.setValue(1);
      return;
    }
    Animated.timing(opacity, {
      toValue: 1,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [reduced, opacity]);

  return <Animated.View style={[style, { opacity }]}>{children}</Animated.View>;
}

/**
 * Explore home / section card rail skeletons matching Screenshot 1 & w99.mp4:
 * category chip pills (optional) + section heading bars + rounded square cards
 * with subtle top-right heart placeholder and 2 staggered text lines beneath.
 */
export function ExploreRailSkeleton({
  columns = 2,
  sections = 1,
  showChips = false,
  showSectionTitle = false,
}: {
  columns?: number;
  sections?: number;
  showChips?: boolean;
  showSectionTitle?: boolean;
}) {
  const cardsPerRow = Math.max(2, columns);
  return (
    <View
      testID="explore-skeleton"
      accessibilityLabel="Loading listings"
      style={styles.railWrap}
    >
      {showChips ? (
        <View style={styles.chipRow}>
          <SkeletonBone style={styles.chipPillWide} />
          <SkeletonBone style={styles.chipPill} />
          <SkeletonBone style={styles.chipPillWide} />
          <SkeletonBone style={styles.chipPillSm} />
        </View>
      ) : null}

      {Array.from({ length: sections }, (_, sIdx) => (
        <View key={`sec-${sIdx}`} style={styles.sectionBlock}>
          {showSectionTitle ? (
            <SkeletonBone style={styles.sectionTitleBone} />
          ) : null}
          <View style={styles.cardsGrid}>
            {Array.from({ length: cardsPerRow }, (_, cIdx) => (
              <View key={`card-${sIdx}-${cIdx}`} style={styles.cardCol}>
                <View style={styles.cardImageWrap}>
                  <SkeletonBone style={styles.cardImage} />
                  <View style={styles.heartPlaceholder} pointerEvents="none">
                    <Ionicons
                      name="heart"
                      size={18}
                      color="rgba(120, 125, 134, 0.35)"
                    />
                  </View>
                </View>
                <SkeletonBone style={styles.cardLinePrimary} />
                <SkeletonBone style={styles.cardLineSecondary} />
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Mobile search results skeletons matching Studently's vertical ListingResultCard
 * geometry so live listings crossfade in with zero layout jump.
 */
export function MobileSearchSkeleton({ count = 3 }: { count?: number }) {
  return (
    <View
      testID="search-skeleton"
      accessibilityLabel="Loading student homes"
      style={styles.searchListWrap}
    >
      {Array.from({ length: count }, (_, idx) => (
        <View key={`mskel-${idx}`} style={styles.searchCard}>
          <View style={styles.searchPhotoWrap}>
            <SkeletonBone style={styles.searchPhoto} />
            <View style={styles.heartPlaceholder} pointerEvents="none">
              <Ionicons
                name="heart"
                size={18}
                color="rgba(120, 125, 134, 0.35)"
              />
            </View>
          </View>
          <View style={styles.searchBody}>
            <View style={styles.searchHeaderRow}>
              <View style={styles.searchHeaderLeft}>
                <SkeletonBone style={styles.searchTitle} />
                <SkeletonBone style={styles.searchMeta} />
              </View>
              <View style={styles.searchPriceCol}>
                <SkeletonBone style={styles.searchFrom} />
                <SkeletonBone style={styles.searchPrice} />
              </View>
            </View>
            <SkeletonBone style={styles.searchProximity} />
            <View style={styles.searchDivider} />
            <View style={styles.searchPills}>
              <SkeletonBone style={styles.searchPill} />
              <SkeletonBone style={styles.searchPillWide} />
              <SkeletonBone style={styles.searchPill} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Offline sign-in modal form skeleton matching Reference Screenshot 3:
 * two full-width rounded input skeletons + two centered square social tiles.
 */
export function AuthModalSkeleton() {
  return (
    <View
      testID="auth-modal-skeleton"
      accessibilityLabel="Loading sign-in form"
      style={styles.authWrap}
    >
      <SkeletonBone style={styles.authField} />
      <SkeletonBone style={styles.authField} />
      <View style={styles.authSocialRow}>
        <SkeletonBone style={styles.authSocialTile} />
        <SkeletonBone style={styles.authSocialTile} />
      </View>
    </View>
  );
}

/**
 * Listing details loading skeleton (mobile and desktop web variants),
 * sharing the same calm tonal breathing pulse as Explore and Search.
 */
export function ListingDetailSkeleton({
  variant = "mobile",
}: {
  variant?: "mobile" | "web";
}) {
  if (variant === "web") {
    return (
      <View
        testID="listing-detail-skeleton"
        accessibilityLabel="Loading listing details"
        style={styles.detailWebWrap}
      >
        <SkeletonBone style={styles.detailWebCrumb} />
        <View style={styles.detailWebColumns}>
          <View style={styles.detailWebMain}>
            <View style={styles.detailWebGallery}>
              <SkeletonBone style={styles.detailWebHero} />
              <View style={styles.detailWebThumbs}>
                <SkeletonBone style={styles.detailWebThumb} />
                <SkeletonBone style={styles.detailWebThumb} />
                <SkeletonBone style={styles.detailWebThumb} />
              </View>
            </View>
            <SkeletonBone style={styles.detailTitle} />
            <SkeletonBone style={styles.detailSubtitle} />
            <View style={styles.detailChipsRow}>
              <SkeletonBone style={styles.detailChip} />
              <SkeletonBone style={styles.detailChipWide} />
              <SkeletonBone style={styles.detailChip} />
              <SkeletonBone style={styles.detailChipWide} />
            </View>
            <View style={styles.detailSection}>
              <SkeletonBone style={styles.detailSectionHead} />
              <SkeletonBone style={styles.detailBodyLine} />
              <SkeletonBone style={styles.detailBodyLine} />
              <SkeletonBone style={styles.detailBodyLineShort} />
            </View>
          </View>
          <View style={styles.detailWebSide}>
            <View style={styles.detailSideCard}>
              <SkeletonBone style={styles.detailSidePrice} />
              <SkeletonBone style={styles.detailSideMeta} />
              <SkeletonBone style={styles.detailSideBtn} />
              <SkeletonBone style={styles.detailSideBtnSoft} />
            </View>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View
      testID="listing-detail-skeleton"
      accessibilityLabel="Loading listing details"
      style={styles.detailMobileWrap}
    >
      <SkeletonBone style={styles.detailMobileHero} />
      <View style={styles.detailMobileBody}>
        <SkeletonBone style={styles.detailTitle} />
        <SkeletonBone style={styles.detailSubtitle} />
        <View style={styles.detailChipsRow}>
          <SkeletonBone style={styles.detailChip} />
          <SkeletonBone style={styles.detailChipWide} />
          <SkeletonBone style={styles.detailChip} />
        </View>
        <View style={styles.detailDivider} />
        <View style={styles.detailSection}>
          <SkeletonBone style={styles.detailSectionHead} />
          <SkeletonBone style={styles.detailBodyLine} />
          <SkeletonBone style={styles.detailBodyLine} />
          <SkeletonBone style={styles.detailBodyLineShort} />
        </View>
      </View>
    </View>
  );
}

/** Account / Profile screen skeleton (monogram header, campus card, and rows). */
export function ProfileSkeleton() {
  return (
    <View
      testID="profile-skeleton"
      accessibilityLabel="Loading profile"
      style={styles.profileWrap}
    >
      <View style={styles.profileHeaderRow}>
        <SkeletonBone style={styles.profileAvatar} />
        <View style={styles.profileHeaderText}>
          <SkeletonBone style={styles.profileName} />
          <SkeletonBone style={styles.profileEmail} />
        </View>
      </View>
      <SkeletonBone style={styles.profileCampusCard} />
      <View style={styles.profileRows}>
        {[0, 1, 2].map((idx) => (
          <View key={`prow-${idx}`} style={styles.profileRow}>
            <SkeletonBone style={styles.profileRowIcon} />
            <View style={styles.profileRowText}>
              <SkeletonBone style={styles.profileRowTitle} />
              <SkeletonBone style={styles.profileRowSub} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Student benefit detail skeleton (ticket hero, facts strip, and offer copy). */
export function BenefitDetailSkeleton() {
  return (
    <View
      testID="benefit-detail-skeleton"
      accessibilityLabel="Loading student benefit"
      style={styles.benefitWrap}
    >
      <SkeletonBone style={styles.benefitTicket} />
      <View style={styles.benefitFactsRow}>
        {[0, 1, 2, 3].map((idx) => (
          <SkeletonBone key={`bfact-${idx}`} style={styles.benefitFactTile} />
        ))}
      </View>
      <View style={styles.detailSection}>
        <SkeletonBone style={styles.detailSectionHead} />
        <SkeletonBone style={styles.detailBodyLine} />
        <SkeletonBone style={styles.detailBodyLine} />
        <SkeletonBone style={styles.detailBodyLineShort} />
      </View>
    </View>
  );
}

/** Form / wizard / calculator skeleton (title, input card, and primary action). */
export function FormScreenSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <View
      testID="form-screen-skeleton"
      accessibilityLabel="Loading form"
      style={styles.formWrap}
    >
      <SkeletonBone style={styles.formHeading} />
      <SkeletonBone style={styles.formSubheading} />
      <View style={styles.formCard}>
        {Array.from({ length: rows }, (_, idx) => (
          <View key={`frow-${idx}`} style={styles.formFieldGroup}>
            <SkeletonBone style={styles.formFieldLabel} />
            <SkeletonBone style={styles.formFieldInput} />
          </View>
        ))}
        <SkeletonBone style={styles.formPrimaryBtn} />
      </View>
    </View>
  );
}

/** Dashboard / analytics / wallet / admin table skeleton. */
export function DashboardSkeleton({
  statCount = 3,
  rows = 4,
}: {
  statCount?: number;
  rows?: number;
}) {
  return (
    <View
      testID="dashboard-skeleton"
      accessibilityLabel="Loading dashboard"
      style={styles.dashWrap}
    >
      {statCount > 0 ? (
        <View style={styles.dashStatsRow}>
          {Array.from({ length: statCount }, (_, idx) => (
            <View key={`dstat-${idx}`} style={styles.dashStatCard}>
              <SkeletonBone style={styles.dashStatLabel} />
              <SkeletonBone style={styles.dashStatValue} />
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.dashListCard}>
        {Array.from({ length: rows }, (_, idx) => (
          <View
            key={`drow-${idx}`}
            style={[styles.dashListRow, idx < rows - 1 && styles.dashListRowRule]}
          >
            <SkeletonBone style={styles.dashRowAvatar} />
            <View style={styles.dashRowText}>
              <SkeletonBone style={styles.dashRowTitle} />
              <SkeletonBone style={styles.dashRowSub} />
            </View>
            <SkeletonBone style={styles.dashRowPill} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** Compact list skeleton for modal pickers and embedded settings panels. */
export function ListRowsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <View
      testID="list-rows-skeleton"
      accessibilityLabel="Loading items"
      style={styles.compactRowsWrap}
    >
      {Array.from({ length: rows }, (_, idx) => (
        <View key={`crow-${idx}`} style={styles.compactRow}>
          <SkeletonBone style={styles.compactRowIcon} />
          <View style={styles.compactRowCopy}>
            <SkeletonBone style={styles.compactRowTitle} />
            <SkeletonBone style={styles.compactRowSub} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bone: {
    backgroundColor: "#EAECEF",
    overflow: "hidden",
  },
  railWrap: {
    width: "100%",
    gap: 22,
  },
  chipRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    overflow: "hidden",
  },
  chipPill: {
    width: 84,
    height: 36,
    borderRadius: 999,
  },
  chipPillWide: {
    width: 112,
    height: 36,
    borderRadius: 999,
  },
  chipPillSm: {
    width: 68,
    height: 36,
    borderRadius: 999,
  },
  sectionBlock: {
    gap: 14,
  },
  sectionTitleBone: {
    width: "58%",
    maxWidth: 260,
    height: 18,
    borderRadius: 9,
  },
  cardsGrid: {
    flexDirection: "row",
    gap: 14,
  },
  cardCol: {
    flex: 1,
    minWidth: 0,
    gap: 8,
  },
  cardImageWrap: {
    position: "relative",
    width: "100%",
    aspectRatio: 1,
    borderRadius: 16,
    overflow: "hidden",
  },
  cardImage: {
    width: "100%",
    height: "100%",
    borderRadius: 16,
  },
  heartPlaceholder: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  cardLinePrimary: {
    width: "76%",
    height: 13,
    borderRadius: 6,
    marginTop: 2,
  },
  cardLineSecondary: {
    width: "48%",
    height: 11,
    borderRadius: 5,
  },
  searchListWrap: {
    width: "100%",
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 16,
  },
  searchCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E8EAEF",
    overflow: "hidden",
  },
  searchPhotoWrap: {
    position: "relative",
    width: "100%",
    aspectRatio: 16 / 10,
  },
  searchPhoto: {
    width: "100%",
    height: "100%",
  },
  searchBody: {
    padding: 14,
    gap: 10,
  },
  searchHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  searchHeaderLeft: {
    flex: 1,
    gap: 6,
  },
  searchTitle: {
    width: "82%",
    height: 16,
    borderRadius: 6,
  },
  searchMeta: {
    width: "56%",
    height: 12,
    borderRadius: 5,
  },
  searchPriceCol: {
    alignItems: "flex-end",
    gap: 5,
  },
  searchFrom: {
    width: 34,
    height: 10,
    borderRadius: 4,
  },
  searchPrice: {
    width: 68,
    height: 17,
    borderRadius: 6,
  },
  searchProximity: {
    width: "44%",
    height: 11,
    borderRadius: 5,
  },
  searchDivider: {
    height: 1,
    backgroundColor: "#F1F3F5",
  },
  searchPills: {
    flexDirection: "row",
    gap: 6,
  },
  searchPill: {
    width: 72,
    height: 24,
    borderRadius: 999,
  },
  searchPillWide: {
    width: 96,
    height: 24,
    borderRadius: 999,
  },
  authWrap: {
    width: "100%",
    gap: 14,
    paddingTop: 8,
    paddingBottom: 16,
  },
  authField: {
    width: "100%",
    height: 52,
    borderRadius: 12,
  },
  authSocialRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 14,
    marginTop: 18,
  },
  authSocialTile: {
    width: 54,
    height: 54,
    borderRadius: 12,
  },
  detailMobileWrap: {
    width: "100%",
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  detailMobileHero: {
    width: "100%",
    height: 300,
    borderRadius: 0,
  },
  detailMobileBody: {
    paddingHorizontal: 18,
    paddingTop: 20,
    gap: 12,
  },
  detailWebWrap: {
    width: "100%",
    gap: 20,
    paddingTop: 12,
    paddingBottom: 48,
  },
  detailWebCrumb: {
    width: 180,
    height: 14,
    borderRadius: 6,
  },
  detailWebColumns: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 28,
  },
  detailWebMain: {
    flex: 1,
    minWidth: 0,
    gap: 16,
  },
  detailWebGallery: {
    flexDirection: "row",
    gap: 12,
    height: 380,
  },
  detailWebHero: {
    flex: 1,
    height: "100%",
    borderRadius: 16,
  },
  detailWebThumbs: {
    width: 168,
    gap: 12,
  },
  detailWebThumb: {
    flex: 1,
    borderRadius: 12,
  },
  detailWebSide: {
    width: 340,
    flexShrink: 0,
  },
  detailSideCard: {
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E8EAEF",
    backgroundColor: "#FFFFFF",
    gap: 14,
  },
  detailSidePrice: {
    width: "54%",
    height: 26,
    borderRadius: 8,
  },
  detailSideMeta: {
    width: "76%",
    height: 14,
    borderRadius: 6,
  },
  detailSideBtn: {
    width: "100%",
    height: 46,
    borderRadius: 12,
    marginTop: 4,
  },
  detailSideBtnSoft: {
    width: "100%",
    height: 44,
    borderRadius: 12,
  },
  detailTitle: {
    width: "72%",
    height: 24,
    borderRadius: 8,
  },
  detailSubtitle: {
    width: "46%",
    height: 15,
    borderRadius: 6,
  },
  detailChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
  },
  detailChip: {
    width: 82,
    height: 30,
    borderRadius: 999,
  },
  detailChipWide: {
    width: 112,
    height: 30,
    borderRadius: 999,
  },
  detailDivider: {
    height: 1,
    backgroundColor: "#F1F3F5",
    marginVertical: 6,
  },
  detailSection: {
    gap: 10,
    marginTop: 6,
  },
  detailSectionHead: {
    width: "42%",
    height: 18,
    borderRadius: 6,
  },
  detailBodyLine: {
    width: "96%",
    height: 13,
    borderRadius: 5,
  },
  detailBodyLineShort: {
    width: "68%",
    height: 13,
    borderRadius: 5,
  },
  profileWrap: {
    width: "100%",
    maxWidth: 720,
    gap: 20,
    paddingVertical: 12,
  },
  profileHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  profileAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  profileHeaderText: {
    flex: 1,
    gap: 8,
  },
  profileName: {
    width: "52%",
    height: 22,
    borderRadius: 7,
  },
  profileEmail: {
    width: "68%",
    height: 14,
    borderRadius: 6,
  },
  profileCampusCard: {
    width: "100%",
    height: 86,
    borderRadius: 16,
  },
  profileRows: {
    gap: 14,
  },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F3F5",
  },
  profileRowIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
  },
  profileRowText: {
    flex: 1,
    gap: 6,
  },
  profileRowTitle: {
    width: "44%",
    height: 15,
    borderRadius: 6,
  },
  profileRowSub: {
    width: "68%",
    height: 12,
    borderRadius: 5,
  },
  benefitWrap: {
    width: "100%",
    maxWidth: 1040,
    alignSelf: "center",
    gap: 20,
    paddingVertical: 12,
  },
  benefitTicket: {
    width: "100%",
    height: 210,
    borderRadius: 20,
  },
  benefitFactsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  benefitFactTile: {
    flex: 1,
    minWidth: 140,
    height: 68,
    borderRadius: 12,
  },
  formWrap: {
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
    gap: 14,
    paddingVertical: 12,
  },
  formHeading: {
    width: "56%",
    height: 26,
    borderRadius: 8,
  },
  formSubheading: {
    width: "76%",
    height: 14,
    borderRadius: 6,
  },
  formCard: {
    width: "100%",
    padding: 20,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E8EAEF",
    backgroundColor: "#FFFFFF",
    gap: 16,
    marginTop: 4,
  },
  formFieldGroup: {
    gap: 8,
  },
  formFieldLabel: {
    width: "34%",
    height: 12,
    borderRadius: 5,
  },
  formFieldInput: {
    width: "100%",
    height: 48,
    borderRadius: 12,
  },
  formPrimaryBtn: {
    width: "100%",
    height: 48,
    borderRadius: 12,
    marginTop: 4,
  },
  dashWrap: {
    width: "100%",
    gap: 20,
    paddingVertical: 8,
  },
  dashStatsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
  },
  dashStatCard: {
    flex: 1,
    minWidth: 148,
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E8EAEF",
    backgroundColor: "#FFFFFF",
    gap: 10,
  },
  dashStatLabel: {
    width: "58%",
    height: 12,
    borderRadius: 5,
  },
  dashStatValue: {
    width: "42%",
    height: 28,
    borderRadius: 8,
  },
  dashListCard: {
    width: "100%",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E8EAEF",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 18,
    paddingVertical: 6,
  },
  dashListRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 14,
  },
  dashListRowRule: {
    borderBottomWidth: 1,
    borderBottomColor: "#F1F3F5",
  },
  dashRowAvatar: {
    width: 48,
    height: 48,
    borderRadius: 12,
  },
  dashRowText: {
    flex: 1,
    minWidth: 0,
    gap: 7,
  },
  dashRowTitle: {
    width: "64%",
    height: 15,
    borderRadius: 6,
  },
  dashRowSub: {
    width: "42%",
    height: 12,
    borderRadius: 5,
  },
  dashRowPill: {
    width: 72,
    height: 28,
    borderRadius: 999,
  },
  compactRowsWrap: {
    width: "100%",
    gap: 12,
    paddingVertical: 8,
  },
  compactRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 6,
  },
  compactRowIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
  },
  compactRowCopy: {
    flex: 1,
    gap: 6,
  },
  compactRowTitle: {
    width: "58%",
    height: 14,
    borderRadius: 5,
  },
  compactRowSub: {
    width: "76%",
    height: 11,
    borderRadius: 5,
  },
});
