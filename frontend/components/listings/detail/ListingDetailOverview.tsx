import { useState } from "react";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, View } from "react-native";
import { LText } from "@/components/lister/Typography";
import { ListingAvailabilityBadge } from "@/components/listings/ListingAvailabilityBadge";
import { ListingListRatingDisplay } from "@/components/listings/ListingRatingBadge";
import { ListingMoneyStack } from "@/components/listings/detail/ListingMoneyStack";
import {
  UtilityBillingTag,
  UtilityOtherCostsRow,
} from "@/components/listings/detail/UtilityBillingTag";
import {
  MobileUtilityDetailsPanel,
  MobileUtilityInfoButton,
} from "@/components/listings/detail/UtilityInfoPopover";
import { UtilityBadges } from "@/components/listings/UtilityBadges";
import { Studently } from "@/constants/theme";
import { formatFreshUsd } from "@/lib/format";
import { formatDistanceMeters } from "@/lib/formatDistance";
import {
  labelElectricity,
  labelGenderRestriction,
  labelWater,
} from "@/lib/listingLabels";
import { resolveListingUtilityBilling } from "@/lib/rentInclusion";
import { resolveListingUtilityDetails } from "@/lib/utilityDetails";
import { rentPriceType } from "@/lib/rentPriceType";
import { elevatorStatus } from "@/lib/listingDetailDisplay";
import type { Listing } from "@/types/listing";

type Props = {
  listing: Listing;
  onViewMap?: () => void;
};

