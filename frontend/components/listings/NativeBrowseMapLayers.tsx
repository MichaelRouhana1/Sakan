import { memo, useMemo, useRef, type ComponentProps, type ComponentRef, type RefObject } from "react";
import { Studently } from "@/constants/theme";
import { CLUSTER_MAX_ZOOM, CLUSTER_RADIUS_PX } from "@/lib/mapClusters";
import type { MapPinGroup } from "@/lib/mapPinGroups";
import { campusPinSource, listingPinSources, pinCollection } from "@/lib/nativeBrowseMapPins";
import type { CampusMeta } from "@/types/listing";
import { nativeBrowseMapbox as Mapbox } from "./NativeBrowseMap";

type SDK = typeof import("@rnmapbox/maps");
type Source = ComponentRef<SDK["ShapeSource"]>;
type SourceProps = ComponentProps<SDK["ShapeSource"]>;
type SourcePress = NonNullable<SourceProps["onPress"]>;
type SymbolProps = ComponentProps<SDK["SymbolLayer"]>;
type SymbolStyle = NonNullable<SymbolProps["style"]>;
type LayerFilter = NonNullable<SymbolProps["filter"]>;

type PinActions = {
  listing: (groupId: string) => void;
  campus: (slug: string) => void;
  cluster: (lat: number, lng: number, zoom: number) => void;
  markPress: () => void;
};

const pillStretch = {
  scale: 1,
  stretchX: [[12, 24]] as [number, number][],
  stretchY: [[8, 10]] as [number, number][],
  content: [11, 4, 25, 15] as [number, number, number, number],
};
// @3x gold capsule, 22px tall. Caps (the rounded ends) stay fixed; only the middle stretches.
const featuredCapsule = {
  scale: 3,
  stretchX: [[33, 75]] as [number, number][],
  stretchY: [[32, 34]] as [number, number][],
  content: [32, 11, 76, 55] as [number, number, number, number],
};
// @3x 18px distance capsule. Same cap rule so the ends stay round.
const distanceCapsule = {
  scale: 3,
  stretchX: [[27, 57]] as [number, number][],
  stretchY: [[26, 28]] as [number, number][],
  content: [23, 11, 61, 43] as [number, number, number, number],
};
const images: NonNullable<ComponentProps<SDK["Images"]>["images"]> = {
  "price-pill": { image: require("@/assets/images/mapbox-browse/pill-white.png"), ...pillStretch },
  "selected-pill": { image: require("@/assets/images/mapbox-browse/pill-selected.png"), ...pillStretch },
  "featured-pill": { image: require("@/assets/images/mapbox-browse/pill-featured.png"), ...featuredCapsule },
  "featured-pill-selected": { image: require("@/assets/images/mapbox-browse/pill-featured-selected.png"), ...featuredCapsule },
  "campus-pill": { image: require("@/assets/images/mapbox-browse/pill-campus.png"), ...pillStretch },
  "distance-pill": { image: require("@/assets/images/mapbox-browse/pill-distance.png"), ...distanceCapsule },
  "distance-pill-featured": { image: require("@/assets/images/mapbox-browse/pill-distance-featured.png"), ...distanceCapsule },
  "price-pin": { image: require("@/assets/images/mapbox-browse/price-pin.png"), scale: 2 },
  "selected-pin": { image: require("@/assets/images/mapbox-browse/price-pin-selected.png"), scale: 2 },
  "campus-pin": { image: require("@/assets/images/mapbox-browse/campus-pin.png"), scale: 2 },
  "featured-crown": { image: require("@/assets/images/mapbox-browse/featured-crown.png"), scale: 3 },
  "featured-aura": { image: require("@/assets/images/mapbox-browse/featured-aura.png"), scale: 3 },
  "featured-gem": { image: require("@/assets/images/featured-pin-gem.png"), scale: 1 },
};

const fixedIcon: SymbolStyle = {
  iconAnchor: "bottom",
  iconAllowOverlap: true,
  iconIgnorePlacement: true,
  iconPitchAlignment: "viewport",
  iconRotationAlignment: "viewport",
};

function pillStyle(field: string, image: string, color: string, offsetY: number): SymbolStyle {
  const textSize = 12;
  return {
    ...fixedIcon,
    iconAnchor: "center",
    iconImage: image,
    iconTextFit: "width",
    iconTextFitPadding: [0, 1, 0, 1],
    textField: ["get", field],
    textAnchor: "center",
    textOffset: [0, offsetY / textSize],
    textSize,
    textFont: ["DIN Pro Bold", "Arial Unicode MS Bold"],
    textColor: color,
    textMaxWidth: 40,
    textAllowOverlap: true,
    textIgnorePlacement: true,
    textPitchAlignment: "viewport",
    textRotationAlignment: "viewport",
  };
}

function capsuleStyle(field: string, image: string, color: string, offsetY: number, textSize: number): SymbolStyle {
  return {
    ...pillStyle(field, image, color, offsetY),
    iconTextFitPadding: [0, 0, 0, 0],
    textOffset: [0, offsetY / textSize],
    textSize,
    textColor: color,
  };
}

