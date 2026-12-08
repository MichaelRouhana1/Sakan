import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { UnitSpecAnimatedIcon } from "@/components/icons/UnitSpecAnimatedIcons";
import type {
  UnitSpecIconHandle,
  UnitSpecIconName,
} from "@/components/icons/UnitSpecAnimatedIcons.types";
import { LText } from "@/components/lister/Typography";
import type { ListingDetailVariant } from "@/components/listings/detail/listingDetailChrome";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Studently } from "@/constants/theme";
import { formatFreshUsd } from "@/lib/format";
import {
  labelAudience,
  labelGenderRestriction,
  labelListingType,
} from "@/lib/listingLabels";
import type { Listing } from "@/types/listing";

type Props = {
  listing: Listing;
  variant?: ListingDetailVariant;
};

type Row = {
  key: string;
  label: string;
  value: string;
  icon: UnitSpecIconName;
};

function typeIcon(type: Listing["listingType"]): UnitSpecIconName {
  switch (type) {
    case "private_room":
      return "door-open";
    case "shared_dorm_bed":
      return "users";
    case "pbsa_building":
      return "building-2";
    default:
      return "house";
  }
}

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

type SpecRowProps = {
  row: Row;
  web: boolean;
  isFirst: boolean;
  isLast: boolean;
  iconSize: number;
  registerIcon: (key: string, handle: UnitSpecIconHandle | null) => void;
  highlighted: boolean;
  onTrigger: (key: string) => void;
};

