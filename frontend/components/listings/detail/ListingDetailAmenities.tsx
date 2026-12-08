import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { AmenityAnimatedIcon } from "@/components/icons/AmenityAnimatedIcons";
import type {
  AmenityIconHandle,
  AmenityIconName,
} from "@/components/icons/AmenityAnimatedIcons.types";
import { LText } from "@/components/lister/Typography";
import {
  listingDetailChrome as chrome,
  type ListingDetailVariant,
} from "@/components/listings/detail/listingDetailChrome";
import { UtilityBillingTag } from "@/components/listings/detail/UtilityBillingTag";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Studently } from "@/constants/theme";
import {
  listingAmenityLabels,
  orderedListingAmenitySlugs,
} from "@/lib/listingCardBadges";
import { elevatorStatus } from "@/lib/listingDetailDisplay";
import { labelElectricity, labelWater } from "@/lib/listingLabels";
import {
  resolveListingUtilityBilling,
  type UtilityBillingStatus,
} from "@/lib/rentInclusion";
import {
  resolveListingUtilityDetails,
  type UtilityDetailItem,
} from "@/lib/utilityDetails";
import type { Listing } from "@/types/listing";

export { listingAmenityLabels, orderedListingAmenitySlugs };

type Props = {
  listing: Listing;
  variant?: ListingDetailVariant;
};

const PREVIEW = 8;