const priceTag = pillStyle("priceLabel", "price-pill", Studently.color.ink, -51);
const selectedTag = pillStyle("priceLabel", "selected-pill", "#FFFFFF", -53);
const featuredTag = capsuleStyle("priceLabel", "featured-pill", "#24180B", -50, 12);
const selectedFeaturedTag = capsuleStyle("priceLabel", "featured-pill-selected", "#24180B", -52, 12);
const campusTag = pillStyle("campusLabel", "campus-pill", "#FFFFFF", -60);
const selectedCampusTag = pillStyle("campusLabel", "campus-pill", "#FFFFFF", -64);
// Crown center relative to the pill center: left -2.5 and top -9 on a 16×11.5 box.
// x = 5.5 - pillWidth/2, interpolated so it tracks short and long prices.
const crownOffset = [
  "interpolate",
  ["linear"],
  ["get", "pillWidth"],
  0,
  ["literal", [5.5, -64.25]],
  200,
  ["literal", [-94.5, -64.25]],
];
const crownStyle: SymbolStyle = {
  ...fixedIcon,
  iconAnchor: "center",
  iconImage: "featured-crown",
  iconOffset: crownOffset as unknown as number[],
  iconSize: 1,
};
const auraStyle: SymbolStyle = {
  ...fixedIcon,
  iconAnchor: "center",
  iconImage: "featured-aura",
  iconOffset: [0, -3],
  iconOpacity: 0.8,
  iconSize: 1,
};
const distanceStyle: SymbolStyle = {
  ...fixedIcon,
  iconAnchor: "center",
  iconImage: ["case", ["==", ["get", "featured"], true], "distance-pill-featured", "distance-pill"] as unknown as string,
  iconTextFit: "width",
  iconTextFitPadding: [0, 0, 0, 0],
  textField: ["get", "label"],
  textAnchor: "center",
  textOffset: [0, 0],
  textSize: 11,
  textFont: ["DIN Pro Medium", "Arial Unicode MS Regular"],
  textColor: ["case", ["==", ["get", "featured"], true], "#7A4F00", "#8E241A"] as unknown as string,
  textMaxWidth: 40,
  textAllowOverlap: true,
  textIgnorePlacement: true,
  textPitchAlignment: "viewport",
  textRotationAlignment: "viewport",
};
const clusterFilter: LayerFilter = ["has", "point_count"];
const clusterProperties = { listingCount: [["+", ["accumulated"], ["get", "listingCount"]], ["get", "memberCount"]] };
const hitbox = { width: 28, height: 28 };

