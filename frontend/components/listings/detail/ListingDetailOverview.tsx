import { useState, type ComponentProps } from "react";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Ionicons } from "@expo/vector-icons";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { LText } from "@/components/lister/Typography";
import { ListingAvailabilityBadge } from "@/components/listings/ListingAvailabilityBadge";
import { ListingListRatingDisplay } from "@/components/listings/ListingRatingBadge";
import { ListingMoneyStack } from "@/components/listings/detail/ListingMoneyStack";
import {
  UtilityBillingTag,
  UtilityOtherCostsRow,
} from "@/components/listings/detail/UtilityBillingTag";
import { MobileUtilityDetailsPanel } from "@/components/listings/detail/UtilityInfoPopover";
import { UtilityBadges } from "@/components/listings/UtilityBadges";
import { Studently } from "@/constants/theme";
import { formatFreshUsd } from "@/lib/format";
import { formatDistanceMeters } from "@/lib/formatDistance";
import {
  labelElectricity,
  labelGenderRestriction,
  labelWater,
} from "@/lib/listingLabels";
import {
  resolveListingUtilityBilling,
  type UtilityBillingStatus,
} from "@/lib/rentInclusion";
import {
  resolveListingUtilityDetails,
  type UtilityDetailItem,
} from "@/lib/utilityDetails";
import { rentPriceType } from "@/lib/rentPriceType";
import { elevatorStatus } from "@/lib/listingDetailDisplay";
import type { Listing } from "@/types/listing";

type IonName = ComponentProps<typeof Ionicons>["name"];

type UtilityRowProps = {
  icon: IonName;
  iconColor: string;
  iconBg: string;
  label: string;
  value: string;
  mutedValue?: boolean;
  billingStatus?: UtilityBillingStatus;
  billingContext?: string;
  billingTestID?: string;
  details?: readonly UtilityDetailItem[];
  open?: boolean;
  onToggle?: () => void;
  infoTestID?: string;
  popoverTestID?: string;
  rowTestID?: string;
  divider?: boolean;
};

