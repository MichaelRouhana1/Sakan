import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { SharedPhotoGallery } from '@/components/listings/detail/SharedPhotoGallery';
import { PlaceListingIntro } from '@/components/listings/detail/PlaceDetailSections';
import { elevatorStatus, placeExtras } from '@/lib/listingDetailDisplay';
import { DETAIL_SIDE_WIDTH, DETAIL_HERO_HEIGHT, DETAIL_GALLERY_GAP, DETAIL_COLUMN_GAP, DETAIL_THUMBS_WIDTH } from "@/lib/listingPhotoFrames";
import { WhatsAppInquirySheet } from "@/components/listings/detail/WhatsAppInquirySheet";
import { useWhatsAppInquiry } from "@/features/listings/useWhatsAppInquiry";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useListingAnalytics } from "@/features/analytics/useListingAnalytics";
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { LButton } from "@/components/lister/Button";
import { LText } from "@/components/lister/Typography";
import { ListingPhotoImage } from "@/components/listings/ListingPhotoImage";
import { ConnectionErrorState } from "@/components/network/ConnectionErrorState";
import { ListingDetailSkeleton } from "@/components/network/SkeletonPulse";
import { useConnectionLoadState } from "@/features/network/useConnectionLoadState";
import { CoincidentListingsSection } from "@/components/listings/CoincidentListingsSection";
import { ListingDetailAbout } from "@/components/listings/detail/ListingDetailAbout";
import {
  UtilityBillingTag,
  UtilityOtherCostsRow,
} from "@/components/listings/detail/UtilityBillingTag";
import { UtilityInfoPopover } from "@/components/listings/detail/UtilityInfoPopover";
import { resolveListingUtilityBilling } from "@/lib/rentInclusion";
import { resolveListingUtilityDetails } from "@/lib/utilityDetails";
import {
  ListingDetailAmenities,
  listingAmenityLabels,
} from "@/components/listings/detail/ListingDetailAmenities";
import { ListingDetailHouseRules } from "@/components/listings/detail/ListingDetailHouseRules";
import { ListingDetailMapSection } from "@/components/listings/detail/ListingDetailMapSection";
import { ListingDetailDiscoverySection } from "@/components/listings/detail/ListingDetailDiscoverySection";
import { useListingDetailDiscovery } from "@/components/listings/detail/useListingDetailDiscovery";
import { ListingNearbyCampuses } from "@/components/listings/detail/ListingNearbyCampuses";
import { ListingDetailRooms } from "@/components/listings/detail/ListingDetailRooms";
import { OtherPlaceUnits } from "@/components/listings/detail/OtherPlaceUnits";
import { ListingDetailUnitSpecs } from "@/components/listings/detail/ListingDetailUnitSpecs";
import { ListingAvailabilityBadge } from "@/components/listings/ListingAvailabilityBadge";
import { ListingAvailabilityControl } from "@/components/listings/ListingAvailabilityControl";
import { ListingContactCard } from "@/components/listings/detail/ListingContactCard";
import { ListingSectionNav, LISTING_SECTION_OFFSET, type ListingSection } from "./ListingSectionNav";
import { detailLabels } from "@/lib/listingDetailOwnership";
import { ReportListingDialog } from "@/components/web/ReportListingDialog";
import { Studently } from "@/constants/theme";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { openListingEdit } from "@/features/listings/edit/openListingEdit";
import { WEB_NAV_HEIGHT } from "@/constants/webLayout";
import { formatFreshUsd } from "@/lib/format";
import { scrollToListingSection } from "@/lib/scrollToListingSection";
import {
  labelAudience,
  labelElectricity,
  labelGenderRestriction,
  labelListingType,
  labelWater,
} from "@/lib/listingLabels";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import {
  hasUsableWhatsAppPhone,
  listingAllowsWhatsApp,
} from "@/lib/whatsapp";
import { useUniversities } from "@/features/universities/useUniversities";
import { nearbyCampusesForListing } from "@/lib/nearbyCampuses";
import { useListing } from "@/features/listings/useListing";
import { useNearbyListings } from "@/features/listings/useNearbyListings";
import { useRecordListingView } from "@/features/listings/useRecordListingView";
import { useRecordRecentlyViewed } from "@/features/listings/useRecentlyViewedListings";
import { useIsReported } from "@/features/reports/useReportListing";
import {
  useIsSaved,
  useToggleSaved,
} from "@/features/saved/useSavedListings";
import type { Listing, ListingPhoto, PbsaRoomType } from "@/types/listing";

type Props = {
  listingId: string;
};

