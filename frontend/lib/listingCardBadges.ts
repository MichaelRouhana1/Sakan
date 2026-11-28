import {
  AMENITY_OPTIONS,
  amenityLabel,
  highlightLabel,
} from "@/constants/listingWizard";
import {
  highlightTagIcon,
  type ListingPillIconKey,
} from "@/lib/listingPillIcons";
import type { Listing } from "@/types/listing";
import {
  completeCardBadgeOrder,
  normalizeCardBadgeSelection,
} from "@/lib/cardBadgeSelection";

export type ListingAmberPill = {
  key: string;
  label: string;
  icon?: ListingPillIconKey;
};

export { GRID_TAG_LIMIT } from "@/lib/cardBadgeSelection";

export const CARD_BADGE_MAX = 32;

export type CardBadgeGroupId = "utilities" | "amenities";

export const CARD_BADGE_GROUPS: { id: CardBadgeGroupId; title: string }[] = [
  { id: "utilities", title: "Power & water" },
  { id: "amenities", title: "Amenities" },
];

const IDENTITY_PILL_KEYS = new Set(["girls_foyer", "boys_foyer", "students"]);

export function isHighlightCardBadge(key: string): boolean {
  return IDENTITY_PILL_KEYS.has(key) || key.startsWith("hl-");
}

function normalizeBadgeLabel(label: string): string {
  return label.trim().toLowerCase().replace(/\s+/g, " ");
}

function dedupePills(pills: ListingAmberPill[]): ListingAmberPill[] {
  const out: ListingAmberPill[] = [];
  const seenKeys = new Set<string>();
  const seenLabels = new Set<string>();
  for (const pill of pills) {
    const normLabel = normalizeBadgeLabel(pill.label);
    if (!normLabel || seenKeys.has(pill.key) || seenLabels.has(normLabel)) {
      continue;
    }
    seenKeys.add(pill.key);
    seenLabels.add(normLabel);
    out.push(pill);
  }
  return out;
}

/**
 * Non-draggable audience / gender facts that remain visible on cards and
 * listing pages, separate from the host-ordered amenities & utilities list.
 */
export function listingIdentityPills(listing: Listing): ListingAmberPill[] {
  const pills: ListingAmberPill[] = [];
  if (listing.genderRestriction === "girls_only") {
    pills.push({ key: "girls_foyer", label: "Girls Foyer", icon: "girls" });
  } else if (listing.genderRestriction === "boys_only") {
    pills.push({ key: "boys_foyer", label: "Boys Foyer", icon: "boys" });
  }
  if (listing.targetAudience === "students_only") {
    pills.push({
      key: "students",
      label: "Students only",
      icon: "graduation",
    });
  }
  return pills;
}

/**
 * Core utility pills (power, Wi-Fi, water, elevator) derived from schema fields.
 * Excludes unit facts (audience/gender, rental type, specs, terms, house rules).
 */
function listingCoreUtilityPills(listing: Listing): ListingAmberPill[] {
  const pills: ListingAmberPill[] = [];

  if (listing.electricity === "generator_24_7") {
    pills.push({ key: "power_24", label: "24/7 Power", icon: "zap" });
  } else if (listing.electricity === "solar") {
    pills.push({ key: "solar", label: "Solar Power", icon: "sun" });
  } else if (listing.electricity === "scheduled_cuts") {
    const hours =
      listing.electricityHoursOn ?? listing.infrastructure?.electricity.hoursOn;
    pills.push({
      key: "cuts",
      label: hours != null ? `${hours}/24 Power` : "Scheduled Cuts",
      icon: "zap",
    });
  }

  if (listing.routerUps) {
    pills.push({ key: "ups_wifi", label: "UPS Wi-Fi", icon: "battery" });
  } else if (listing.wifiIncluded) {
    pills.push({ key: "wifi", label: "Wi-Fi", icon: "wifi" });
  }

  if (listing.water === "state_well_24_7") {
    pills.push({ key: "water_24", label: "24/7 Water", icon: "shower" });
  } else if (listing.water === "tank_delivery") {
    pills.push({ key: "tank", label: "Tank Delivery", icon: "droplets" });
  }

  if (listing.elevator24_7) {
    pills.push({ key: "elevator", label: "Elevator 24/7", icon: "elevator" });
  } else if (listing.hasElevator) {
    pills.push({ key: "has_elevator", label: "Elevator", icon: "elevator" });
  }

  return pills;
}

/**
 * Additional host-selected utilities, furnishing, and interior amenities.
 * Unit facts (rental type, property type, beds, baths, occupancy, m², floor,
 * deposit, lease/payment terms, price, audience/gender, house rules, poster
 * role) are intentionally excluded so only selectable amenities & utilities
 * appear in the draggable badge list.
 */
