import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { LText } from "@/components/lister/Typography";
import { HostStatusPill } from "@/components/web/host/HostStatusPill";
import { formatAnalyticsDaysLeft, formatAnalyticsViews } from "@/components/web/host/analytics/hostAnalyticsFormat";
import { hostListingStatus } from "@/components/web/host/hostListingStatus";
import { Studently } from "@/constants/theme";
import type { HostAnalyticsListing } from "@/features/listings/hostAnalytics";
import { resolveMediaUrl } from "@/lib/mediaUrl";

const NATIVE_STATUS_COLORS = {
  live: Studently.color.success,
  action: Studently.color.warning,
  progress: Studently.color.draft,
  muted: Studently.color.archived,
};

const WEB_STATUS_COLORS = {
  live: Studently.color.success,
  action: Studently.color.warning,
  progress: Studently.color.draft,
  muted: Studently.color.inkFaint,
};

type RowProps = {
  listing: HostAnalyticsListing;
  compact?: boolean;
  onPress: (listing: HostAnalyticsListing) => void;
};

export function HostAnalyticsListingRow({
  listing,
  compact = false,
  onPress,
}: RowProps) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);

  const cover = resolveMediaUrl(listing.coverUrl);
  const status = hostListingStatus(listing);
  const title = listing.title?.trim() || listing.area || "Untitled listing";
  const area = listing.area === title ? "" : listing.area;
  const daysLabel = formatAnalyticsDaysLeft(listing.daysLeft);
  const viewsLabel = formatAnalyticsViews(listing.viewCount);
  const [hovered, setHovered] = useState(false);

  if (compact && Platform.OS !== "web") {
    const days =
      status.tone !== "live" &&
      status.tone !== "action" &&
      listing.daysLeft != null &&
      listing.daysLeft >= 0
        ? daysLabel
        : null;
    const statusLabel = days ? `${status.label} · ${days}` : status.label;
    const statusColor =
      status.label === "Expired"
        ? Studently.color.danger
        : NATIVE_STATUS_COLORS[status.tone];

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[
          title,
          area,
          statusLabel,
          `${viewsLabel} ${listing.viewCount === 1 ? "view" : "views"}`,
        ]
          .filter(Boolean)
          .join(", ")}
        accessibilityHint="Opens listing analytics"
        onPress={() => onPress(listing)}
        style={({ pressed }) => [
          styles.nativeCompactRow,
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.nativeIdentity}>
          <View
            style={styles.compactThumb}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Ionicons
              name="home-outline"
              size={designSize(19)}
              color={Studently.color.inkMuted}
            />
            {cover ? (
              <Image
                source={{ uri: cover }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
            ) : null}
          </View>
          <View style={styles.nativeListingText}>
            <LText style={styles.nativeListingTitle}>{title}</LText>
            {area ? (
              <LText variant="caption" tone="muted">
                {area}
              </LText>
            ) : null}
          </View>
          <Ionicons
            name="chevron-forward"
            size={designSize(18)}
            color={Studently.color.inkMuted}
            accessible={false}
          />
        </View>

        <View style={styles.nativeListingStats}>
          <View style={styles.statusRow}>
            <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
            <LText variant="caption" tone="muted" style={styles.nativeStatusLabel}>
              {statusLabel}
            </LText>
          </View>
          <View style={styles.nativeViewCount}>
            <Ionicons
              name="eye-outline"
              size={designSize(16)}
              color={Studently.color.inkMuted}
              accessible={false}
            />
            <LText variant="body" style={styles.nativeViews}>
              {viewsLabel}
            </LText>
          </View>
        </View>
      </Pressable>
    );
  }

  if (compact) {
    const webStatusLabel = status.tone === "live" ? "Live" : status.label;
    const webStatusColor = WEB_STATUS_COLORS[status.tone];
    const webDays = daysLabel === webStatusLabel ? "—" : daysLabel;

    return (
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${title}. ${webStatusLabel}. ${viewsLabel} views. ${webDays}`}
        onPress={() => onPress(listing)}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        style={({ pressed }) => [
          styles.webCompactRow,
          (pressed || hovered) && styles.pressed,
        ]}
      >
        <View style={styles.webCompactBody}>
          <View style={styles.webIdentity}>
            <View
              style={styles.compactThumb}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {cover ? (
                <Image
                  source={{ uri: cover }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                />
              ) : (
                <Ionicons
                  name="home-outline"
                  size={designSize(19)}
                  color={Studently.color.inkMuted}
                />
              )}
            </View>
            <View style={styles.webListingName}>
              <Text style={styles.webListingTitle}>{title}</Text>
              {area ? <Text style={styles.webListingArea}>{area}</Text> : null}
            </View>
          </View>

          <View style={styles.webMetaRow}>
            <View style={styles.statusRow}>
              <View style={[styles.statusDot, { backgroundColor: webStatusColor }]} />
              <Text style={styles.webStatusLabel}>{webStatusLabel}</Text>
            </View>
            <Text style={styles.webDays} numberOfLines={1}>
              {webDays}
            </Text>
          </View>

          <Text style={styles.webViews}>
            {viewsLabel} <Text style={styles.webViewsUnit}>views</Text>
          </Text>
        </View>

        <View
          style={styles.webArrow}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Ionicons
            name="chevron-forward"
            size={designSize(17)}
            color={Studently.color.inkMuted}
          />
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${title}. ${status.label}. ${viewsLabel} views. ${daysLabel}`}
      onPress={() => onPress(listing)}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.dataRow,
        (pressed || hovered) && styles.pressed,
      ]}
    >
      <View style={[styles.listingCol, styles.listingCell]}>
        <View style={styles.thumb}>
          {cover ? (
            <Image
              source={{ uri: cover }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
            />
          ) : (
            <View style={styles.thumbPlaceholder}>
              <Ionicons
                name="image-outline"
                size={designSize(16)}
                color={Studently.color.inkFaint}
              />
            </View>
          )}
        </View>
        <View style={styles.listingText}>
          <Text style={styles.rowTitle} numberOfLines={2}>
            {title}
          </Text>
        </View>
      </View>

      <Text style={[styles.dataCell, styles.areaCol]} numberOfLines={1}>
        {listing.area}
      </Text>

      <View style={styles.statusCol}>
        <HostStatusPill label={status.label} tone={status.tone} />
      </View>
      <Text style={[styles.dataCell, styles.viewsCol]}>{viewsLabel}</Text>
      <Text style={[styles.dataCell, styles.daysCol]} numberOfLines={1}>
        {daysLabel}
      </Text>
    </Pressable>
  );
}