const IS_WEB = Platform.OS === "web";
const SIDE_W = DETAIL_SIDE_WIDTH;
const GALLERY_H = DETAIL_HERO_HEIGHT;
const GALLERY_GAP = DETAIL_GALLERY_GAP;
const GALLERY_THUMB_COUNT = 3;
const PHOTO_FRAME = IS_WEB
  ? ({
      boxShadow:
        "0 0 0 1px rgba(18, 24, 38, 0.14), 0 4px 12px rgba(18, 24, 38, 0.12), 0 16px 36px rgba(18, 24, 38, 0.16)",
    } as object)
  : {
      borderWidth: 1,
      borderColor: "#D9E0EA",
      shadowColor: "#121826",
      shadowOpacity: 0.2,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 8 },
      elevation: 6,
    };

function listingTitle(listing: Listing): string {
  return (
    listing.title?.trim() ||
    listing.pbsaBuildingName?.trim() ||
    listing.area
  );
}

function listingPlace(listing: Listing): string {
  const area = listing.area.trim();
  const landmark = listing.landmark?.trim();
  if (landmark && landmark.toLowerCase() !== area.toLowerCase()) {
    return `${landmark}, ${area}`;
  }
  return area;
}

function resolvePhotos(
  listing: Listing,
  room: PbsaRoomType | null,
): ListingPhoto[] {
  const resolve = (photos: ListingPhoto[]) =>
    photos
      .map((p) => {
        const url = resolveMediaUrl(p.url);
        return url ? { ...p, url } : null;
      })
      .filter((p): p is ListingPhoto => Boolean(p));

  if (room?.photos?.length) return resolve(room.photos);
  if (listing.photos?.length) return resolve(listing.photos);
  const cover = resolveMediaUrl(listing.coverUrl);
  return cover ? [{ id: "cover", url: cover, sortOrder: 0 }] : [];
}