export function ListingDetailOverview({ listing, onViewMap }: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const title =
    listing.title?.trim() ||
    listing.pbsaBuildingName?.trim() ||
    listing.area;
  const hasPin = listing.lat != null && listing.lng != null;
  const distance = formatDistanceMeters(
    listing.distanceMeters,
    listing.nearestCampusName,
  );
  const rating = listing.rating;
  const reviewCount = listing.reviewCount ?? 0;
  const elec = listing.infrastructure?.electricity.status ?? listing.electricity;
  const water = listing.infrastructure?.water.status ?? listing.water;
  const utilityBilling = resolveListingUtilityBilling(listing);
  const utilityDetails = resolveListingUtilityDetails(listing);
  const [openDetail, setOpenDetail] = useState<"electricity" | "water" | "internet" | null>(null);
  const toggleDetail = (key: "electricity" | "water" | "internet") =>
    setOpenDetail((cur) => (cur === key ? null : key));

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <View style={styles.titleCol}>
          <LText variant="display" style={styles.title}>
            {title}
          </LText>
          <LText variant="caption" tone="muted" style={styles.address}>
            {listing.landmark
              ? `${listing.landmark}, ${listing.area}`
              : listing.area}
          </LText>
          <ListingAvailabilityBadge availability={listing.availability} />
        </View>
        <View style={styles.priceCol}>
          <LText variant="caption" tone="muted">
            {listing.placeContext?.isMultiUnit ? 'Rent' : 'From'}
          </LText>
          <LText variant="display" style={[rentPriceType, styles.price]}>
            {formatFreshUsd(listing.monthlyRentUsd)}
          </LText>
          <LText variant="caption" tone="muted">
            {listing.placeContext?.isMultiUnit ? `per ${listing.unitType === 'shared_bed' ? 'bed' : listing.unitType === 'private_room' ? 'room' : 'apartment'} / month` : 'per month'}
          </LText>
          <ListingMoneyStack listing={listing} align="end" />
        </View>
      </View>

      {reviewCount >= 1 && rating != null && Number.isFinite(rating) ? (
        <View style={styles.ratingRow}>
          <ListingListRatingDisplay rating={rating} reviewCount={reviewCount} />
        </View>
      ) : null}

      {distance || hasPin ? (
        <View style={styles.distanceRow}>
          <Ionicons name="location" size={designSize(20)} color={Studently.color.primary} />
          <View style={{ flex: 1 }}>
            {distance ? (
              <LText variant="subtitle" style={styles.distanceText}>
                {distance}
              </LText>
            ) : (
              <LText variant="caption" tone="muted">
                Pin on map
              </LText>
            )}
          </View>
          {hasPin && onViewMap ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="View map"
              onPress={onViewMap}
            >
              <LText variant="caption" style={styles.viewMap}>
                View map
              </LText>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={styles.chipWrap}>
        {listing.targetAudience === "students_only" ? (
          <View style={[styles.chip, styles.chipAccent]}>
            <Ionicons name="school-outline" size={designSize(13)} color={Studently.color.ink} />
            <LText variant="caption" style={styles.chipText}>
              Students only
            </LText>
          </View>
        ) : null}
        {listing.genderRestriction !== "anyone" ? (
          <View style={styles.chip}>
            <LText variant="caption" style={styles.chipText}>
              {labelGenderRestriction(listing.genderRestriction)}
            </LText>
          </View>
        ) : null}
        {listing.nearestCampusName ? (
          <View style={styles.chip}>
            <Ionicons name="school" size={designSize(13)} color={Studently.color.primary} />
            <LText variant="caption" style={styles.chipText} numberOfLines={1}>
              {listing.nearestCampusName}
              {listing.distanceMeters != null
                ? ` · ${
                    listing.distanceMeters < 1000
                      ? `${Math.round(listing.distanceMeters)} m`
                      : `${(listing.distanceMeters / 1000).toFixed(1)} km`
                  }`
                : ""}
            </LText>
          </View>
        ) : null}
      </View>
      <UtilityBadges listing={listing} variant="detail" />

      <View testID="listing-utilities" style={styles.infra}>
        <View style={styles.infraHead}>
          <Ionicons
            name="shield-checkmark-outline"
            size={designSize(18)}
            color={Studently.color.primary}
          />
          <LText variant="subtitle">Utilities on this listing</LText>
        </View>
        <View style={styles.infraGrid}>
          <View style={styles.infraBox}>
            <Ionicons name="flash-outline" size={designSize(18)} color={Studently.color.warning} />
            <View style={styles.infraBody}>
              <View style={styles.infraLabelRow}>
                <LText variant="caption" tone="muted">
                  Electricity
                </LText>
                <MobileUtilityInfoButton
                  title="Electricity details"
                  hasDetails={utilityDetails.electricity.length > 0}
                  open={openDetail === "electricity"}
                  onToggle={() => toggleDetail("electricity")}
                  testID="utility-info-electricity"
                />
              </View>
              <LText variant="subtitle">{labelElectricity(elec)}</LText>
              <UtilityBillingTag
                status={utilityBilling.generator ? "included" : "separate"}
                context="Generator fee"
                testID="rent-inclusion-generator"
              />
              <MobileUtilityDetailsPanel
                items={utilityDetails.electricity}
                open={openDetail === "electricity"}
                testID="utility-info-electricity-popover"
              />
            </View>
          </View>
          <View style={styles.infraBox}>
            <Ionicons name="water-outline" size={designSize(18)} color="#0284C7" />
            <View style={styles.infraBody}>
              <View style={styles.infraLabelRow}>
                <LText variant="caption" tone="muted">
                  Water
                </LText>
                <MobileUtilityInfoButton
                  title="Water details"
                  hasDetails={utilityDetails.water.length > 0}
                  open={openDetail === "water"}
                  onToggle={() => toggleDetail("water")}
                  testID="utility-info-water"
                />
              </View>
              <LText variant="subtitle">{labelWater(water)}</LText>
              <UtilityBillingTag
                status={utilityBilling.water ? "included" : "separate"}
                context="Water bill"
                testID="rent-inclusion-water"
              />
              <MobileUtilityDetailsPanel
                items={utilityDetails.water}
                open={openDetail === "water"}
                testID="utility-info-water-popover"
              />
            </View>
          </View>
          <View style={styles.infraBox}>
            <Ionicons name="wifi-outline" size={designSize(18)} color="#16A34A" />
            <View style={styles.infraBody}>
              <View style={styles.infraLabelRow}>
                <LText variant="caption" tone="muted">
                  Internet
                </LText>
                <MobileUtilityInfoButton
                  title="Internet details"
                  hasDetails={utilityDetails.internet.length > 0}
                  open={openDetail === "internet"}
                  onToggle={() => toggleDetail("internet")}
                  testID="utility-info-internet"
                />
              </View>
              <LText variant="subtitle">{utilityBilling.internet.label}</LText>
              <UtilityBillingTag
                status={utilityBilling.internet.billing}
                context="Wi-Fi"
                testID="rent-inclusion-wifi"
              />
              <MobileUtilityDetailsPanel
                items={utilityDetails.internet}
                open={openDetail === "internet"}
                testID="utility-info-internet-popover"
              />
            </View>
          </View>
          <View style={styles.infraBox} testID="listing-elevator">
            <Ionicons name="swap-vertical-outline" size={designSize(18)} color={Studently.color.primary} />
            <View style={styles.infraBody}>
              <LText variant="caption" tone="muted">Elevator</LText>
              <LText variant="subtitle">{elevatorStatus(listing)}</LText>
            </View>
          </View>
          <UtilityOtherCostsRow
            items={utilityBilling.otherCosts}
            variant="mobile"
          />
        </View>
      </View>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  card: {
    backgroundColor: Studently.color.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    marginTop: -24,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 16,
    gap: 12,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  titleCol: { flex: 1, gap: 4 },
  title: { fontSize: 22, lineHeight: 28 },
  address: { fontSize: 13 },
  priceCol: { alignItems: "flex-end", minWidth: 112, gap: 4 },
  price: { fontSize: 22, lineHeight: 26 },
  ratingRow: { paddingTop: 2 },
  distanceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  distanceText: { fontSize: 14 },
  viewMap: {
    color: Studently.color.primary,
    fontFamily: Studently.type.bodySemi,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: Studently.color.surfaceMuted,
    borderWidth: 1,
    borderColor: Studently.color.border,
  },
  chipAccent: {
    backgroundColor: Studently.color.brassSoft,
    borderColor: Studently.color.borderStrong,
  },
  chipText: {
    fontFamily: Studently.type.bodySemi,
    color: Studently.color.ink,
  },
  infra: {
    gap: 10,
    paddingTop: 4,
  },
  infraHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  infraGrid: { gap: 8 },
  infraBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 12,
    borderRadius: Studently.radius.md,
    backgroundColor: Studently.color.surfaceMuted,
    borderWidth: 1,
    borderColor: Studently.color.border,
  },
  infraBody: {
    flex: 1,
    gap: 4,
  },
  infraLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minHeight: 20,
  },
});
