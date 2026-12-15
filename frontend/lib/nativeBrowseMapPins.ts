import type { Feature, FeatureCollection, Point } from "geojson";
import { campusPinLabel } from "@/lib/campusPinLabel";
import type { MapPinGroup } from "@/lib/mapPinGroups";
import type { CampusMeta } from "@/types/listing";

export type ListingPinProperties = {
  groupId: string;
  priceLabel: string;
  memberCount: number;
  featured: boolean;
  /** Logical width of the featured gold capsule, used to pin the crown to its top-left. */
  pillWidth?: number;
};

/** Border 1.5 + horizontal padding 9, each side. Matches the iOS featuredPill box. */
const FEATURED_PILL_CHROME = 21;
const FEATURED_PILL_MIN = 44;
const FEATURED_TEXT = 12;

/** Approximate DIN Pro Bold advances so the crown tracks the stretched capsule. */
export function featuredPillWidth(label: string): number {
  let em = 0;
  for (const ch of label) {
    if (ch === " " || ch === "·") em += 0.34;
    else if (ch === "," || ch === ".") em += 0.32;
    else em += 0.6;
  }
  return Math.max(FEATURED_PILL_MIN, Math.round(em * FEATURED_TEXT + FEATURED_PILL_CHROME));
}

export type CampusPinProperties = { campusSlug: string; campusLabel: string };

export function pinCollection<P>(features: Feature<Point, P>[]): FeatureCollection<Point, P> {
  return { type: "FeatureCollection", features };
}

export function listingPinSources(groups: MapPinGroup[]) {
  const regular: Feature<Point, ListingPinProperties>[] = [];
  const featured: Feature<Point, ListingPinProperties>[] = [];
  const byId = new Map<string, Feature<Point, ListingPinProperties>>();
  for (const group of groups) {
    if (!Number.isFinite(group.lat) || !Number.isFinite(group.lng)) continue;
    const price = `$${group.displayPriceUsd.toLocaleString("en-US")}`;
    const priceLabel = group.count > 1 ? `${price} · ${group.count}` : price;
    const feature: Feature<Point, ListingPinProperties> = {
      type: "Feature",
      id: group.id,
      geometry: { type: "Point", coordinates: [group.lng, group.lat] },
      properties: {
        groupId: group.id,
        priceLabel,
        memberCount: group.count,
        featured: Boolean(group.isFeatured),
        pillWidth: group.isFeatured ? featuredPillWidth(priceLabel) : undefined,
      },
    };
    (group.isFeatured ? featured : regular).push(feature);
    byId.set(group.id, feature);
  }
  return { regular: pinCollection(regular), featured: pinCollection(featured), byId };
}

export function campusPinSource(campuses: CampusMeta[]): FeatureCollection<Point, CampusPinProperties> {
  return pinCollection(campuses.filter(({ lat, lng }) => Number.isFinite(lat) && Number.isFinite(lng)).map((campus) => {
    const label = campusPinLabel(campus);
    return {
      type: "Feature",
      id: campus.slug,
      geometry: { type: "Point", coordinates: [campus.lng, campus.lat] },
      properties: { campusSlug: campus.slug, campusLabel: label.length > 30 ? `${label.slice(0, 29)}…` : label },
    };
  }));
}