export function ListingDetailWeb({ listingId }: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const { session } = useAuthSession();
  const {
    data: listing,
    isLoading,
    isError,
    error,
    fetchStatus,
    refetch,
  } = useListing(listingId);
  useListingAnalytics(listing);
  const connection = useConnectionLoadState({
    isLoading,
    isError,
    error,
    fetchStatus,
    hasData: Boolean(listing),
    onRetry: () => refetch(),
  });
  const inquiry = useWhatsAppInquiry(listing);
  const saved = useIsSaved(listingId);
  const toggleSaved = useToggleSaved();
  const reported = useIsReported(listingId);
  const nearby = useNearbyListings(listingId, {
    enabled: Boolean(listing?.placeId),
  });
  const discovery = useListingDetailDiscovery(listingId);
  const universities = useUniversities();

  const [reportOpen, setReportOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [sidebarFixed, setSidebarFixed] = useState<{
    left: number;
    width: number;
  } | null>(null);
  const [sidebarHeight, setSidebarHeight] = useState(420);
  const sidebarAnchorRef = useRef<View>(null);

  const syncSidebarFixed = () => {
    if (!IS_WEB) return;
    const node = sidebarAnchorRef.current as unknown as {
      getBoundingClientRect?: () => DOMRect;
    } | null;
    const rect = node?.getBoundingClientRect?.();
    if (!rect || rect.width < 1) return;
    setSidebarFixed({ left: rect.left, width: rect.width });
  };

  useEffect(() => {
    if (!IS_WEB) return;
    syncSidebarFixed();
    window.addEventListener("resize", syncSidebarFixed);
    return () => window.removeEventListener("resize", syncSidebarFixed);
  }, [listingId, isLoading]);

  useEffect(() => {
    if (!linkCopied) return;
    const t = setTimeout(() => setLinkCopied(false), 2000);
    return () => clearTimeout(t);
  }, [linkCopied]);

  useRecordListingView(
    listingId,
    Boolean(listing) && !isError && !connection.isOffline,
  );
  useRecordRecentlyViewed(listingId, Boolean(listing) && !isError);

  const currentPhotos = useMemo(
    () => (listing ? resolvePhotos(listing, null) : []),
    [listing],
  );

  useEffect(() => {
    setActivePhotoIndex(0);
  }, [listingId]);

  const backToFindBar = (
    <View style={styles.topbar}>
      <View style={styles.crumbs}>
        <Pressable
          onPress={() => router.push("/search" as never)}
          accessibilityRole="link"
          accessibilityLabel="Back to Find"
          style={styles.crumb}
        >
          {({ hovered }) => (
            <>
              <Ionicons
                name="arrow-back"
                size={designSize(15)}
                color={Studently.color.primary}
              />
              <LText
                variant="caption"
                style={[styles.crumbText, hovered && styles.linkHover]}
              >
                Find
              </LText>
            </>
          )}
        </Pressable>
      </View>
    </View>
  );

  if (connection.phase === "skeleton") {
    return (
      <View style={styles.page}>
        {backToFindBar}
        <ListingDetailSkeleton variant="web" />
      </View>
    );
  }

  if (
    connection.phase === "offline_error" ||
    connection.phase === "server_error"
  ) {
    return (
      <View style={styles.page}>
        {backToFindBar}
        <ConnectionErrorState
          variant={connection.phase === "offline_error" ? "offline" : "server_error"}
          onAction={() => void connection.handleRetry()}
        />
      </View>
    );
  }

  if (connection.phase === "client_error" || !listing) {
    return (
      <View style={styles.center}>
        <LText variant="title">Listing not found</LText>
        <LButton
          label="Back to Find"
          variant="secondary"
          onPress={() => router.replace("/search" as never)}
          style={{ marginTop: 16 }}
        />
      </View>
    );
  }

  const isPbsa =
    listing.isPbsa || listing.listingType === "pbsa_building";
  const hasRooms = Boolean(listing.pbsaRoomTypes?.length);
  const displayPrice =
    hasRooms && listing.pbsaRoomTypes
      ? Math.min(
          listing.monthlyRentUsd,
          ...listing.pbsaRoomTypes.map((r: { monthlyRentUsd: number }) => r.monthlyRentUsd),
        )
      : listing.monthlyRentUsd;
  const posterPhone = listing.whatsappNumber || null;
  const canContact =
    listingAllowsWhatsApp(listing.availability) &&
    hasUsableWhatsAppPhone(posterPhone);
  const callPhone = listing.contactPhone ?? null;
  const canCall = Boolean(
    callPhone && callPhone.replace(/\D/g, "").length >= 8,
  );
  const title = listingTitle(listing);
  const description = listing.description?.trim() ?? "";
  const hasRules = Boolean(
    listing.cancellationPolicy?.trim() ||
      listing.houseRules?.some((rule) => rule.trim()),
  );
  const hasAmenities = listingAmenityLabels(listing).length > 0;
  const hasNearbyCampuses =
    nearbyCampusesForListing(listing, universities.data ?? []).length > 0;
  const hasPin = listing.lat != null && listing.lng != null;
  const siblings = nearby.data ?? [];
  const multiUnit = listing.placeContext?.isMultiUnit === true;
  const hasPlace = placeExtras(listing).visible;
  const hasOtherUnits = !multiUnit && siblings.length > 0;
  const sections: ListingSection[] = [
    { id: "listing-utilities", label: "Utilities" },
    { id: "listing-unit", label: hasRooms ? "Room types" : "The unit" },
  ];
  if (description) sections.push({ id: "listing-about", label: "About" });
  if (hasPlace) sections.push({ id: "listing-place", label: detailLabels(listing).placeTitle });
  if (hasAmenities) sections.push({ id: "listing-amenities", label: "Amenities" });
  if (hasRules) sections.push({ id: "listing-rules", label: "House rules" });
  if (hasNearbyCampuses) sections.push({ id: "listing-campus", label: "Near campus" });
  if (multiUnit) sections.push({ id: "listing-other-units", label: "Other units" });
  if (hasPin) sections.push({ id: "listing-map", label: "Map" });
  if (hasOtherUnits) sections.push({ id: "listing-other-units", label: "Other units" });
  if (discovery.visible) {
    sections.push({ id: "listing-similar", label: discovery.hasSimilar ? "Similar" : "Recent" });
  }

  const elec =
    listing.infrastructure?.electricity.status ?? listing.electricity;
  const water = listing.infrastructure?.water.status ?? listing.water;
  const utilityBilling = resolveListingUtilityBilling(listing);
  const utilityDetails = resolveListingUtilityDetails(listing);

  const openPhoto = (index: number) => {
    setActivePhotoIndex(index);
    setLightboxOpen(true);
  };

  const shareLink = async () => {
    const url = IS_WEB
      ? window.location.href
      : `https://studently.app/listing/${listing.id}`;
    try {
      if (IS_WEB) {
        await Clipboard.setStringAsync(url);
        setLinkCopied(true);
      } else {
        await Share.share({ message: `${title}\n${url}`, url });
      }
    } catch {
      /* dismissed */
    }
  };



  const jumpToMap = () => {
    if (!IS_WEB) return;
    scrollToListingSection("listing-map");
  };

  const wifiScan = listing.infrastructure?.internet.hasFiber
    ? `Fiber${
        listing.infrastructure.internet.speedMbps
          ? ` ${listing.infrastructure.internet.speedMbps} Mbps`
          : ""
      }`
    : listing.wifiIncluded
      ? "Wi‑Fi included"
      : "Ask about Wi‑Fi";

  const facts = [
    {
      icon: "home-outline" as const,
      label: "Type",
      value: labelListingType(listing.listingType),
    },
    {
      icon: "people-outline" as const,
      label: "Who it's for",
      value:
        listing.genderRestriction !== "anyone"
          ? `${labelAudience(listing.targetAudience)} · ${labelGenderRestriction(listing.genderRestriction)}`
          : labelAudience(listing.targetAudience),
    },
    {
      icon: "flash-outline" as const,
      label: "Power",
      value: labelElectricity(elec),
    },
    {
      icon: "water-outline" as const,
      label: "Water",
      value: labelWater(water),
    },
    {
      icon: "wifi-outline" as const,
      label: "Wi‑Fi",
      value: wifiScan,
    },
  ];

  const thumbs = currentPhotos.slice(1, 1 + GALLERY_THUMB_COUNT);
  const extraCount = Math.max(0, currentPhotos.length - (1 + GALLERY_THUMB_COUNT));

  return (
    <View style={styles.page}>
      <View style={styles.topbar}>
        <View style={styles.crumbs}>
          <Pressable
            onPress={() => router.push("/search" as never)}
            accessibilityRole="link"
            accessibilityLabel="Back to Find"
            style={styles.crumb}
          >
            {({ hovered }) => (
              <>
                <Ionicons
                  name="arrow-back"
                  size={designSize(15)}
                  color={Studently.color.primary}
                />
                <LText
                  variant="caption"
                  style={[styles.crumbText, hovered && styles.linkHover]}
                >
                  Find
                </LText>
              </>
            )}
          </Pressable>
          <Ionicons
            name="chevron-forward"
            size={designSize(13)}
            color={Studently.color.inkFaint}
          />
          <LText variant="caption" tone="muted" style={styles.crumbCurrent}>
            {listing.area}
          </LText>
          <Ionicons
            name="chevron-forward"
            size={designSize(13)}
            color={Studently.color.inkFaint}
          />
          <LText
            variant="caption"
            tone="muted"
            style={styles.crumbCurrent}
            numberOfLines={1}
          >
            {title}
          </LText>
        </View>
      </View>

      <View style={styles.columns}>
        <View style={styles.mainCol}>
          <View style={styles.gallery}>
            <View style={styles.galleryMain}>
              <Pressable
                onPress={() => currentPhotos[0] && openPhoto(activePhotoIndex)}
                accessibilityRole="button"
                accessibilityLabel="Open photos"
                style={styles.galleryOpen}
              >
                <View style={styles.galleryMainClip}>
                  <ListingPhotoImage
                    uri={
                      currentPhotos[activePhotoIndex]?.url ||
                      currentPhotos[0]?.url ||
                      null
                    }
                    testID="detail-hero-image"
                    style={styles.galleryMainImg}
                    contentFit="cover"
                  />
                </View>
              </Pressable>
              {currentPhotos[activePhotoIndex]?.caption?.trim() ? <View pointerEvents="none" style={{ position: "absolute", left: 14, right: 14, bottom: 48, alignItems: "flex-start" }}><LText testID="gallery-caption" style={{ color: "white", backgroundColor: "#121826BB", paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 }}>{currentPhotos[activePhotoIndex].caption?.trim()}</LText></View> : null}
              {currentPhotos.length > 1 ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Previous photo"
                    onPress={() => {
                      setActivePhotoIndex((i) =>
                        i > 0 ? i - 1 : currentPhotos.length - 1,
                      );
                    }}
                    style={[styles.galleryArrow, styles.galleryArrowLeft]}
                  >
                    <Ionicons
                      name="chevron-back"
                      size={designSize(18)}
                      color={Studently.color.ink}
                    />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Next photo"
                    onPress={() => {
                      setActivePhotoIndex((i) =>
                        i < currentPhotos.length - 1 ? i + 1 : 0,
                      );
                    }}
                    style={[styles.galleryArrow, styles.galleryArrowRight]}
                  >
                    <Ionicons
                      name="chevron-forward"
                      size={designSize(18)}
                      color={Studently.color.ink}
                    />
                  </Pressable>
                  <View style={styles.galleryCount}>
                    <Ionicons name="images-outline" size={designSize(13)} color="#fff" />
                    <LText variant="caption" style={styles.galleryCountText}>
                      {activePhotoIndex + 1} / {currentPhotos.length}
                    </LText>
                  </View>
                </>
              ) : null}
            </View>

            {thumbs.length > 0 ? (
              <View style={styles.galleryThumbs}>
                {thumbs.map((photo, i) => {
                  const index = i + 1;
                  const isLast = i === thumbs.length - 1 && extraCount > 0;
                  return (
                    <Pressable
                      key={photo.id}
                      onPress={() => openPhoto(index)}
                      accessibilityRole="button"
                      accessibilityLabel={
                        isLast
                          ? `Open remaining ${extraCount + 1} photos`
                          : `Open photo ${index + 1}`
                      }
                      style={styles.galleryThumb}
                    >
                      <View style={styles.galleryThumbClip}>
                        <ListingPhotoImage
                          uri={photo.url}
                          style={styles.galleryThumbImg}
                          contentFit="cover"
                        />
                        {isLast ? (
                          <View style={styles.galleryMore}>
                            <LText
                              variant="subtitle"
                              style={styles.galleryMoreText}
                            >
                              +{extraCount + 1}
                            </LText>
                          </View>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>

          {!multiUnit ? <SharedPhotoGallery listing={listing}/> : null}
          <View style={styles.headerRow}>
            <View style={styles.headerCopy}>
              <LText
                variant="display"
                accessibilityRole="header"
                style={styles.title}
              >
                {title}
              </LText>
              <LText variant="body" tone="muted">
                {listingPlace(listing)}
              </LText>
              <ListingAvailabilityBadge availability={listing.availability} />
              {session?.userId === listing.posterId &&
              listing.status === "active" ? (
                <ListingAvailabilityControl
                  listingId={listing.id}
                  availability={listing.availability}
                />
              ) : null}
              {session?.userId === listing.posterId &&
              listing.status === "active" ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Edit listing"
                  onPress={() => openListingEdit(router, listing.id)}
                  style={styles.editLink}
                >
                  <LText variant="caption" tone="primary" style={styles.editLinkText}>
                    Edit listing
                  </LText>
                </Pressable>
              ) : null}
            </View>
          </View>

          <View style={styles.facts}>
            {facts.map((f, i) => (
              <View
                key={f.label}
                style={[styles.fact, i === facts.length - 1 && styles.factLast]}
              >
                <View style={styles.factLabelRow}>
                  <Ionicons name={f.icon} size={designSize(13)} color={Studently.color.inkFaint} />
                  <LText variant="label" tone="muted" style={styles.factLabel}>
                    {f.label}
                  </LText>
                </View>
                <View style={styles.factValueRow}>
                  <LText variant="body" style={styles.factValue} numberOfLines={2}>
                    {f.value}
                  </LText>
                </View>
              </View>
            ))}
          </View>

          <ListingSectionNav key={`sections-${listing.id}`} sections={sections} />

          <View nativeID="listing-utilities" testID="listing-utilities" style={[styles.section, styles.anchor]}>
            <View style={styles.sectionHead}>
              <LText variant="title" style={styles.sectionTitle}>
                Utilities on this listing
              </LText>
              <View style={styles.sectionRule} />
            </View>
            <View style={styles.utilGrid}>
              <View style={[styles.utilCol, styles.utilColFirst]}>
                <View style={styles.utilLabelRow}>
                  <Ionicons
                    name="flash-outline"
                    size={designSize(20)}
                    color={Studently.color.warning}
                  />
                  <LText variant="label" tone="muted">
                    Electricity
                  </LText>
                  <UtilityInfoPopover
                    title="Electricity details"
                    items={utilityDetails.electricity}
                    testID="utility-info-electricity"
                  />
                </View>
                <LText variant="subtitle">{labelElectricity(elec)}</LText>
                <UtilityBillingTag
                  status={utilityBilling.generator ? "included" : "separate"}
                  context="Generator fee"
                  testID="rent-inclusion-generator"
                />
              </View>
              <View style={styles.utilRule} />
              <View style={styles.utilCol}>
                <View style={styles.utilLabelRow}>
                  <Ionicons name="water-outline" size={designSize(20)} color="#0284C7" />
                  <LText variant="label" tone="muted">
                    Water
                  </LText>
                  <UtilityInfoPopover
                    title="Water details"
                    items={utilityDetails.water}
                    testID="utility-info-water"
                  />
                </View>
                <LText variant="subtitle">{labelWater(water)}</LText>
                <UtilityBillingTag
                  status={utilityBilling.water ? "included" : "separate"}
                  context="Water bill"
                  testID="rent-inclusion-water"
                />
              </View>
              <View style={styles.utilRule} />
              <View style={styles.utilCol}>
                <View style={styles.utilLabelRow}>
                  <Ionicons name="wifi-outline" size={designSize(20)} color="#0F766E" />
                  <LText variant="label" tone="muted">
                    Internet
                  </LText>
                  <UtilityInfoPopover
                    title="Internet details"
                    items={utilityDetails.internet}
                    testID="utility-info-internet"
                  />
                </View>
                <LText variant="subtitle">{utilityBilling.internet.label}</LText>
                <UtilityBillingTag
                  status={utilityBilling.internet.billing}
                  context="Wi-Fi"
                  testID="rent-inclusion-wifi"
                />
              </View>
              <View style={styles.utilRule} />
              <View style={[styles.utilCol, styles.utilColLast]} testID="listing-elevator">
                <View style={styles.utilLabelRow}>
                  <Ionicons name="swap-vertical-outline" size={designSize(20)} color={Studently.color.primary} />
                  <LText variant="label" tone="muted">Elevator</LText>
                </View>
                <LText variant="subtitle">{elevatorStatus(listing)}</LText>
              </View>
            </View>
            <UtilityOtherCostsRow
              items={utilityBilling.otherCosts}
              variant="web"
            />
          </View>

          {hasRooms ? (
            <View nativeID="listing-unit" style={[styles.anchor, styles.stackRoomy]}>
              <ListingDetailRooms
                onWhatsApp={inquiry.open}
                listing={listing}
                posterPhone={posterPhone}
                variant="web"
              />
            </View>
          ) : (
            <View nativeID="listing-unit" style={[styles.anchor, styles.stackRoomy]}>
              <ListingDetailUnitSpecs listing={listing} variant="web" />
            </View>
          )}

          {description ? (
            <View nativeID="listing-about" style={[styles.anchor, styles.stackRoomy]}>
              <ListingDetailAbout description={description} variant="web" />
            </View>
          ) : null}

          {hasPlace ? (
            <PlaceListingIntro key={listing.id} listing={listing} />
          ) : null}

          {hasAmenities ? (
            <View nativeID="listing-amenities" style={[styles.anchor, styles.stackRoomy]}>
              <ListingDetailAmenities listing={listing} variant="web" />
            </View>
          ) : null}

          {hasRules ? (
            <View nativeID="listing-rules" style={[styles.anchor, styles.stackRoomy]}>
              <ListingDetailHouseRules
                houseRules={listing.houseRules}
                cancellationPolicy={listing.cancellationPolicy}
                variant="web"
              />
            </View>
          ) : null}

          {hasNearbyCampuses ? (
            <View nativeID="listing-campus" style={[styles.anchor, styles.stackRoomy]}>
              <ListingNearbyCampuses
                listing={listing}
                onViewMap={hasPin ? jumpToMap : undefined}
              />
            </View>
          ) : null}

          {multiUnit ? (
            <View nativeID="listing-other-units" collapsable={false} style={[styles.anchor, styles.stackRoomy]}>
              <OtherPlaceUnits
                key={listing.id}
                listing={listing}
                siblings={siblings}
                loading={nearby.isLoading}
                error={nearby.isError}
                onRetry={() => { void nearby.refetch(); }}
              />
            </View>
          ) : null}

          {hasPin ? (
            <View nativeID="listing-map" style={[styles.anchor, styles.stackRoomy]}>
              <ListingDetailMapSection listing={listing} variant="web" />
            </View>
          ) : null}

          {hasOtherUnits ? (
            <View nativeID="listing-other-units" style={[styles.anchor, styles.stackRoomy]}>
              <CoincidentListingsSection listings={siblings} />
            </View>
          ) : null}

          {discovery.visible ? (
            <View nativeID="listing-similar" style={[styles.anchor, styles.stackRoomy]}>
              <ListingDetailDiscoverySection listingId={listing.id} variant="web" />
            </View>
          ) : null}
        </View>

        <View
          ref={sidebarAnchorRef}
          collapsable={false}
          onLayout={() => syncSidebarFixed()}
          style={[styles.sideCol, { minHeight: sidebarHeight }]}
        >
          <View
            onLayout={(e: LayoutChangeEvent) => {
              const h = Math.ceil(e.nativeEvent.layout.height);
              if (h > 0 && h !== sidebarHeight) setSidebarHeight(h);
              syncSidebarFixed();
            }}
            style={[
              styles.sideSticky,
              IS_WEB && sidebarFixed
                ? ({
                    position: "fixed",
                    top: designSize(WEB_NAV_HEIGHT + 24),
                    left: sidebarFixed.left,
                    width: sidebarFixed.width,
                    zIndex: 40,
                  } as object)
                : null,
            ]}
          >
            <ListingContactCard
              listing={listing}
              title={title}
              price={formatFreshUsd(displayPrice)}
              priceLabel={isPbsa || hasRooms ? "From" : "Monthly rent"}
              saved={Boolean(saved.data)}
              linkCopied={linkCopied}
              canContact={canContact}
              canCall={canCall}
              onSave={() => toggleSaved.mutate(listing)}
              onShare={() => void shareLink()}
              onWhatsApp={inquiry.open}
              onCall={() => void Linking.openURL(`tel:${callPhone}`).catch(() => {})}
              reported={Boolean(reported.data)}
              onReport={() => setReportOpen(true)}
              canReport={session?.role !== "poster"}
            />
          </View>
        </View>
      </View>

      <Modal visible={lightboxOpen} transparent animationType="fade">
        <View style={styles.lightbox}>
          <Pressable
            onPress={() => setLightboxOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Close photos"
            style={styles.lightboxClose}
          >
            <Ionicons name="close" size={designSize(26)} color="#fff" />
          </Pressable>
          {currentPhotos[activePhotoIndex] ? (
            <ListingPhotoImage
              uri={currentPhotos[activePhotoIndex].url}
              style={styles.lightboxImg}
              contentFit="contain"
            />
          ) : null}
          {currentPhotos[activePhotoIndex]?.caption?.trim() ? <LText testID="lightbox-caption" style={{ color: "white", paddingHorizontal: 20, paddingTop: 8, textAlign: "center" }}>{currentPhotos[activePhotoIndex].caption?.trim()}</LText> : null}
          <View style={styles.lightboxNav}>
            <Pressable
              disabled={activePhotoIndex === 0}
              onPress={() => setActivePhotoIndex((i) => Math.max(0, i - 1))}
              style={[
                styles.lightboxNavBtn,
                activePhotoIndex === 0 && { opacity: 0.3 },
              ]}
            >
              <Ionicons name="chevron-back" size={designSize(22)} color="#fff" />
            </Pressable>
            <LText variant="caption" style={{ color: "#fff" }}>
              {activePhotoIndex + 1} / {currentPhotos.length}
            </LText>
            <Pressable
              disabled={activePhotoIndex === currentPhotos.length - 1}
              onPress={() =>
                setActivePhotoIndex((i) =>
                  Math.min(currentPhotos.length - 1, i + 1),
                )
              }
              style={[
                styles.lightboxNavBtn,
                activePhotoIndex === currentPhotos.length - 1 && {
                  opacity: 0.3,
                },
              ]}
            >
              <Ionicons name="chevron-forward" size={designSize(22)} color="#fff" />
            </Pressable>
          </View>
        </View>
      </Modal>

      <WhatsAppInquirySheet inquiry={inquiry} />

      <ReportListingDialog
        listingId={listing.id}
        listingTitle={title}
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
      />
    </View>
  );
}

const baseStyles = StyleSheet.create({
  page: {
    width: "100%",
    alignSelf: "stretch",
    gap: 10,
    paddingBottom: 48,
    overflow: "visible",
    marginTop: -16,
  },
  center: {
    minHeight: 320,
    alignItems: "center",
    justifyContent: "center",
  },
  topbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  crumbs: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flexShrink: 1,
    minWidth: 0,
  },
  crumb: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 2,
    paddingHorizontal: 2,
    ...(IS_WEB ? ({ cursor: "pointer" } as object) : null),
  },
  crumbText: {
    color: Studently.color.primary,
    fontFamily: Studently.type.bodySemi,
  },
  crumbCurrent: {
    fontFamily: Studently.type.bodyMedium,
    flexShrink: 1,
  },
  linkHover: {
    textDecorationLine: "underline",
    textDecorationColor: Studently.color.primary,
  },
  columns: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: DETAIL_COLUMN_GAP,
    width: "100%",
  },
  mainCol: {
    flex: 1,
    minWidth: 0,
    gap: 28,
  },
  sideCol: {
    width: SIDE_W,
    flexShrink: 0,
  },

  gallery: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: GALLERY_GAP,
    height: GALLERY_H,
    width: "100%",
  },
  galleryMain: {
    flex: 1,
    minWidth: 0,
    borderRadius: Studently.radius.lg,
    backgroundColor: Studently.color.bgWash,
    ...PHOTO_FRAME,
  },
  galleryOpen: {
    ...StyleSheet.absoluteFill,
    ...(IS_WEB ? ({ cursor: "pointer" } as object) : null),
  },
  galleryMainClip: {
    ...StyleSheet.absoluteFill,
    borderRadius: Studently.radius.lg,
    overflow: "hidden",
  },
  galleryMainImg: {
    width: "100%",
    height: "100%",
  },
  galleryEmpty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  galleryArrow: {
    position: "absolute",
    top: "50%",
    marginTop: -20,
    zIndex: 1,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center",
    justifyContent: "center",
    ...(IS_WEB
      ? ({
          cursor: "pointer",
          boxShadow:
            "0 1px 2px rgba(18, 24, 38, 0.22), 0 6px 16px rgba(18, 24, 38, 0.28)",
        } as object)
      : {
          shadowColor: "#121826",
          shadowOpacity: 0.28,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 3 },
          elevation: 4,
        }),
  },
  galleryArrowLeft: { left: 14 },
  galleryArrowRight: { right: 14 },
  galleryCount: {
    position: "absolute",
    right: 14,
    bottom: 14,
    zIndex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Studently.radius.pill,
    backgroundColor: "rgba(18, 24, 38, 0.72)",
  },
  galleryCountText: {
    color: "#fff",
    fontFamily: Studently.type.bodySemi,
  },
  galleryThumbs: {
    width: DETAIL_THUMBS_WIDTH,
    flexShrink: 0,
    gap: GALLERY_GAP,
  },
  galleryThumb: {
    flex: 1,
    minHeight: 0,
    borderRadius: Studently.radius.md,
    backgroundColor: Studently.color.bgWash,
    overflow: "hidden",
    ...PHOTO_FRAME,
    ...(IS_WEB ? ({ cursor: "pointer" } as object) : null),
  },
  galleryThumbClip: {
    ...StyleSheet.absoluteFill,
    borderRadius: Studently.radius.md,
    overflow: "hidden",
  },
  galleryThumbImg: {
    width: "100%",
    height: "100%",
  },
  galleryMore: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(18, 24, 38, 0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  galleryMoreText: {
    color: "#fff",
    fontFamily: Studently.type.bodyBold,
  },

  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 24,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  editLink: {
    alignSelf: "flex-start",
    marginTop: 4,
    cursor: "pointer",
  },
  editLinkText: {
    textDecorationLine: "underline",
  },
  title: {
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: -0.7,
  },

  facts: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#E2E8F0",
  },
  fact: {
    flexGrow: 1,
    flexBasis: "18%",
    minWidth: 140,
    gap: 6,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRightWidth: 1,
    borderRightColor: "#E2E8F0",
  },
  factLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  factLabel: {
    fontSize: 11,
    letterSpacing: 0.8,
  },
  factValue: {
    flex: 1,
    minWidth: 0,
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    lineHeight: 21,
    color: Studently.color.ink,
  },
  factValueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  factLast: {
    borderRightWidth: 0,
  },

  section: {
    gap: 14,
  },
  stackRoomy: {
    borderTopWidth: 3,
    borderTopColor: "#D0D7E1",
    paddingTop: 24,
    marginTop: 16,
  },
  anchor: {
    borderRadius: Studently.radius.lg,
    ...(IS_WEB
      ? ({ scrollMarginTop: LISTING_SECTION_OFFSET } as object)
      : null),
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: 24,
  },
  sectionTitle: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.3,
  },
  sectionRule: {
    flex: 1,
    height: 1,
    backgroundColor: "#E2E8F0",
  },
  utilGrid: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  utilCol: {
    flex: 1,
    gap: 6,
    minWidth: 0,
    paddingVertical: 4,
    paddingHorizontal: 20,
  },
  utilLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 22,
  },
  utilColFirst: {
    paddingLeft: 24,
  },
  utilColLast: {
    paddingRight: 24,
  },
  utilRule: {
    width: 2,
    alignSelf: "stretch",
    backgroundColor: "#D0D7E1",
    ...(IS_WEB ? ({ width: "2px" } as object) : null),
  },

  sideSticky: {
    width: "100%",
  },

  lightbox: {
    flex: 1,
    backgroundColor: "rgba(18, 24, 38, 0.92)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  lightboxClose: {
    position: "absolute",
    top: 24,
    right: 24,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    ...(IS_WEB ? ({ cursor: "pointer" } as object) : null),
  },
  lightboxImg: {
    width: "100%",
    maxWidth: 1100,
    height: "78%",
  },
  lightboxNav: {
    flexDirection: "row",
    alignItems: "center",
    gap: 24,
    marginTop: 16,
  },
  lightboxNavBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    ...(IS_WEB ? ({ cursor: "pointer" } as object) : null),
  },
});