function extraAmenityAndUtilityPills(listing: Listing): ListingAmberPill[] {
  const pills: ListingAmberPill[] = [];

  if (listing.furnishingType === "furnished") {
    pills.push({ key: "furnishing", label: "Furnished" });
  } else if (listing.furnishingType === "semi") {
    pills.push({ key: "furnishing", label: "Semi-furnished" });
  }

  if (
    listing.generatorAmperes != null &&
    listing.electricity !== "solar"
  ) {
    pills.push({
      key: "gen_amps",
      label: `${listing.generatorAmperes}A`,
      icon: "zap",
    });
  }

  if (listing.generatorIncluded) {
    pills.push({ key: "generator", label: "Generator", icon: "zap" });
  }

  if (listing.hasSolar && listing.electricity !== "solar") {
    pills.push({ key: "has_solar", label: "Solar", icon: "sun" });
  }

  if (listing.cookingGasIncluded) {
    pills.push({ key: "cooking_gas", label: "Cooking gas" });
  }

  if (listing.waterBillIncluded) {
    pills.push({ key: "water_in_rent", label: "Water in rent" });
  }

  if (listing.buildingFeesIncluded) {
    pills.push({ key: "fees_in_rent", label: "Fees in rent" });
  }

  if (
    listing.parkingIncludedInRent &&
    (listing.amenities ?? []).includes("parking")
  ) {
    pills.push({ key: "parking_in_rent", label: "Parking in rent" });
  }

  if (listing.conciergeIncluded) {
    pills.push({ key: "concierge", label: "Concierge" });
  }

  // Only connectivity-type highlight tags (e.g. fiber) belong with utilities;
  // `power_24_7` is intentionally excluded because electricity already owns it.
  for (const tag of listing.highlightTags ?? []) {
    if (tag === "fiber") {
      pills.push({
        key: `hl-${tag}`,
        label: highlightLabel(tag),
        icon: highlightTagIcon(tag),
      });
    }
  }

  for (const slug of listing.amenities ?? []) {
    const opt = AMENITY_OPTIONS.find((o) => o.slug === slug);
    pills.push({
      key: `amenity:${slug}`,
      label: opt?.label ?? amenityLabel(slug),
    });
  }

  return pills;
}

/**
 * Legacy helper preserved for callers: returns identity pills followed by
 * core utility pills (deduplicated).
 */
export function listingAmberPills(listing: Listing): ListingAmberPill[] {
  return dedupePills([
    ...listingIdentityPills(listing),
    ...listingCoreUtilityPills(listing),
  ]);
}

/** Identity pills separated from amenities/utilities for card rendering. */
export function listingAmberPillGroups(listing: Listing): {
  highlights: ListingAmberPill[];
  amenities: ListingAmberPill[];
} {
  return {
    highlights: listingIdentityPills(listing),
    amenities: listingCardCandidates(listing),
  };
}

function groupForKey(key: string): CardBadgeGroupId {
  if (key.startsWith("amenity:") || key === "furnishing") return "amenities";
  return "utilities";
}

/**
 * Canonical, deduplicated list of selectable amenities & utilities for a unit.
 * Every amenity appears at most once (by both key and normalized label).
 */
export function listingCardCandidates(listing: Listing): ListingAmberPill[] {
  return dedupePills([
    ...listingCoreUtilityPills(listing),
    ...extraAmenityAndUtilityPills(listing),
  ]);
}

export function listingCardCandidateMap(
  listing: Listing,
): Map<string, ListingAmberPill> {
  return new Map(listingCardCandidates(listing).map((p) => [p.key, p]));
}

export function listingCardCandidatesByGroup(
  listing: Listing,
): { id: CardBadgeGroupId; title: string; pills: ListingAmberPill[] }[] {
  const byGroup = new Map<CardBadgeGroupId, ListingAmberPill[]>();
  for (const group of CARD_BADGE_GROUPS) byGroup.set(group.id, []);
  for (const pill of listingCardCandidates(listing)) {
    const id = groupForKey(pill.key);
    byGroup.get(id)?.push(pill);
  }
  return CARD_BADGE_GROUPS.map((group) => ({
    ...group,
    pills: byGroup.get(group.id) ?? [],
  })).filter((group) => group.pills.length > 0);
}

/** Map legacy alias badge keys onto their canonical utility key. */
function canonicalizeSavedKey(key: string, candidateMap: Map<string, ListingAmberPill>): string {
  if (key === "hl-power_24_7" && candidateMap.has("power_24")) {
    return "power_24";
  }
  return key;
}