function SpecRow({
  row,
  web,
  isFirst,
  isLast,
  iconSize,
  registerIcon,
  highlighted,
  onTrigger,
}: SpecRowProps) {
  const { styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const [hovered, setHovered] = useState(false);

  const iconRef = useCallback(
    (handle: UnitSpecIconHandle | null) => {
      registerIcon(row.key, handle);
    },
    [registerIcon, row.key],
  );

  const active = highlighted || hovered;

  return (
    <View testID={`unit-spec-row-${row.key}`}>
      {!web && !isFirst ? <View style={styles.mobileDivider} aria-hidden /> : null}
      <Pressable
        accessible
        accessibilityLabel={`${row.label}, ${row.value}`}
        onPressIn={() => onTrigger(row.key)}
        onHoverIn={() => {
          setHovered(true);
          onTrigger(row.key);
        }}
        onHoverOut={() => setHovered(false)}
        style={({ pressed }) => [
          web ? styles.webRow : styles.mobileRow,
          web && isLast && styles.webRowLast,
          !web && (pressed || hovered) && styles.mobileRowActive,
        ]}
      >
        <View style={web ? styles.webLabelRow : styles.mobileLabelRow}>
          <View style={web ? styles.webIconSlot : styles.mobileIconSlot} aria-hidden>
            <UnitSpecAnimatedIcon
              ref={iconRef}
              name={row.icon}
              size={iconSize}
              strokeWidth={web ? 1.75 : 1.8}
              color={active ? Studently.color.primary : Studently.color.inkMuted}
            />
          </View>
          <LText
            variant="caption"
            tone="muted"
            style={web ? styles.webLabel : styles.mobileLabel}
          >
            {row.label}
          </LText>
        </View>
        <LText
          variant="body"
          style={web ? styles.webValue : styles.mobileValue}
        >
          {row.value}
        </LText>
      </Pressable>
    </View>
  );
}

export function ListingDetailUnitSpecs({ listing, variant = "card" }: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);

  const specs = listing.unitSpecs;
  const floor = specs?.floorLevel;
  const deposit = specs?.depositUsd;
  const roommates = specs?.roommateDetails;
  const contract = specs?.minContractMonths;
  const web = variant === "web";

  const rows: Row[] = [
    {
      key: "type",
      label: "Type",
      value: labelListingType(listing.listingType),
      icon: typeIcon(listing.listingType),
    },
  ];
  if (listing.targetAudience && listing.targetAudience !== "anyone") {
    rows.push({
      key: "tenants",
      label: "Tenants",
      value: labelAudience(listing.targetAudience),
      icon: "users",
    });
  }
  if (listing.genderRestriction && listing.genderRestriction !== "anyone") {
    rows.push({
      key: "gender",
      label: "Gender",
      value: labelGenderRestriction(listing.genderRestriction),
      icon: "user-check",
    });
  }
  if (listing.bedrooms != null) {
    rows.push({
      key: "bedrooms",
      label: "Bedrooms",
      value: listing.bedrooms === 0 ? "Studio" : String(listing.bedrooms),
      icon: "door-open",
    });
  }
  if (listing.bathrooms != null && listing.bathrooms > 0) {
    rows.push({
      key: "baths",
      label: "Baths",
      value: String(listing.bathrooms),
      icon: "droplet",
    });
  }
  if (listing.areaSqm != null) {
    rows.push({
      key: "size",
      label: "Size",
      value: `${listing.areaSqm} m²`,
      icon: "move-diagonal",
    });
  }
  if (listing.bedsAvailable != null && listing.bedsTotal != null) {
    rows.push({
      key: "beds",
      label: "Beds",
      value:
        listing.bedsAvailable === 0
          ? "Full"
          : `${listing.bedsAvailable} of ${listing.bedsTotal} beds available`,
      icon: "users",
    });
  }
  if (floor != null && String(floor).length > 0) {
    rows.push({
      key: "floor",
      label: "Floor",
      value: String(floor),
      icon: "layers",
    });
  }
  if (roommates) {
    rows.push({
      key: "roommates",
      label: "Roommates",
      value: roommates.occupations
        ? `${roommates.count} · ${roommates.occupations}`
        : String(roommates.count),
      icon: "users",
    });
  }
  if (deposit != null && deposit > 0) {
    rows.push({
      key: "deposit",
      label: "Deposit",
      value: formatFreshUsd(deposit),
      icon: "banknote",
    });
  }
  if (contract != null && contract > 0) {
    rows.push({
      key: "min-stay",
      label: "Min stay",
      value: contract === 1 ? "1 month" : `${contract} months`,
      icon: "calendar-days",
    });
  }

  const sectionRef = useRef<View | null>(null);
  const iconHandles = useRef<Map<string, UnitSpecIconHandle>>(new Map());
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const highlightTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );
  const playedWaveRef = useRef<string | null>(null);
  const [highlightedKeys, setHighlightedKeys] = useState<Record<string, boolean>>({});

  const clearHighlightTimer = useCallback((key: string) => {
    const existing = highlightTimersRef.current.get(key);
    if (existing) {
      clearTimeout(existing);
      highlightTimersRef.current.delete(key);
    }
  }, []);

  const flashHighlight = useCallback(
    (key: string, durationMs = 560) => {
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
    (key: string, handle: UnitSpecIconHandle | null) => {
      if (handle) iconHandles.current.set(key, handle);
      else iconHandles.current.delete(key);
    },
    [],
  );

  const triggerRow = useCallback(
    (key: string) => {
      iconHandles.current.get(key)?.startAnimation();
      flashHighlight(key, key === "type" ? 1500 : 880);
    },
    [flashHighlight],
  );

  const rowSignature = rows.map((r) => r.key).join(",");

  useEffect(() => {
    return () => {
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
      highlightTimersRef.current.forEach(clearTimeout);
      highlightTimersRef.current.clear();
    };
  }, []);

  // Quiet one-shot sequential icon wave when the mobile list enters view.
  useEffect(() => {
    if (web || rows.length === 0) return;
    if (playedWaveRef.current === listing.id) return;

    const runWave = () => {
      if (playedWaveRef.current === listing.id) return;
      playedWaveRef.current = listing.id;
      if (prefersReducedMotionWeb()) return;

      const keys = rowSignature.split(",").filter(Boolean);
      const stepMs = Math.min(90, Math.floor(540 / Math.max(1, keys.length)));
      keys.forEach((key, index) => {
        const t = setTimeout(() => {
          iconHandles.current.get(key)?.startAnimation();
          flashHighlight(key, 820);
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
          { threshold: 0.2 },
        );
        observer.observe(node);
        return () => observer.disconnect();
      }
    }

    runWave();
    return undefined;
  }, [flashHighlight, listing.id, rowSignature, rows.length, web]);

  if (rows.length === 0) return null;

  if (!web) {
    return (
      <View ref={sectionRef} style={styles.mobileSection}>
        <LText
          accessibilityRole="header"
          variant="title"
          style={styles.mobileHeading}
        >
          Unit specs
        </LText>
        <View style={styles.mobileList}>
          {rows.map((row, index) => (
            <SpecRow
              key={row.key}
              row={row}
              web={false}
              isFirst={index === 0}
              isLast={index === rows.length - 1}
              iconSize={designSize(19)}
              registerIcon={registerIcon}
              highlighted={Boolean(highlightedKeys[row.key])}
              onTrigger={triggerRow}
            />
          ))}
        </View>
      </View>
    );
  }

  return (
    <View>
      <LText
        accessibilityRole="header"
        variant="title"
        style={styles.webHeading}
      >
        The unit
      </LText>
      <View style={styles.webList}>
        {rows.map((row, index) => (
          <SpecRow
            key={row.key}
            row={row}
            web
            isFirst={index === 0}
            isLast={index === rows.length - 1}
            iconSize={designSize(17)}
            registerIcon={registerIcon}
            highlighted={Boolean(highlightedKeys[row.key])}
            onTrigger={triggerRow}
          />
        ))}
      </View>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  mobileSection: {
    paddingVertical: 22,
  },
  mobileHeading: {
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.3,
    fontFamily: Studently.type.bodyBold,
    color: Studently.color.ink,
    marginBottom: 6,
  },
  mobileList: {
    gap: 0,
  },
  mobileDivider: {
    height: 1,
    backgroundColor: "rgba(26, 26, 26, 0.08)",
    marginLeft: 32,
  },
  mobileRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    minHeight: 48,
    paddingVertical: 12,
    marginHorizontal: -8,
    paddingHorizontal: 8,
    borderRadius: 10,
    ...(Platform.OS === "web"
      ? ({
          cursor: "default",
          transitionProperty: "background-color",
          transitionDuration: "160ms",
        } as object)
      : null),
  },
  mobileRowActive: {
    backgroundColor: "rgba(26, 26, 26, 0.032)",
  },
  mobileLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flexShrink: 0,
  },
  mobileIconSlot: {
    width: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  mobileLabel: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: Studently.type.bodyMedium,
    color: Studently.color.inkMuted,
  },
  mobileValue: {
    flex: 1,
    minWidth: 0,
    textAlign: "right",
    fontFamily: Studently.type.bodySemi,
    color: Studently.color.ink,
    fontSize: 15,
    lineHeight: 21,
    letterSpacing: -0.15,
    fontVariant: ["tabular-nums"],
  },
  webHeading: {
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.3,
    fontFamily: Studently.type.bodyBold,
    marginBottom: 4,
    paddingHorizontal: 24,
  },
  webList: {
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  webRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  webRowLast: {
    borderBottomWidth: 0,
  },
  webLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexShrink: 0,
  },
  webIconSlot: {
    width: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  webLabel: {
    fontSize: 13,
    letterSpacing: 0.2,
  },
  webValue: {
    flex: 1,
    textAlign: "right",
    fontFamily: Studently.type.bodySemi,
    color: Studently.color.ink,
    fontSize: 15,
    lineHeight: 22,
    fontVariant: ["tabular-nums"],
  },
});