export const NativeBrowseMapLayers = memo(function NativeBrowseMapLayers({
  groups,
  campuses,
  selectedGroupId,
  selectedCampusSlug,
  actions,
}: {
  groups: MapPinGroup[];
  campuses: CampusMeta[];
  selectedGroupId: string | null;
  selectedCampusSlug: string | null;
  actions: RefObject<PinActions>;
}) {
  const clusteredRef = useRef<Source>(null);
  const clusterRequest = useRef(0);
  const listings = useMemo(() => listingPinSources(groups), [groups]);
  const campusPins = useMemo(() => campusPinSource(campuses), [campuses]);
  const selected = selectedGroupId ? listings.byId.get(selectedGroupId) : undefined;
  const selection = useMemo(() => pinCollection(selected ? [selected] : []), [selected]);
  const excludedId = useMemo<LayerFilter>(() => ["!=", ["get", "groupId"], selectedGroupId ?? ""], [selectedGroupId]);
  const priceFilter = useMemo<LayerFilter>(() => ["all", ["!", clusterFilter], excludedId], [excludedId]);
  const campusFilter = useMemo<LayerFilter>(() => ["==", ["get", "campusSlug"], selectedCampusSlug ?? ""], [selectedCampusSlug]);
  const otherCampuses = useMemo<LayerFilter>(() => ["!", campusFilter], [campusFilter]);

  if (!Mapbox) return null;

  const onListingPress: SourcePress = ({ features }) => {
    const feature = features.find((hit) => typeof hit.properties?.groupId === "string" || hit.properties?.cluster_id != null);
    if (!feature || feature.geometry.type !== "Point") return;
    const request = ++clusterRequest.current;
    const groupId = feature.properties?.groupId;
    if (typeof groupId === "string") {
      actions.current.listing(groupId);
      return;
    }
    const source = clusteredRef.current;
    if (!source) return;
    actions.current.markPress();
    const [longitude, latitude] = feature.geometry.coordinates;
    void source.getClusterExpansionZoom(feature).then((zoom) => {
      if (request === clusterRequest.current && clusteredRef.current === source && Number.isFinite(zoom)) {
        actions.current.cluster(latitude, longitude, zoom);
      }
    }).catch(() => {
      // A tap can outlive the source when a search or a style change replaces it.
    });
  };

  const onCampusPress: SourcePress = ({ features }) => {
    const slug = features.find((feature) => typeof feature.properties?.campusSlug === "string")?.properties?.campusSlug;
    if (typeof slug === "string") {
      ++clusterRequest.current;
      actions.current.campus(slug);
    }
  };

  return (
    <>
      <Mapbox.Images images={images} />
      <Mapbox.ShapeSource
        ref={clusteredRef}
        id="browse-listing-places"
        shape={listings.regular}
        cluster
        clusterRadius={CLUSTER_RADIUS_PX}
        clusterMaxZoomLevel={CLUSTER_MAX_ZOOM}
        clusterProperties={clusterProperties}
        hitbox={hitbox}
        onPress={onListingPress}
      >
        <Mapbox.CircleLayer id="browse-place-cluster" slot="top" filter={clusterFilter} style={{
          circleColor: "#C23B2E", circleStrokeColor: "#FFFFFF", circleStrokeWidth: 2,
          circleRadius: ["step", ["get", "listingCount"], 15, 10, 19, 50, 24],
        }} />
        <Mapbox.SymbolLayer id="browse-place-cluster-count" slot="top" filter={clusterFilter} style={{
          textField: ["to-string", ["get", "listingCount"]], textSize: 13, textColor: "#FFFFFF",
          textFont: ["DIN Pro Bold", "Arial Unicode MS Bold"], textAllowOverlap: true, textIgnorePlacement: true,
        }} />
        <Mapbox.SymbolLayer id="browse-place-pin" slot="top" filter={priceFilter} style={{ ...fixedIcon, iconImage: "price-pin" }} />
        <Mapbox.SymbolLayer id="browse-place-price" slot="top" filter={priceFilter} style={priceTag} />
      </Mapbox.ShapeSource>
      <Mapbox.ShapeSource id="browse-campuses" shape={campusPins} hitbox={hitbox} onPress={onCampusPress}>
        <Mapbox.SymbolLayer id="browse-campus-pin" slot="top" filter={otherCampuses} style={{ ...fixedIcon, iconImage: "campus-pin", iconSize: 0.87 }} />
        <Mapbox.SymbolLayer id="browse-campus-label" slot="top" filter={otherCampuses} style={campusTag} />
        <Mapbox.SymbolLayer id="browse-selected-campus-pin" slot="top" filter={campusFilter} style={{ ...fixedIcon, iconImage: "campus-pin" }} />
        <Mapbox.SymbolLayer id="browse-selected-campus-label" slot="top" filter={campusFilter} style={selectedCampusTag} />
      </Mapbox.ShapeSource>
      <Mapbox.ShapeSource id="browse-featured-places" shape={listings.featured} hitbox={hitbox} onPress={onListingPress}>
        <Mapbox.SymbolLayer id="browse-featured-aura" slot="top" filter={excludedId} style={auraStyle} />
        <Mapbox.SymbolLayer id="browse-featured-gem" slot="top" filter={excludedId} style={{ ...fixedIcon, iconImage: "featured-gem" }} />
        <Mapbox.SymbolLayer id="browse-featured-price" slot="top" filter={excludedId} style={featuredTag} />
        <Mapbox.SymbolLayer id="browse-featured-crown" slot="top" filter={excludedId} style={crownStyle} />
      </Mapbox.ShapeSource>
      <Mapbox.ShapeSource id="browse-selected-place" shape={selection} hitbox={hitbox} onPress={onListingPress}>
        <Mapbox.SymbolLayer id="browse-selected-place-aura" slot="top" filter={["==", ["get", "featured"], true]} style={auraStyle} />
        <Mapbox.SymbolLayer id="browse-selected-place-pin" slot="top" style={{
          ...fixedIcon, iconImage: selected?.properties.featured ? "featured-gem" : "selected-pin", iconSize: 1.1,
        }} />
        <Mapbox.SymbolLayer id="browse-selected-place-price" slot="top" style={selected?.properties.featured ? selectedFeaturedTag : selectedTag} />
        <Mapbox.SymbolLayer id="browse-selected-place-crown" slot="top" filter={["==", ["get", "featured"], true]} style={crownStyle} />
      </Mapbox.ShapeSource>
    </>
  );
});

export const NativeBrowseDistance = memo(function NativeBrowseDistance({
  coordinate, label, featured,
}: { coordinate: { latitude: number; longitude: number }; label: string; featured: boolean }) {
  const shape = useMemo(() => ({
    type: "Feature" as const,
    geometry: { type: "Point" as const, coordinates: [coordinate.longitude, coordinate.latitude] },
    properties: { label, featured },
  }), [coordinate.latitude, coordinate.longitude, label, featured]);
  if (!Mapbox) return null;
  return (
    <Mapbox.ShapeSource id="browse-route-distance" shape={shape}>
      <Mapbox.SymbolLayer id="browse-route-distance-label" slot="top" style={distanceStyle} />
    </Mapbox.ShapeSource>
  );
});