export function resolveCardBadges(
  listing: Listing,
  keys: string[],
): ListingAmberPill[] {
  const map = listingCardCandidateMap(listing);
  const pills: ListingAmberPill[] = [];
  const seenKeys = new Set<string>();
  const seenLabels = new Set<string>();
  for (const rawKey of keys) {
    const key = canonicalizeSavedKey(rawKey, map);
    if (seenKeys.has(key)) continue;
    const pill = map.get(key);
    if (!pill) continue;
    const normLabel = normalizeBadgeLabel(pill.label);
    if (seenLabels.has(normLabel)) continue;
    seenKeys.add(key);
    seenLabels.add(normLabel);
    pills.push(pill);
  }
  return pills;
}

export function sanitizeCardBadges(
  listing: Listing,
  keys: string[],
): string[] {
  return resolveCardBadges(listing, keys).map((p) => p.key);
}

/** Default order: core utilities first, then furnishing, extra utilities, and interior amenities. */
export function defaultCardBadgeKeys(listing: Listing): string[] {
  return listingCardCandidates(listing).map((p) => p.key);
}

/**
 * Stored selection for publish and live edit.
 * null means defaults; [] stays empty. Drops removed non-amenity keys while
 * preserving the host's saved order for remaining amenities & utilities.
 */
export function draftCardBadgeKeys(listing: Listing): string[] {
  const candidates = listingCardCandidates(listing);
  const map = new Map(candidates.map((p) => [p.key, p]));
  const normalizedSaved = listing.cardBadges?.map((k) => canonicalizeSavedKey(k, map)) ?? null;
  return normalizeCardBadgeSelection(
    normalizedSaved,
    defaultCardBadgeKeys(listing),
    candidates.map((pill) => pill.key),
  );
}

/** Create wizard: every eligible amenity/utility badge, saved order first (dropping removed items), schema cap only. */
export function wizardCardBadgeKeys(listing: Listing): string[] {
  const candidates = listingCardCandidates(listing);
  const map = new Map(candidates.map((p) => [p.key, p]));
  const normalizedSaved = listing.cardBadges?.map((k) => canonicalizeSavedKey(k, map)) ?? null;
  return completeCardBadgeOrder(
    normalizedSaved,
    defaultCardBadgeKeys(listing),
    candidates.map((pill) => pill.key),
    CARD_BADGE_MAX,
  );
}

export function listingCardPills(listing: Listing): ListingAmberPill[] {
  if (listing.cardBadges != null) {
    const resolved = resolveCardBadges(listing, listing.cardBadges);
    if (resolved.length > 0 || listing.cardBadges.length === 0) {
      return resolved;
    }
    // Existing saved order contained only removed unit-fact keys; fall back to defaults.
    return listingCardCandidates(listing);
  }
  return listingCardCandidates(listing);
}

const ELECTRICITY_BADGE_KEYS = new Set(["solar", "power_24", "cuts"]);

/** The electricity pill derived from the listing_resolved electricity value. */
export function resolvedElectricityCardBadge(
  listing: Listing,
): ListingAmberPill | null {
  return (
    listingCoreUtilityPills(listing).find((pill) =>
      ELECTRICITY_BADGE_KEYS.has(pill.key),
    ) ?? null
  );
}

/**
 * Public card badges follow the host's saved amenity/utility order. If a
 * legacy saved selection predates an electricity override and omits the
 * effective electricity pill altogether, prepend it so power status stays clear.
 */
export function listingDisplayCardPills(listing: Listing): ListingAmberPill[] {
  const selected = listingCardPills(listing);
  const electricity = resolvedElectricityCardBadge(listing);
  if (!electricity || selected.some((pill) => pill.key === electricity.key)) {
    return selected;
  }
  return [electricity, ...selected];
}

export function sameBadgeKeys(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((key, i) => key === b[i]);
}

/**
 * Order a listing's interior amenity slugs to match the host's saved cardBadges
 * order (falling back to their original order for any unranked slugs).
 */
export function orderedListingAmenitySlugs(
  listing: Pick<Listing, "amenities" | "cardBadges">,
): string[] {
  const slugs = [...new Set((listing.amenities ?? []).filter(Boolean))];
  const saved = listing.cardBadges;
  if (!saved || saved.length === 0) return slugs;
  const rank = new Map<string, number>();
  saved.forEach((key, idx) => {
    if (key.startsWith("amenity:")) {
      const slug = key.slice("amenity:".length);
      if (!rank.has(slug)) rank.set(slug, idx);
    }
  });
  if (rank.size === 0) return slugs;
  return [...slugs].sort((a, b) => {
    const ra = rank.get(a);
    const rb = rank.get(b);
    if (ra != null && rb != null) return ra - rb;
    if (ra != null) return -1;
    if (rb != null) return 1;
    return 0;
  });
}

export function listingAmenityLabels(
  listing: Pick<Listing, "amenities" | "cardBadges">,
): string[] {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const slug of orderedListingAmenitySlugs(listing)) {
    const label = amenityLabel(slug).trim();
    if (!label) continue;
    const norm = label.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    labels.push(label);
  }
  return labels;
}