type TableProps = {
  listings: HostAnalyticsListing[];
  compact?: boolean;
  onPressListing: (listing: HostAnalyticsListing) => void;
};

export function HostAnalyticsListingTable({
  listings,
  compact = false,
  onPressListing,
}: TableProps) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  return (
    <View style={styles.table}>
      {!compact ? (
        <View style={styles.headerRow}>
          <Text style={[styles.headerCell, styles.listingCol]}>Listing</Text>
          <Text style={[styles.headerCell, styles.areaCol]}>Area</Text>
          <Text style={[styles.headerCell, styles.statusCol]}>Status</Text>
          <Text style={[styles.headerCell, styles.viewsCol]}>Views</Text>
          <Text style={[styles.headerCell, styles.daysCol]}>Days left</Text>
        </View>
      ) : null}
      {listings.map((listing) => (
        <HostAnalyticsListingRow
          key={listing.id}
          listing={listing}
          compact={compact}
          onPress={onPressListing}
        />
      ))}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  table: {
    width: "100%",
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  headerCell: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 12,
    color: Studently.color.inkMuted,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  dataRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    ...(Platform.OS === "web" ? { cursor: "pointer" as const } : null),
  },
  nativeCompactRow: {
    paddingVertical: 11,
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  nativeIdentity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  nativeListingText: {
    flex: 1,
    minWidth: 0,
  },
  nativeListingTitle: {
    fontFamily: Studently.type.bodySemi,
    lineHeight: 20,
  },
  nativeListingStats: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  nativeStatusLabel: {
    flexShrink: 1,
  },
  nativeViewCount: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginStart: "auto",
    flexShrink: 1,
  },
  nativeViews: {
    flexShrink: 1,
    fontFamily: Studently.type.bodyBold,
    fontVariant: ["tabular-nums"],
  },
  webCompactRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 70,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    ...(Platform.OS === "web" ? { cursor: "pointer" as const } : null),
  },
  webCompactBody: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  webIdentity: {
    flexDirection: "row",
    alignItems: "center",
    minWidth: 0,
    gap: 12,
  },
  webListingName: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  webListingTitle: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    lineHeight: 20,
    color: Studently.color.ink,
  },
  webListingArea: {
    fontFamily: Studently.type.body,
    fontSize: 12.5,
    lineHeight: 18,
    color: Studently.color.inkMuted,
  },
  webMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  webStatusLabel: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13,
    lineHeight: 17,
    color: Studently.color.inkMuted,
    flexShrink: 1,
  },
  webDays: {
    minWidth: 68,
    flexShrink: 0,
    textAlign: "right",
    fontFamily: Studently.type.body,
    fontSize: 14,
    lineHeight: 20,
    color: Studently.color.inkMuted,
    fontVariant: ["tabular-nums"],
  },
  webViews: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 14,
    lineHeight: 20,
    color: Studently.color.ink,
    fontVariant: ["tabular-nums"],
  },
  webViewsUnit: {
    fontFamily: Studently.type.body,
    color: Studently.color.inkMuted,
  },
  webArrow: {
    width: 15,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  compactThumb: {
    width: 42,
    height: 42,
    borderRadius: Studently.radius.sm,
    backgroundColor: Studently.color.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    flexShrink: 0,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
    minWidth: 0,
    gap: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    flexShrink: 0,
  },
  pressed: {
    backgroundColor: "#F8FAFC",
  },
  dataCell: {
    fontFamily: Studently.type.body,
    fontSize: 14,
    color: Studently.color.ink,
  },
  listingCol: { flex: 2.2, minWidth: 0 },
  areaCol: { flex: 1.1, minWidth: 0 },
  statusCol: { flex: 1, minWidth: 0, alignItems: "flex-start" },
  viewsCol: { flex: 0.7, minWidth: 0 },
  daysCol: { flex: 1, minWidth: 0 },
  listingCell: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  listingText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#E2E8F0",
    flexShrink: 0,
  },
  thumbPlaceholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: Studently.color.ink,
    lineHeight: 18,
  },
});