function prefersReducedMotionWeb(): boolean {
  if (
    Platform.OS !== "web" ||
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function amenityIconFor(label: string): AmenityIconName {
  const t = label.trim().toLowerCase();
  if (/\bac\b/.test(t) || t.includes("air condition") || t.includes("cooling")) {
    return "fan";
  }
  if (t.includes("wash") || t.includes("laundry")) return "washing-machine";
  if (t.includes("desk") || t.includes("study") || t.includes("chair")) {
    return "book-open";
  }
  if (t.includes("fridge") || t.includes("refrigerator") || t.includes("freezer")) {
    return "box";
  }
  if (t.includes("microwave") || t.includes("kitchen") || t.includes("oven")) {
    return "utensils";
  }
  if (t.includes("balcony") || t.includes("terrace") || t.includes("solar")) {
    return "sun";
  }
  if (t.includes("park") || t.includes("garage") || t.includes("bike")) {
    return "car";
  }
  if (t.includes("geyser") || t.includes("heater") || t.includes("heating")) {
    return "thermometer";
  }
  if (t.includes("wifi") || t.includes("wi-fi") || t.includes("internet") || t.includes("fiber")) {
    return "wifi";
  }
  if (t.includes("gym") || t.includes("fitness")) return "dumbbell";
  if (t.includes("elevator") || t.includes("lift")) return "arrow-up-down";
  if (t.includes("cctv") || t.includes("security") || t.includes("keycard")) {
    return "shield-check";
  }
  if (t.includes("lounge") || /\btv\b/.test(t) || t.includes("television")) {
    return "tv";
  }
  if (t.includes("water")) return "droplet";
  if (t.includes("gas")) return "flame";
  if (t.includes("power") || t.includes("electric") || t.includes("generator")) {
    return "zap";
  }
  return "circle-check";
}

function otherCostIconFor(key: string): AmenityIconName {
  const k = key.toLowerCase();
  if (k.includes("gas")) return "flame";
  if (k.includes("building") || k.includes("concierge")) return "building-2";
  if (k.includes("park")) return "car";
  return "circle-check";
}

function elevatorShortTitle(statusText: string): string {
  if (statusText === "Available 24/7") return "Elevator 24/7";
  if (statusText === "Not available") return "No elevator";
  return "Elevator";
}

type UtilityCellItem = {
  id: string;
  category: string;
  icon: AmenityIconName;
  title: string;
  statusDetail?: string;
  billingStatus?: UtilityBillingStatus;
  billingContext?: string;
  billingTestID?: string;
  muted?: boolean;
  details?: readonly UtilityDetailItem[];
  rowTestID?: string;
  infoTestID?: string;
  popoverTestID?: string;
};

type GridItemProps = {
  itemKey: string;
  icon: AmenityIconName;
  title: string;
  includedInRent?: boolean;
  hasPopupDetails?: boolean;
  muted?: boolean;
  testID?: string;
  billingTestID?: string;
  accessibilityLabel: string;
  iconSize: number;
  highlighted: boolean;
  registerIcon: (key: string, handle: AmenityIconHandle | null) => void;
  onPress: () => void;
  onHover: () => void;
};

function UnifiedGridCell({
  itemKey,
  icon,
  title,
  includedInRent = false,
  hasPopupDetails = false,
  muted,
  testID,
  billingTestID,
  accessibilityLabel,
  iconSize,
  highlighted,
  registerIcon,
  onPress,
  onHover,
}: GridItemProps) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const [hovered, setHovered] = useState(false);

  const iconRef = useCallback(
    (handle: AmenityIconHandle | null) => {
      registerIcon(itemKey, handle);
    },
    [itemKey, registerIcon],
  );

  const active = highlighted || hovered;
  const iconColor = active
    ? Studently.color.primary
    : muted
      ? Studently.color.inkFaint
      : Studently.color.primaryDeep;

  return (
    <Pressable
      testID={testID}
      accessible
      accessibilityRole={hasPopupDetails ? "button" : undefined}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onHoverIn={() => {
        setHovered(true);
        onHover();
      }}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.cell,
        hasPopupDetails && styles.cellInteractive,
        hasPopupDetails && (pressed || hovered) && styles.cellActive,
      ]}
      {...(Platform.OS === "web" && hasPopupDetails
        ? ({ className: "sk-util-row-btn" } as object)
        : {})}
    >
      <View style={styles.iconSlot} aria-hidden>
        <AmenityAnimatedIcon
          ref={iconRef}
          name={icon}
          size={iconSize}
          strokeWidth={1.8}
          color={iconColor}
        />
      </View>
      <View style={styles.cellInlineWrap}>
        <LText
          variant="caption"
          style={[styles.label, muted && styles.labelMuted]}
          numberOfLines={2}
        >
          {title}
        </LText>
        {includedInRent ? (
          <View
            testID={billingTestID}
            accessibilityLabel="Included in rent"
            style={styles.includedCheck}
          >
            <Ionicons
              name="checkmark"
              size={designSize(14)}
              color="#15803D"
              accessible={false}
              aria-hidden
            />
          </View>
        ) : null}
        {hasPopupDetails ? (
          <View style={styles.infoCue} aria-hidden>
            <Ionicons
              name="chevron-forward"
              size={designSize(12)}
              color={active ? Studently.color.primary : Studently.color.inkFaint}
              accessible={false}
              aria-hidden
            />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

type UtilityDetailPopupProps = {
  item: UtilityCellItem | null;
  onClose: () => void;
};

function UtilityDetailPopup({ item, onClose }: UtilityDetailPopupProps) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const reduced = useReducedMotion();
  const iconRef = useRef<AmenityIconHandle | null>(null);
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.95);

  useEffect(() => {
    if (!item) return;
    if (reduced || prefersReducedMotionWeb()) {
      opacity.value = 1;
      scale.value = 1;
    } else {
      opacity.value = 0;
      scale.value = 0.95;
      opacity.value = withTiming(1, {
        duration: 180,
        easing: Easing.out(Easing.cubic),
      });
      scale.value = withTiming(1, {
        duration: 210,
        easing: Easing.bezier(0.16, 1, 0.3, 1),
      });
    }
    const timer = setTimeout(() => {
      iconRef.current?.startAnimation();
    }, 110);
    return () => clearTimeout(timer);
  }, [item, opacity, reduced, scale]);

  useEffect(() => {
    if (!item || Platform.OS !== "web" || typeof window === "undefined") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, onClose]);

  const cardAnimStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  if (!item) return null;

  const details = item.details ?? [];

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close utility details"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <Animated.View
          testID={item.popoverTestID ?? "utility-detail-popup"}
          accessibilityViewIsModal
          style={[styles.modalCard, cardAnimStyle]}
        >
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderLeft}>
              <View style={styles.modalIconWrap} aria-hidden>
                <AmenityAnimatedIcon
                  ref={iconRef}
                  name={item.icon}
                  size={designSize(21)}
                  strokeWidth={1.85}
                  color={Studently.color.primary}
                />
              </View>
              <View style={styles.modalTitleCol}>
                <LText variant="caption" tone="muted" style={styles.modalCategory}>
                  {item.category}
                </LText>
                <LText variant="subtitle" style={styles.modalTitle}>
                  {item.title}
                </LText>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={10}
              onPress={onClose}
              style={({ pressed }) => [
                styles.modalCloseBtn,
                pressed && styles.modalCloseBtnPressed,
              ]}
            >
              <Ionicons
                name="close"
                size={designSize(17)}
                color={Studently.color.inkMuted}
                accessible={false}
              />
            </Pressable>
          </View>

          {item.billingStatus != null ? (
            <View style={styles.modalBillingWrap}>
              <UtilityBillingTag
                status={item.billingStatus}
                context={item.billingContext}
                variant="pill"
              />
            </View>
          ) : item.statusDetail ? (
            <LText variant="caption" tone="muted" style={styles.modalStatusText}>
              {item.statusDetail}
            </LText>
          ) : null}

          {details.length > 0 ? (
            <View style={styles.modalDetails}>
              {details.map((detail, idx) => (
                <View
                  key={`${detail.label}-${detail.value}`}
                  style={[
                    styles.modalDetailRow,
                    idx > 0 && styles.modalDetailRowDivider,
                  ]}
                >
                  {details.length > 1 || detail.label ? (
                    <LText
                      variant="caption"
                      tone="muted"
                      style={styles.modalDetailLabel}
                    >
                      {detail.label}
                    </LText>
                  ) : null}
                  <LText variant="body" style={styles.modalDetailValue}>
                    {detail.value}
                  </LText>
                </View>
              ))}
            </View>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

export function ListingDetailAmenities({ listing, variant = "card" }: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);

  const all = useMemo(() => listingAmenityLabels(listing), [listing]);
  const [openAll, setOpenAll] = useState(false);
  const [activePopup, setActivePopup] = useState<UtilityCellItem | null>(null);

  const shown = openAll || all.length <= PREVIEW ? all : all.slice(0, PREVIEW);
  const web = variant === "web";

  const utilityItems = useMemo<UtilityCellItem[]>(() => {
    if (web) return [];
    const elec = listing.infrastructure?.electricity.status ?? listing.electricity;
    const water = listing.infrastructure?.water.status ?? listing.water;
    const elevatorText = elevatorStatus(listing);
    const elevatorAvailable = elevatorText !== "Not available";
    const utilityBilling = resolveListingUtilityBilling(listing);
    const utilityDetails = resolveListingUtilityDetails(listing);

    const items: UtilityCellItem[] = [
      {
        id: "util-electricity",
        category: "Electricity",
        icon: "zap",
        title: labelElectricity(elec),
        billingStatus: utilityBilling.generator ? "included" : "separate",
        billingContext: "Generator fee",
        billingTestID: "rent-inclusion-generator",
        details: utilityDetails.electricity,
        infoTestID: "utility-info-electricity",
        popoverTestID: "utility-info-electricity-popover",
      },
      {
        id: "util-water",
        category: "Water",
        icon: "droplet",
        title: labelWater(water),
        billingStatus: utilityBilling.water ? "included" : "separate",
        billingContext: "Water bill",
        billingTestID: "rent-inclusion-water",
        details: utilityDetails.water,
        infoTestID: "utility-info-water",
        popoverTestID: "utility-info-water-popover",
      },
      {
        id: "util-internet",
        category: "Internet",
        icon: "wifi",
        title: utilityBilling.internet.label,
        billingStatus: utilityBilling.internet.billing,
        billingContext: "Wi-Fi",
        billingTestID: "rent-inclusion-wifi",
        muted: !utilityBilling.internet.hasInternetSet,
        details: utilityDetails.internet,
        infoTestID: "utility-info-internet",
        popoverTestID: "utility-info-internet-popover",
      },
      {
        id: "util-elevator",
        category: "Elevator",
        icon: "arrow-up-down",
        title: elevatorShortTitle(elevatorText),
        statusDetail: elevatorText,
        muted: !elevatorAvailable,
        rowTestID: "listing-elevator",
      },
    ];

    for (const cost of utilityBilling.otherCosts) {
      items.push({
        id: `util-cost-${cost.key}`,
        category: "Other cost",
        icon: otherCostIconFor(cost.key),
        title: cost.label,
        billingStatus: cost.included ? "included" : "separate",
        billingContext: cost.label,
        billingTestID: `rent-inclusion-${cost.key}`,
      });
    }

    return items;
  }, [listing, web]);

  const hasAnyIncludedCheck = useMemo(
    () => utilityItems.some((item) => item.billingStatus === "included"),
    [utilityItems],
  );
  const hasAnyPopupDetails = useMemo(
    () => utilityItems.some((item) => Boolean(item.details && item.details.length > 0)),
    [utilityItems],
  );

  const sectionRef = useRef<View | null>(null);
  const iconHandles = useRef<Map<string, AmenityIconHandle>>(new Map());
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const highlightTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );
  const playedWaveRef = useRef<string | null>(null);
  const [highlightedKeys, setHighlightedKeys] = useState<Record<string, boolean>>(
    {},
  );

  const clearHighlightTimer = useCallback((key: string) => {
    const existing = highlightTimersRef.current.get(key);
    if (existing) {
      clearTimeout(existing);
      highlightTimersRef.current.delete(key);
    }
  }, []);

  const flashHighlight = useCallback(
    (key: string, durationMs = 760) => {
      clearHighlightTimer(key);
      setHighlightedKeys((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
      const timer = setTimeout(() => {
        highlightTimersRef.current.delete(key);
        setHighlightedKeys((prev) => {
          if (!prev[key]) return prev;
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }, durationMs);
      highlightTimersRef.current.set(key, timer);
    },
    [clearHighlightTimer],
  );

  const registerIcon = useCallback(
    (key: string, handle: AmenityIconHandle | null) => {
      if (handle) iconHandles.current.set(key, handle);
      else iconHandles.current.delete(key);
    },
    [],
  );

  const triggerIcon = useCallback(
    (key: string) => {
      iconHandles.current.get(key)?.startAnimation();
      flashHighlight(key, 780);
    },
    [flashHighlight],
  );

  const allAnimatedKeys = useMemo(
    () => [
      ...utilityItems.map((u) => u.id),
      ...shown.map((label) => `amenity-${label}`),
    ],
    [shown, utilityItems],
  );
  const keySignature = allAnimatedKeys.join("|");

  useEffect(() => {
    return () => {
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
      highlightTimersRef.current.forEach(clearTimeout);
      highlightTimersRef.current.clear();
    };
  }, []);

  useEffect(() => {
    if (web || allAnimatedKeys.length === 0) return;
    if (playedWaveRef.current === listing.id) return;

    const runWave = () => {
      if (playedWaveRef.current === listing.id) return;
      playedWaveRef.current = listing.id;
      if (prefersReducedMotionWeb()) return;

      const keys = keySignature.split("|").filter(Boolean);
      const stepMs = Math.min(65, Math.floor(520 / Math.max(1, keys.length)));
      keys.forEach((key, index) => {
        const t = setTimeout(() => {
          iconHandles.current.get(key)?.startAnimation();
          flashHighlight(key, 620);
        }, 120 + index * stepMs);
        timersRef.current.push(t);
      });
    };

    if (
      Platform.OS === "web" &&
      typeof IntersectionObserver !== "undefined" &&
      sectionRef.current
    ) {
      const node = sectionRef.current as unknown as Element;
      if (typeof node.getBoundingClientRect === "function") {
        const observer = new IntersectionObserver(
          (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
              observer.disconnect();
              runWave();
            }
          },
          { threshold: 0.15 },
        );
        observer.observe(node);
        return () => observer.disconnect();
      }
    }

    runWave();
    return undefined;
  }, [allAnimatedKeys.length, flashHighlight, keySignature, listing.id, web]);

  if (web && all.length === 0) return null;

  const heading = web
    ? "Amenities"
    : all.length > 0
      ? "Utilities & amenities"
      : "Utilities";

  return (
    <View
      ref={sectionRef}
      style={[web ? chrome.web : chrome.card, styles.gap]}
    >
      <LText
        accessibilityRole="header"
        variant="title"
        style={web ? chrome.webHeading : chrome.cardHeading}
      >
        {heading}
      </LText>

      {!web && utilityItems.length > 0 ? (
        <View testID="listing-utilities" style={styles.grid}>
          {utilityItems.map((item) => {
            const included = item.billingStatus === "included";
            const hasDetails = Boolean(item.details && item.details.length > 0);
            const billingDesc =
              item.billingStatus === "included"
                ? "Included in rent"
                : item.billingStatus === "separate"
                  ? "Billed separately"
                  : item.statusDetail;
            const a11y = hasDetails
              ? billingDesc
                ? `${item.title}, ${billingDesc}. Tap for details.`
                : `${item.title}. Tap for details.`
              : billingDesc
                ? `${item.title}, ${billingDesc}`
                : item.title;

            return (
              <UnifiedGridCell
                key={item.id}
                itemKey={item.id}
                icon={item.icon}
                title={item.title}
                includedInRent={included}
                hasPopupDetails={hasDetails}
                muted={item.muted}
                testID={item.infoTestID ?? item.rowTestID}
                billingTestID={item.billingTestID}
                accessibilityLabel={a11y}
                iconSize={designSize(19)}
                highlighted={Boolean(highlightedKeys[item.id])}
                registerIcon={registerIcon}
                onHover={() => triggerIcon(item.id)}
                onPress={() => {
                  triggerIcon(item.id);
                  if (hasDetails) setActivePopup(item);
                }}
              />
            );
          })}
        </View>
      ) : null}

      {!web && utilityItems.length > 0 && all.length > 0 ? (
        <View style={styles.sectionDivider} aria-hidden />
      ) : null}

      {all.length > 0 ? (
        <>
          <View style={styles.grid}>
            {shown.map((item) => {
              const key = `amenity-${item}`;
              return (
                <UnifiedGridCell
                  key={item}
                  itemKey={key}
                  icon={amenityIconFor(item)}
                  title={item}
                  accessibilityLabel={item}
                  iconSize={designSize(19)}
                  highlighted={Boolean(highlightedKeys[key])}
                  registerIcon={registerIcon}
                  onHover={() => triggerIcon(key)}
                  onPress={() => triggerIcon(key)}
                />
              );
            })}
          </View>
          {all.length > PREVIEW ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setOpenAll((v) => !v)}
              style={styles.moreBtn}
            >
              <LText
                variant="caption"
                style={[styles.more, !web && styles.moreCenter]}
              >
                {openAll ? "Show less" : `View all amenities (${all.length})`}
              </LText>
            </Pressable>
          ) : null}
        </>
      ) : null}

      {!web && (hasAnyIncludedCheck || hasAnyPopupDetails) ? (
        <View testID="utilities-included-legend" style={styles.legendRow}>
          {hasAnyIncludedCheck ? (
            <View style={styles.legendLeft}>
              <Ionicons
                name="checkmark"
                size={designSize(14)}
                color="#15803D"
                accessible={false}
                aria-hidden
              />
              <LText variant="caption" tone="muted" style={styles.legendText}>
                Included in rent
              </LText>
            </View>
          ) : (
            <View />
          )}
          {hasAnyPopupDetails ? (
            <View style={styles.legendHintRow}>
              <LText variant="caption" tone="faint" style={styles.legendHint}>
                Tap
              </LText>
              <Ionicons
                name="chevron-forward"
                size={designSize(11)}
                color={Studently.color.inkFaint}
                accessible={false}
                aria-hidden
              />
              <LText variant="caption" tone="faint" style={styles.legendHint}>
                for details
              </LText>
            </View>
          ) : null}
        </View>
      ) : null}

      {!web ? (
        <UtilityDetailPopup
          item={activePopup}
          onClose={() => setActivePopup(null)}
        />
      ) : null}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  gap: { gap: 12 },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 10,
    rowGap: 10,
  },
  cell: {
    width: "47%",
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 7,
    paddingHorizontal: 5,
    marginHorizontal: -5,
    borderRadius: 10,
  },
  cellInteractive: {
    ...(Platform.OS === "web"
      ? ({
          cursor: "pointer",
          transitionProperty: "background-color",
          transitionDuration: "160ms",
        } as object)
      : null),
  },
  cellActive: {
    backgroundColor: "rgba(26, 26, 26, 0.035)",
  },
  iconSlot: {
    width: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  cellInlineWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  label: {
    flexShrink: 1,
    fontFamily: Studently.type.bodyMedium,
    color: Studently.color.ink,
    fontSize: 13.5,
    lineHeight: 18,
  },
  labelMuted: {
    color: Studently.color.inkMuted,
  },
  includedCheck: {
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  infoCue: {
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    opacity: 0.75,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: "rgba(26, 26, 26, 0.09)",
  },
  moreBtn: {
    paddingVertical: 4,
  },
  more: {
    color: Studently.color.primary,
    fontFamily: Studently.type.bodySemi,
  },
  moreCenter: { textAlign: "center" },
  legendRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(26, 26, 26, 0.09)",
  },
  legendLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  legendText: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: Studently.type.bodyMedium,
    color: Studently.color.inkMuted,
  },
  legendHintRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  legendHint: {
    fontSize: 11.5,
    lineHeight: 16,
    color: Studently.color.inkFaint,
  },

  // Utility detail popup modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(26, 26, 26, 0.38)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  modalCard: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: Studently.color.surface,
    borderRadius: 20,
    padding: 18,
    gap: 14,
    borderWidth: 1,
    borderColor: "rgba(26, 26, 26, 0.08)",
    shadowColor: "#1A1A1A",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.16,
    shadowRadius: 28,
    elevation: 12,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  modalHeaderLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  modalIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Studently.color.primaryMist,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  modalTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  modalCategory: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: Studently.type.bodyMedium,
    color: Studently.color.inkMuted,
  },
  modalTitle: {
    fontSize: 16.5,
    lineHeight: 22,
    letterSpacing: -0.25,
    fontFamily: Studently.type.bodyBold,
    color: Studently.color.ink,
  },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(26, 26, 26, 0.05)",
    flexShrink: 0,
  },
  modalCloseBtnPressed: {
    backgroundColor: "rgba(26, 26, 26, 0.1)",
  },
  modalBillingWrap: {
    flexDirection: "row",
    alignItems: "center",
  },
  modalStatusText: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  modalDetails: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(26, 26, 26, 0.08)",
    paddingTop: 10,
    gap: 0,
  },
  modalDetailRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 14,
    paddingVertical: 8,
  },
  modalDetailRowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(26, 26, 26, 0.07)",
  },
  modalDetailLabel: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: Studently.type.bodyMedium,
    color: Studently.color.inkMuted,
    flexShrink: 0,
  },
  modalDetailValue: {
    flex: 1,
    minWidth: 0,
    textAlign: "right",
    fontSize: 13.5,
    lineHeight: 19,
    fontFamily: Studently.type.bodySemi,
    color: Studently.color.ink,
  },
});