function UtilitySpecRow({
  icon,
  iconColor,
  iconBg,
  label,
  value,
  mutedValue,
  billingStatus,
  billingContext,
  billingTestID,
  details,
  open = false,
  onToggle,
  infoTestID,
  popoverTestID,
  rowTestID,
  divider,
}: UtilityRowProps) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const hasDetails = Boolean(details && details.length > 0 && onToggle);

  const rowInner = (
    <>
      <View style={[styles.utilIconBox, { backgroundColor: iconBg }]} aria-hidden>
        <Ionicons
          name={icon}
          size={designSize(18)}
          color={iconColor}
          accessible={false}
        />
      </View>
      <View style={styles.utilContent}>
        <View style={styles.utilTopLine}>
          <LText variant="caption" tone="muted" style={styles.utilLabel}>
            {label}
          </LText>
          {billingStatus != null ? (
            <UtilityBillingTag
              status={billingStatus}
              context={billingContext}
              variant="inline"
              testID={billingTestID}
            />
          ) : null}
        </View>
        <View style={styles.utilBottomLine}>
          <LText
            variant="subtitle"
            style={[styles.utilValue, mutedValue && styles.utilValueMuted]}
          >
            {value}
          </LText>
          {hasDetails ? (
            <View
              style={[styles.utilChevron, open && styles.utilChevronOpen]}
              aria-hidden
            >
              <Ionicons
                name={open ? "chevron-up" : "chevron-down"}
                size={designSize(14)}
                color={open ? Studently.color.ink : Studently.color.inkFaint}
                accessible={false}
              />
            </View>
          ) : null}
        </View>
      </View>
    </>
  );

  return (
    <View testID={rowTestID} style={styles.utilItem}>
      {divider ? <View style={styles.utilDivider} aria-hidden /> : null}
      {hasDetails ? (
        <Pressable
          testID={infoTestID}
          accessibilityRole="button"
          accessibilityLabel={`${label} details`}
          accessibilityHint="Shows additional technical specifications"
          accessibilityState={{ expanded: open }}
          onPress={onToggle}
          style={({ pressed }) => [
            styles.utilRow,
            styles.utilRowInteractive,
            pressed && styles.utilRowPressed,
          ]}
          {...(Platform.OS === "web"
            ? ({
                className: "sk-util-row-btn",
                "aria-expanded": open,
              } as object)
            : {})}
        >
          {rowInner}
        </Pressable>
      ) : (
        <View style={styles.utilRow}>{rowInner}</View>
      )}
      {details && details.length > 0 ? (
        <MobileUtilityDetailsPanel
          items={details}
          open={open}
          testID={popoverTestID}
        />
      ) : null}
    </View>
  );
}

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
  const elevatorText = elevatorStatus(listing);
  const elevatorAvailable = elevatorText !== "Not available";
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
        <LText
          accessibilityRole="header"
          variant="subtitle"
          style={styles.infraHeading}
        >
          Utilities on this listing
        </LText>
        <View style={styles.utilList}>
          <UtilitySpecRow
            icon="flash-outline"
            iconColor={Studently.color.warning}
            iconBg="rgba(180, 83, 9, 0.09)"
            label="Electricity"
            value={labelElectricity(elec)}
            billingStatus={utilityBilling.generator ? "included" : "separate"}
            billingContext="Generator fee"
            billingTestID="rent-inclusion-generator"
            details={utilityDetails.electricity}
            open={openDetail === "electricity"}
            onToggle={() => toggleDetail("electricity")}
            infoTestID="utility-info-electricity"
            popoverTestID="utility-info-electricity-popover"
          />
          <UtilitySpecRow
            divider
            icon="water-outline"
            iconColor="#0284C7"
            iconBg="rgba(2, 132, 199, 0.09)"
            label="Water"
            value={labelWater(water)}
            billingStatus={utilityBilling.water ? "included" : "separate"}
            billingContext="Water bill"
            billingTestID="rent-inclusion-water"
            details={utilityDetails.water}
            open={openDetail === "water"}
            onToggle={() => toggleDetail("water")}
            infoTestID="utility-info-water"
            popoverTestID="utility-info-water-popover"
          />
          <UtilitySpecRow
            divider
            icon="wifi-outline"
            iconColor={
              utilityBilling.internet.hasInternetSet
                ? "#0F766E"
                : Studently.color.inkFaint
            }
            iconBg={
              utilityBilling.internet.hasInternetSet
                ? "rgba(15, 118, 110, 0.09)"
                : "rgba(26, 26, 26, 0.045)"
            }
            label="Internet"
            value={utilityBilling.internet.label}
            mutedValue={!utilityBilling.internet.hasInternetSet}
            billingStatus={utilityBilling.internet.billing}
            billingContext="Wi-Fi"
            billingTestID="rent-inclusion-wifi"
            details={utilityDetails.internet}
            open={openDetail === "internet"}
            onToggle={() => toggleDetail("internet")}
            infoTestID="utility-info-internet"
            popoverTestID="utility-info-internet-popover"
          />
          <UtilitySpecRow
            divider
            rowTestID="listing-elevator"
            icon="swap-vertical-outline"
            iconColor={elevatorAvailable ? "#475569" : Studently.color.inkFaint}
            iconBg={
              elevatorAvailable
                ? "rgba(71, 85, 105, 0.085)"
                : "rgba(26, 26, 26, 0.045)"
            }
            label="Elevator"
            value={elevatorText}
            mutedValue={!elevatorAvailable}
          />
        </View>
        <UtilityOtherCostsRow
          items={utilityBilling.otherCosts}
          variant="mobile"
        />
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
    marginTop: 6,
    paddingTop: 18,
    borderTopWidth: 1,
    borderTopColor: "rgba(26, 26, 26, 0.08)",
  },
  infraHeading: {
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.25,
    fontFamily: Studently.type.bodyBold,
    color: Studently.color.ink,
    marginBottom: 4,
  },
  utilList: {
    gap: 0,
  },
  utilItem: {
    position: "relative",
  },
  utilDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(26, 26, 26, 0.08)",
    marginLeft: 48,
  },
  utilRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
  },
  utilRowInteractive: {
    marginHorizontal: -8,
    paddingHorizontal: 8,
    borderRadius: 10,
    ...(Platform.OS === "web"
      ? ({
          cursor: "pointer",
          transitionProperty: "background-color",
          transitionDuration: "140ms",
        } as object)
      : null),
  },
  utilRowPressed: {
    backgroundColor: "rgba(26, 26, 26, 0.035)",
  },
  utilIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  utilContent: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  utilTopLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minHeight: 18,
  },
  utilLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: Studently.type.bodyMedium,
    color: Studently.color.inkMuted,
  },
  utilBottomLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  utilValue: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.15,
    fontFamily: Studently.type.bodySemi,
    color: Studently.color.ink,
  },
  utilValueMuted: {
    fontFamily: Studently.type.bodyMedium,
    color: Studently.color.inkMuted,
  },
  utilChevron: {
    width: 22,
    height: 22,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  utilChevronOpen: {
    backgroundColor: "rgba(26, 26, 26, 0.06)",
  },
});
