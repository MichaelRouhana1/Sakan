import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import {
  Animated,
  Dimensions,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  Line,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";
import { GeneralLoadingBlock } from "@/components/common/GeneralLoadingBlock";
import { BrowseMapMarker as Marker, BrowseMapRoute, BrowseMapSurface, hasNativeMapbox } from "@/components/listings/NativeBrowseMap";
import { NativeBrowseDistance, NativeBrowseMapLayers } from "@/components/listings/NativeBrowseMapLayers";
import { LText } from "@/components/lister/Typography";
import {
  ListingMapCarousel,
  mapCarouselOverlayHeight,
  MAP_CAROUSEL_CLOSE_H,
} from "@/components/listings/ListingMapCarousel";
import { SwapHorizIcon } from "@/components/icons/SwapHorizIcon";
import { CampusOffscreenArrow } from "@/components/listings/CampusOffscreenArrow";
import { StudentlyMapPin, STUDENTLY_CAMPUS_PIN } from "@/components/listings/StudentlyMapPin";
import { appleTabScrollInset } from "@/components/ui/Glass";
import { Studently } from "@/constants/theme";
import { useWalkingRoute } from "@/features/listings/useWalkingRoute";
import {
  buildPinClusterIndex,
  CLUSTER_MAX_ZOOM,
  clusterBubbleSize,
  idsInCluster,
  padBBox,
  queryVisibleFeatures,
  regionForExpansion,
  regionForListingFocus,
  regionToBBox,
  zoomFromLongitudeDelta,
  type MapBBox,
  type VisibleMapFeature,
} from "@/lib/mapClusters";
import { formatDistanceShort } from "@/lib/formatDistance";
import {
  groupListingsByPlace,
  type MapPinGroup,
} from "@/lib/mapPinGroups";
import {
  animateRegion,
  fitCoords,
  regionForMapboxFocus,
  regionFromZoom,
  type BrowseMapCamera,
  type BrowseMapRegion,
  type MapRegion,
} from "@/lib/nativeMapCamera";
import { BROWSE_MAP_DEFAULT_CENTER } from "@/lib/mapboxEnv";
import {
  OFFSCREEN_BEACON_SIZE,
  offscreenBeaconRect,
  offscreenEdgeBeacon,
  projectOnRegion,
  sameOffscreenBeacon,
  type AvoidRect,
  type OffscreenBeacon,
} from "@/lib/offscreenBeacon";
import { rentPriceTypeCompact } from "@/lib/rentPriceType";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { CampusMeta, Listing } from "@/types/listing";
import { campusPinLabel, CAMPUS_SWITCH_PROMPT } from "@/lib/campusPinLabel";

type Props = {
  listings: Listing[];
  campuses: CampusMeta[];
  universityMode?: boolean;
  loading?: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  fillContainer?: boolean;
  hintBottom?: number;
  onCarouselOpenChange?: (open: boolean) => void;
  onOpenListing?: (listing: Listing) => void;
  hoveredListingId?: string | null;
  hoverFlyListingId?: string | null;
  onHoverFlyComplete?: () => void;
  active?: boolean;
  /** When set in university mode, frame this campus instead of all pins. */
  focusCampusSlug?: string | null;
  /** Area / suggestion center — pan map (browse search). */
  focusPoint?: { lat: number; lng: number } | null;
  /** Open map with a specific listing pre-selected (mobile card map button). */
  focusListingRequest?: { id: string; nonce: number } | null;
  /** Confirm switch from an unselected campus pin. */
  onSelectCampus?: (campus: CampusMeta) => void;
  /** Settled map bounds in west, south, east, north order. */
  onViewportChange?: (bbox: MapBBox) => void;
};

const SETTLE_SLACK = 200;

function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

function resolveNearestCampus(
  listing: Listing | null | undefined,
  campuses: CampusMeta[],
): CampusMeta | null {
  if (!listing || campuses.length === 0) return null;
  if (listing.nearestCampusSlug) {
    const target = listing.nearestCampusSlug.toLowerCase();
    const hit = campuses.find((c) => c.slug.toLowerCase() === target);
    if (hit) return hit;
  }
  return campuses[0] ?? null;
}

type SheetState =
  | { kind: "none" }
  | { kind: "carousel"; listingId: string };

const MARKER_W = 88;
/** Matches the desktop price sprite: 4px pad, 22px pill, teardrop, tip at 72. */
const MARKER_H = 76;
const PIN_TIP_Y = 72;
const FEATURED_MARKER_W = 92;
const FEATURED_MARKER_H = 86;
const FEATURED_TIP_Y = 77;
const FEATURED_GEM_SOURCE = require("@/assets/images/featured-pin-gem.png");
const DIST_BADGE_W = 72;
const SELECTED_LINE = "#C23B2E";
const CLUSTER_FILL = "#C23B2E";
const ROUTE_COLOR = "#FF3B30";
const FEATURED_ROUTE_COLOR = "#E5A000";

function shortPriceLabel(amount: number): string {
  return `$${amount.toLocaleString("en-US")}`;
}

function ClusterBubble({ count }: { count: number }) {
  const size = clusterBubbleSize(count);
  return (
    <View
      style={[
        styles.clusterBubble,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
      collapsable={false}
      accessibilityElementsHidden
    >
      <LText
        variant="caption"
        style={[styles.clusterText, size >= 46 && styles.clusterTextLg]}
        numberOfLines={1}
      >
        {String(count)}
      </LText>
    </View>
  );
}

function hasCoords(
  listing: Listing,
): listing is Listing & { lng: number; lat: number } {
  return listing.lng != null && listing.lat != null;
}

function FeaturedCrown({
  reduceMotion,
}: {
  reduceMotion: boolean;
}) {
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      shimmer.setValue(0);
      return;
    }
    shimmer.setValue(0);
    const anim = Animated.sequence([
      Animated.delay(180),
      Animated.timing(shimmer, {
        toValue: 1,
        duration: 640,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [reduceMotion, shimmer]);

  const translateX = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [-22, 22],
  });

  return (
    <View style={styles.featuredCrown} pointerEvents="none">
      <Svg width={16} height={11.5} viewBox="0 0 22 16" fill="none">
        <Path
          d="M2.6 5.4 L7.2 8.7 L11 2.4 L14.8 8.7 L19.4 5.4 L17.6 12.6 L4.4 12.6 Z"
          fill="#F6BA24"
        />
        <Path d="M2.6 5.4 L7.2 8.7 L6.2 12.6 L4.4 12.6 Z" fill="#FFE885" />
        <Path d="M11 2.4 L7.2 8.7 L11 12.6 Z" fill="#FFF09C" />
        <Path d="M11 2.4 L14.8 8.7 L11 12.6 Z" fill="#E3970C" />
        <Path d="M19.4 5.4 L14.8 8.7 L15.8 12.6 L17.6 12.6 Z" fill="#D48204" />
        <Path
          d="M2.6 5.4 L7.2 8.7 L11 2.4 L14.8 8.7 L19.4 5.4 L17.6 12.6 L4.4 12.6 Z"
          stroke="#9C5A00"
          strokeWidth={0.9}
          strokeLinejoin="round"
        />
        <Rect
          x={4.1}
          y={12.1}
          width={13.8}
          height={2.4}
          rx={1.1}
          fill="#EAA20E"
          stroke="#9C5A00"
          strokeWidth={0.85}
        />
        <Line
          x1={5.0}
          y1={12.9}
          x2={17.0}
          y2={12.9}
          stroke="#FFF2A6"
          strokeWidth={0.65}
          strokeLinecap="round"
        />
        <Circle
          cx={2.3}
          cy={4.7}
          r={1.55}
          fill="#FFE885"
          stroke="#9C5A00"
          strokeWidth={0.8}
        />
        <Circle
          cx={11}
          cy={1.95}
          r={1.7}
          fill="#FFF2A6"
          stroke="#9C5A00"
          strokeWidth={0.8}
        />
        <Circle
          cx={19.7}
          cy={4.7}
          r={1.55}
          fill="#FFC938"
          stroke="#9C5A00"
          strokeWidth={0.8}
        />
      </Svg>
      {!reduceMotion ? (
        <View style={styles.featuredCrownShimmerClip}>
          <Animated.View
            style={[
              styles.featuredCrownShimmerBar,
              { transform: [{ translateX }, { rotate: "18deg" }] },
            ]}
          />
        </View>
      ) : null}
    </View>
  );
}

function FeaturedGroundRing({
  reduceMotion,
  markerId,
}: {
  reduceMotion: boolean;
  markerId: string;
}) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      pulse.setValue(0.5);
      return;
    }
    pulse.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: hasNativeMapbox,
          isInteraction: false,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: hasNativeMapbox,
          isInteraction: false,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, pulse]);

  const opacity = reduceMotion
    ? 0.78
    : pulse.interpolate({
        inputRange: [0, 1],
        outputRange: [0.42, 1],
      });
  const scale = reduceMotion
    ? 1
    : pulse.interpolate({
        inputRange: [0, 1],
        outputRange: [0.92, 1.06],
      });
  const gradId = `fg-ring-${markerId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.featuredGroundRing,
        {
          opacity,
          transform: [{ scale }],
        },
      ]}
    >
      <Svg width={34} height={13} viewBox="0 0 34 13" fill="none">
        <Defs>
          <RadialGradient
            id={gradId}
            cx="17"
            cy="6.5"
            rx="16.5"
            ry="6"
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0%" stopColor="#F5AE0C" stopOpacity="0.28" />
            <Stop offset="62%" stopColor="#F5B400" stopOpacity="0.48" />
            <Stop offset="84%" stopColor="#FFE074" stopOpacity="0.28" />
            <Stop offset="100%" stopColor="#F5B400" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Ellipse cx={17} cy={6.5} rx={16.5} ry={6} fill={`url(#${gradId})`} />
        <Ellipse
          cx={17}
          cy={6.5}
          rx={12.5}
          ry={4}
          fill="#F5B400"
          fillOpacity={0.14}
          stroke="#F5B400"
          strokeOpacity={0.55}
          strokeWidth={2.1}
        />
        <Ellipse
          cx={17}
          cy={6.5}
          rx={12.5}
          ry={4}
          stroke="#FFF099"
          strokeWidth={1.25}
          fill="none"
        />
      </Svg>
    </Animated.View>
  );
}

function PriceMarker({
  amount,
  count,
  selected = false,
  isFeatured = false,
  reduceMotion = false,
  markerId = "pin",
  onImageLoaded,
}: {
  amount: number;
  count: number;
  selected?: boolean;
  isFeatured?: boolean;
  reduceMotion?: boolean;
  markerId?: string;
  onImageLoaded?: () => void;
}) {
  const label =
    count > 1
      ? `${shortPriceLabel(amount)} · ${count}`
      : shortPriceLabel(amount);
  // Static views only — StudentlyMapPin's Animated.View blanks on iOS MapKit markers.
  // Paint order matches the desktop sprite: ink tail first, disc on top, so the
  // point tucks under the head instead of sitting on it as a separate arrow.
  const fill = selected ? "#C23B2E" : Studently.color.primary;
  const deep = selected ? "#8E241A" : Studently.color.ink;

  if (isFeatured) {
    return (
      <View
        style={styles.featuredMarkerSlot}
        accessibilityElementsHidden
        collapsable={false}
      >
        <View
          style={[
            styles.featuredMarkerStack,
            selected && styles.featuredMarkerStackSelected,
          ]}
          collapsable={false}
        >
          <View style={styles.featuredTagWrap} collapsable={false}>
            <View
              style={[
                styles.pricePill,
                styles.featuredPill,
                selected && styles.featuredPillSelected,
              ]}
            >
              <LText
                variant="caption"
                style={[styles.priceText, styles.featuredInk]}
                numberOfLines={1}
              >
                {label}
              </LText>
            </View>
            <FeaturedCrown reduceMotion={reduceMotion} />
          </View>
          <View style={styles.featuredGemWrap} collapsable={false}>
            <FeaturedGroundRing
              reduceMotion={reduceMotion}
              markerId={markerId}
            />
            <View style={styles.featuredTipShadow} pointerEvents="none" />
            <Image
              source={FEATURED_GEM_SOURCE}
              style={styles.featuredGem}
              resizeMode="contain"
              fadeDuration={0}
              onLoad={onImageLoaded}
            />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View
      style={styles.markerSlot}
      accessibilityElementsHidden
      collapsable={false}
    >
      <View
        style={[styles.markerBody, selected && styles.markerBodySelected]}
        collapsable={false}
      >
        <View
          style={[styles.pricePill, styles.listingPill, selected && styles.listingPillSelected]}
        >
          <LText
            variant="caption"
            style={[styles.priceText, selected && styles.priceTextSelected]}
            numberOfLines={1}
          >
            {label}
          </LText>
        </View>
        <Svg width={30} height={40} viewBox="0 0 30 40">
          <Path d="M6 26 L24 26 L15 40 Z" fill={deep} />
          <Circle cx={15} cy={16} r={15} fill={fill} />
          <Circle cx={15} cy={16} r={5} fill="#FFFFFF" />
        </Svg>
      </View>
    </View>
  );
}

function midpoint(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): { latitude: number; longitude: number } {
  return {
    latitude: (a.lat + b.lat) / 2,
    longitude: (a.lng + b.lng) / 2,
  };
}

function DistanceBadge({ label, featured = false }: { label: string; featured?: boolean }) {
  return (
    <View
      style={[styles.distanceBadge, featured && styles.distanceBadgeFeatured]}
      accessibilityElementsHidden
      collapsable={false}
    >
      <LText
        variant="caption"
        style={[styles.distanceBadgeText, featured && styles.distanceBadgeTextFeatured]}
        numberOfLines={1}
      >
        {label}
      </LText>
    </View>
  );
}

/** Thaw marker bitmaps briefly when the view key changes, then freeze. */
function useTracksViewChanges(deps: unknown[]): boolean {
  const [tracks, setTracks] = useState(true);
  useEffect(() => {
    setTracks(true);
    const t = setTimeout(() => setTracks(false), 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional deps list
  }, deps);
  return tracks;
}

function TrackedMarker({
  trackKey,
  forceTracks = false,
  freezeTracks = false,
  children,
  ...rest
}: ComponentProps<typeof Marker> & {
  trackKey: string;
  forceTracks?: boolean;
  freezeTracks?: boolean;
}) {
  const autoTracks = useTracksViewChanges([trackKey]);
  const tracksViewChanges = freezeTracks
    ? false
    : forceTracks || autoTracks;
  return (
    <Marker {...rest} tracksViewChanges={tracksViewChanges}>
      {children}
    </Marker>
  );
}

/** Stable lat/lng object refs — MapKit dislikes fresh coordinate objects every render. */
const PIN_COORD = new Map<string, { latitude: number; longitude: number }>();
function pinCoord(
  id: string,
  lat: number,
  lng: number,
): { latitude: number; longitude: number } {
  const prev = PIN_COORD.get(id);
  if (prev && prev.latitude === lat && prev.longitude === lng) return prev;
  const next = { latitude: lat, longitude: lng };
  PIN_COORD.set(id, next);
  return next;
}

const PIN_ANCHOR = { x: 0.5, y: PIN_TIP_Y / MARKER_H };
const PIN_CENTER_OFFSET = {
  x: 0,
  y: MARKER_H / 2 - PIN_TIP_Y,
};
const FEATURED_PIN_ANCHOR = { x: 0.5, y: FEATURED_TIP_Y / FEATURED_MARKER_H };
const FEATURED_PIN_CENTER_OFFSET = {
  x: 0,
  y: FEATURED_MARKER_H / 2 - FEATURED_TIP_Y,
};
const CLUSTER_ANCHOR = { x: 0.5, y: 0.5 };

const MAP_HEIGHT_COLLAPSED = 320;
const EMPTY_CAMPUSES: CampusMeta[] = [];

const PIN_SELECT_MIN_ZOOM = 16;
const PIN_SELECT_NEAR_ZOOM = 18;
const CAMPUS_ZOOM_BOOST_START_M = 400;
const CAMPUS_ZOOM_BOOST_FULL_M = 100;

function pinSelectZoomForCampusDistance(meters: number): number {
  if (meters >= CAMPUS_ZOOM_BOOST_START_M) return PIN_SELECT_MIN_ZOOM;
  if (meters <= CAMPUS_ZOOM_BOOST_FULL_M) return PIN_SELECT_NEAR_ZOOM;
  const t =
    (CAMPUS_ZOOM_BOOST_START_M - meters) /
    (CAMPUS_ZOOM_BOOST_START_M - CAMPUS_ZOOM_BOOST_FULL_M);
  return PIN_SELECT_MIN_ZOOM + t * (PIN_SELECT_NEAR_ZOOM - PIN_SELECT_MIN_ZOOM);
}

function expandedMapHeight(): number {
  const h = Dimensions.get("window").height;
  return Math.max(360, h - appleTabScrollInset - 148);
}

function regionAtZoom11(
  lat: number,
  lng: number,
  widthPx: number,
  heightPx: number,
): MapRegion {
  const longitudeDelta = (360 * widthPx) / (Math.pow(2, 11) * 256);
  return {
    latitude: lat,
    longitude: lng,
    longitudeDelta,
    latitudeDelta: longitudeDelta * (heightPx / Math.max(widthPx, 1)),
  };
}

function CarouselWindowLayer({
  fillContainer,
  open,
  children,
}: {
  fillContainer: boolean;
  open: boolean;
  children: ReactNode;
}) {
  if (!open) return null;

  return (
    <View
      style={[styles.sheetBelow, fillContainer && styles.sheetOverlay]}
      pointerEvents="box-none"
    >
      {children}
    </View>
  );
}

export const ListingBrowseMap = memo(function ListingBrowseMap({
  listings,
  campuses,
  universityMode = false,
  loading,
  expanded = false,
  onExpandedChange,
  fillContainer = false,
  hintBottom,
  onCarouselOpenChange,
  onOpenListing,
  focusCampusSlug = null,
  focusPoint = null,
  focusListingRequest = null,
  onSelectCampus,
  onViewportChange,
}: Props) {
  const mapRef = useRef<BrowseMapCamera | null>(null);
  const ignoreNextMapPress = useRef(false);
  const ignoreCampusPressRef = useRef(false);
  const flyStepRef = useRef<"idle" | "out" | "pan" | "in">("idle");
  const flyPanRef = useRef<MapRegion | null>(null);
  const flyInRef = useRef<MapRegion | null>(null);
  const flyTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const pendingRegionRef = useRef<BrowseMapRegion | null>(null);
  const reduceMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const heightAnim = useRef(new Animated.Value(MAP_HEIGHT_COLLAPSED)).current;
  const [sheet, setSheet] = useState<SheetState>({ kind: "none" });
  const [pendingCampusSlug, setPendingCampusSlug] = useState<string | null>(
    null,
  );
  const [mapReady, setMapReady] = useState(false);
  const [shellSize, setShellSize] = useState({ width: 0, height: 0 });
  /** True while animateToRegion fly runs — freeze marker tracks/coords churn. */
  const [cameraBusy, setCameraBusy] = useState(false);
  /** True while the user is actively panning or pinching — pause featured marker re-snapshots. */
  const [gestureMoving, setGestureMoving] = useState(false);
  const gestureMovingRef = useRef(false);

  // Expo Go / New Arch occasionally skips onMapReady; don't leave the mist overlay forever.
  useEffect(() => {
    if (mapReady || hasNativeMapbox) return;
    const t = setTimeout(() => setMapReady(true), 2500);
    return () => clearTimeout(t);
  }, [mapReady]);

  const win = Dimensions.get("window");
  const mapWidthPx = win.width;
  const mapHeightPx = fillContainer
    ? win.height
    : expanded
      ? expandedMapHeight()
      : MAP_HEIGHT_COLLAPSED;

  useEffect(() => {
    const to = expanded ? expandedMapHeight() : MAP_HEIGHT_COLLAPSED;
    Animated.timing(heightAnim, {
      toValue: to,
      duration: reduceMotion ? 0 : 300,
      useNativeDriver: false,
    }).start();
  }, [expanded, reduceMotion, heightAnim]);

  const mappable = useMemo(() => listings.filter(hasCoords), [listings]);

  const groups = useMemo(
    () => groupListingsByPlace(mappable),
    [mappable],
  );

  const clusterIndex = useMemo(
    () => (!hasNativeMapbox && groups.length > 0 ? buildPinClusterIndex(groups) : null),
    [groups],
  );

  const [mapRegion, setMapRegion] = useState<BrowseMapRegion | null>(null);
  const [campusBeacon, setCampusBeacon] = useState<OffscreenBeacon | null>(
    null,
  );
  const [listingBeacon, setListingBeacon] = useState<OffscreenBeacon | null>(
    null,
  );

  const visibleFeatures = useMemo((): VisibleMapFeature[] => {
    // Keep Supercluster while carousel open. Forcing all leaves + mass thaw
    // blanks pins then crashes MapKit on the next camera fly.
    if (!clusterIndex || !mapRegion) {
      if (hasNativeMapbox) return [];
      return groups.map((g) => ({
        kind: "leaf" as const,
        groupId: g.id,
        lat: g.lat,
        lng: g.lng,
      }));
    }
    const bbox = padBBox(mapRegion.bbox ?? regionToBBox(mapRegion));
    const zoom = zoomFromLongitudeDelta(mapRegion.longitudeDelta, mapWidthPx);
    return queryVisibleFeatures(clusterIndex, bbox, zoom);
  }, [clusterIndex, mapRegion, groups, mapWidthPx]);

  const visibleClusters = useMemo(
    () =>
      visibleFeatures.filter(
        (f): f is Extract<VisibleMapFeature, { kind: "cluster" }> =>
          f.kind === "cluster",
      ),
    [visibleFeatures],
  );

  /**
   * Cluster bubble Markers never unmount. Zoom fly used to drop them while
   * remounting leaves in one commit — MapKit native crash. Hidden slots park
   * off-map and stay mounted.
   */
  const clusterSlotsRef = useRef<
    Array<Extract<VisibleMapFeature, { kind: "cluster" }> & { hidden: boolean }>
  >([]);
  const clusterSlots = useMemo(() => {
    const live = visibleClusters.map((c) => ({ ...c, hidden: false }));
    const prev = clusterSlotsRef.current;
    const n = Math.max(prev.length, live.length);
    const next: Array<
      Extract<VisibleMapFeature, { kind: "cluster" }> & { hidden: boolean }
    > = [];
    for (let i = 0; i < n; i++) {
      if (live[i]) next.push(live[i]);
      else if (prev[i]) next.push({ ...prev[i], hidden: true });
    }
    clusterSlotsRef.current = next;
    return next;
  }, [visibleClusters]);

  /** Listing pins stay mounted; hide when covered by a cluster bubble. */
  const clusteredIds = useMemo(() => {
    const ids = new Set<string>();
    if (!clusterIndex || hasNativeMapbox) return ids;
    for (const cluster of visibleClusters) {
      for (const id of idsInCluster(clusterIndex, cluster.clusterId)) {
        ids.add(id);
      }
    }
    return ids;
  }, [clusterIndex, visibleClusters]);

  const carouselListings = useMemo(
    () =>
      [...mappable].sort((a, b) => {
        const rent = a.monthlyRentUsd - b.monthlyRentUsd;
        if (rent !== 0) return rent;
        return a.id.localeCompare(b.id);
      }),
    [mappable],
  );

  const selectedListing = useMemo(() => {
    if (sheet.kind !== "carousel") return null;
    return carouselListings.find((l) => l.id === sheet.listingId) ?? null;
  }, [sheet, carouselListings]);

  const selectedGroupId = useMemo(() => {
    if (sheet.kind !== "carousel") return null;
    for (const g of groups) {
      if (g.listings.some((l) => l.id === sheet.listingId)) return g.id;
    }
    return null;
  }, [sheet, groups]);

  const groupsById = useMemo(() => new Map(groups.map((group) => [group.id, group])), [groups]);

  const listingIdsKey = useMemo(
    () => mappable.map((l) => l.id).join(","),
    [mappable],
  );

  const [listingTracks, setListingTracks] = useState(true);
  const [featuredImageThaw, setFeaturedImageThaw] = useState(false);
  useEffect(() => {
    if (!mapReady || hasNativeMapbox) return;
    setListingTracks(true);
    const t = setTimeout(() => setListingTracks(false), 800);
    return () => clearTimeout(t);
  }, [mapReady, clusteredIds.size, selectedGroupId]);

  function onFeaturedGemLoaded() {
    setFeaturedImageThaw(true);
    setTimeout(() => setFeaturedImageThaw(false), 450);
  }

  const [clusterTracks, setClusterTracks] = useState(true);
  useEffect(() => {
    if (!mapReady || hasNativeMapbox) return;
    setClusterTracks(true);
    const t = setTimeout(() => setClusterTracks(false), 600);
    return () => clearTimeout(t);
  }, [mapReady]);

  function unlockCamera() {
    setCameraBusy(false);
  }

  const flyScheduleTokenRef = useRef(0);
  const lastFocusRef = useRef<{ id: string; t: number } | null>(null);

  const campusesKey = useMemo(
    () => campuses.map((c) => c.slug).join(","),
    [campuses],
  );

  useEffect(() => {
    setSheet({ kind: "none" });
  }, [listingIdsKey, campusesKey, universityMode]);

  const sheetOpen = sheet.kind !== "none";

  useEffect(() => {
    onCarouselOpenChange?.(sheetOpen);
  }, [sheetOpen, onCarouselOpenChange]);

  const focusCampus = useMemo(
    () => resolveNearestCampus(selectedListing, campuses),
    [selectedListing, campuses],
  );
  const beaconCampus = universityMode
    ? ((focusCampusSlug
        ? campuses.find((c) => c.slug === focusCampusSlug)
        : null) ??
      campuses[0] ??
      null)
    : null;
  const beaconCampusRef = useRef(beaconCampus);
  beaconCampusRef.current = beaconCampus;
  const selectedListingRef = useRef(selectedListing);
  selectedListingRef.current = selectedListing;
  const universityModeRef = useRef(universityMode);
  universityModeRef.current = universityMode;
  /** Pixels of map covered by the carousel, so the listing beacon stays in view. */
  const listingCoverRef = useRef(0);
  listingCoverRef.current =
    fillContainer && sheet.kind === "carousel"
      ? mapCarouselOverlayHeight(shellSize.width || mapWidthPx) +
        Math.max(insets.bottom, 12) +
        20
      : 0;

  const walkingRoute = useWalkingRoute({
    enabled: Boolean(universityMode && selectedListing && focusCampus),
    listingId: selectedListing?.id ?? null,
    campusSlug: focusCampus?.slug ?? null,
    from: focusCampus
      ? { lng: focusCampus.lng, lat: focusCampus.lat }
      : null,
    to:
      selectedListing?.lng != null && selectedListing.lat != null
        ? { lng: selectedListing.lng, lat: selectedListing.lat }
        : null,
  });

  const routeCoords = useMemo(() => {
    if (
      !universityMode ||
      !focusCampus ||
      !selectedListing ||
      walkingRoute?.status !== "ok" ||
      walkingRoute.coords.length < 2
    ) {
      return null;
    }
    return walkingRoute.coords.map((c) => ({
      latitude: c.lat,
      longitude: c.lng,
    }));
  }, [universityMode, focusCampus, selectedListing, walkingRoute]);

  const midpointCoord = useMemo(() => {
    if (!universityMode || !focusCampus || !selectedListing) return null;
    if (walkingRoute && walkingRoute.coords.length >= 2) {
      const mid = walkingRoute.coords[Math.floor(walkingRoute.coords.length / 2)];
      return { latitude: mid.lat, longitude: mid.lng };
    }
    return midpoint(
      { lat: focusCampus.lat, lng: focusCampus.lng },
      { lat: selectedListing.lat, lng: selectedListing.lng },
    );
  }, [universityMode, focusCampus, selectedListing, walkingRoute]);

  const midpointLabel = useMemo(() => {
    if (!selectedListing) return null;
    let dist =
      walkingRoute?.status === "ok"
        ? walkingRoute.distanceM
        : selectedListing.distanceMeters;
    if (
      dist == null &&
      focusCampus &&
      selectedListing.lat != null &&
      selectedListing.lng != null
    ) {
      dist = calculateDistanceMeters(
        focusCampus.lat,
        focusCampus.lng,
        selectedListing.lat,
        selectedListing.lng,
      );
    }
    return formatDistanceShort(dist);
  }, [selectedListing, focusCampus, walkingRoute]);

  const routeIsFeatured = Boolean(selectedListing?.isFeatured);
  const [distTracks, setDistTracks] = useState(true);
  useEffect(() => {
    if (hasNativeMapbox) return;
    setDistTracks(true);
    const t = setTimeout(() => setDistTracks(false), 700);
    return () => clearTimeout(t);
  }, [midpointLabel, routeIsFeatured]);

  function clearFlyTimers() {
    for (const t of flyTimersRef.current) clearTimeout(t);
    flyTimersRef.current = [];
  }

  function commitRegion(region: BrowseMapRegion) {
    setMapRegion(region);
    onViewportChange?.(region.bbox ?? regionToBBox(region));
  }

  function flushPendingRegion() {
    if (pendingRegionRef.current) {
      commitRegion(pendingRegionRef.current);
      pendingRegionRef.current = null;
      return;
    }
    if (flyInRef.current) {
      setMapRegion(flyInRef.current);
    }
  }

  function cancelFly(opts?: { keepBusy?: boolean }) {
    clearFlyTimers();
    const wasFlying = flyStepRef.current !== "idle";
    flyStepRef.current = "idle";
    if (wasFlying) flushPendingRegion();
    flyPanRef.current = null;
    flyInRef.current = null;
    if (!opts?.keepBusy) setCameraBusy(false);
  }

  function scheduleAnim(region: MapRegion, durationMs: number) {
    animateRegion(mapRef.current, region, durationMs);
  }

  function flyWithMapbox(target: MapRegion) {
    const duration = reduceMotion ? 0 : 650;
    cancelFly({ keepBusy: true });
    setCameraBusy(true);
    pendingRegionRef.current = null;
    flyStepRef.current = "in";
    flyInRef.current = target;
    mapRef.current?.flyToRegion?.(target, duration);
    flyTimersRef.current.push(setTimeout(() => {
      flyStepRef.current = "idle";
      flushPendingRegion();
      flyInRef.current = null;
      unlockCamera();
    }, duration + SETTLE_SLACK));
  }

  function applyEdgeBeacons(region: MapRegion, width: number, height: number) {
    const chromeAvoid: AvoidRect[] = [
      { left: width - 62, top: 0, right: width, bottom: 58 },
    ];
    const beaconOpts = {
      size: OFFSCREEN_BEACON_SIZE,
      hideInset: 16,
      pad: { top: 16, left: 14, bottom: 24, right: 14 },
    };

    let campusNext: OffscreenBeacon | null = null;
    const campus = beaconCampusRef.current;
    if (!universityModeRef.current || !campus || width < 40 || height < 40) {
      setCampusBeacon((prev) => (prev ? null : prev));
    } else {
      const pt = projectOnRegion(campus, region, { width, height });
      campusNext = offscreenEdgeBeacon(pt, { width, height }, {
        ...beaconOpts,
        avoid: chromeAvoid,
      });
      setCampusBeacon((prev) =>
        sameOffscreenBeacon(prev, campusNext) ? prev : campusNext,
      );
    }

    const listing = selectedListingRef.current;
    if (
      !listing ||
      listing.lat == null ||
      listing.lng == null ||
      width < 40 ||
      height < 40
    ) {
      setListingBeacon((prev) => (prev ? null : prev));
      return;
    }
    const cover = listingCoverRef.current;
    const viewH = Math.max(height - cover, 1);
    const listingPt = projectOnRegion(
      { lat: listing.lat, lng: listing.lng },
      region,
      { width, height },
    );
    const listingNext = offscreenEdgeBeacon(
      listingPt,
      { width, height: viewH },
      {
        ...beaconOpts,
        avoid: campusNext
          ? [...chromeAvoid, offscreenBeaconRect(campusNext)]
          : chromeAvoid,
      },
    );
    setListingBeacon((prev) =>
      sameOffscreenBeacon(prev, listingNext) ? prev : listingNext,
    );
  }

  useEffect(() => {
    if (!mapRegion) {
      setCampusBeacon(null);
      setListingBeacon(null);
      return;
    }
    applyEdgeBeacons(
      mapRegion,
      shellSize.width || mapWidthPx,
      shellSize.height || mapHeightPx,
    );
  }, [
    mapRegion,
    shellSize.width,
    shellSize.height,
    universityMode,
    beaconCampus,
    selectedListing,
    fillContainer,
    sheet.kind,
    insets.bottom,
    mapWidthPx,
    mapHeightPx,
  ]);

  useEffect(() => {
    return () => clearFlyTimers();
  }, []);

  useEffect(() => {
    if (!mapReady) return;
    if (focusCampusSlug || focusPoint || focusListingRequest) return;
    if (groups.length === 0 && !(universityMode && campuses.length > 0)) {
      return;
    }
    const coords = groups.map((g) => ({
      latitude: g.lat,
      longitude: g.lng,
    }));
    if (universityMode && campuses.length > 0) {
      for (const c of campuses) {
        coords.push({ latitude: c.lat, longitude: c.lng });
      }
    }
    if (coords.length === 0) return;

    const delay = expanded ? 320 : 80;
    const t = setTimeout(() => {
      const duration = expanded ? 0 : 400;
      fitCoords(
        mapRef.current,
        coords,
        { top: 48, right: 36, bottom: 56, left: 36 },
        duration,
        mapWidthPx,
        mapHeightPx,
      );
    }, delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- avoid re-fit on sheet / array identity churn
  }, [
    mapReady,
    listingIdsKey,
    campusesKey,
    universityMode,
    expanded,
    focusCampusSlug,
    focusPoint?.lat,
    focusPoint?.lng,
    focusListingRequest,
  ]);

  useEffect(() => {
    if (!mapReady || !universityMode || !focusCampusSlug || focusListingRequest) return;
    const campus = campuses.find((c) => c.slug === focusCampusSlug);
    if (!campus) return;
    focusCampusOnMap(campus);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fly when campus target changes
  }, [
    mapReady,
    universityMode,
    focusCampusSlug,
    campuses.find((c) => c.slug === focusCampusSlug)?.lng,
    campuses.find((c) => c.slug === focusCampusSlug)?.lat,
    focusListingRequest,
  ]);

  useEffect(() => {
    setPendingCampusSlug(null);
  }, [focusCampusSlug, universityMode]);

  useEffect(() => {
    if (!mapReady || !focusPoint || focusCampusSlug || focusListingRequest) return;
    const target = regionForListingFocus(
      focusPoint.lat,
      focusPoint.lng,
      mapWidthPx,
      mapHeightPx,
      0,
      14,
    );
    scheduleAnim(target, 450);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fly when area/point target changes
  }, [mapReady, focusPoint?.lat, focusPoint?.lng, focusCampusSlug, focusListingRequest]);

  function markMarkerPress() {
    ignoreNextMapPress.current = true;
    setTimeout(() => {
      ignoreNextMapPress.current = false;
    }, 400);
  }

  function focusCampusOnMap(campus: CampusMeta) {
    const target = regionForListingFocus(
      campus.lat,
      campus.lng,
      mapWidthPx,
      mapHeightPx,
      0,
      PIN_SELECT_MIN_ZOOM,
    );
    if (hasNativeMapbox) {
      flyWithMapbox(target);
      return;
    }
    const current = mapRegion;
    const outLat = current
      ? Math.min(
          Math.max(current.latitudeDelta, target.latitudeDelta) * 2.2,
          0.35,
        )
      : 0;
    const outLng = current
      ? Math.min(
          Math.max(current.longitudeDelta, target.longitudeDelta) * 2.2,
          0.35,
        )
      : 0;

    cancelFly({ keepBusy: true });
    setCameraBusy(true);
    pendingRegionRef.current = null;

    if (reduceMotion || !current) {
      flyStepRef.current = "in";
      flyInRef.current = target;
      scheduleAnim(target, reduceMotion ? 0 : 420);
      const tOnly = setTimeout(() => {
        if (flyStepRef.current === "in") {
          flyStepRef.current = "idle";
          flushPendingRegion();
          flyInRef.current = null;
          const tUnlock = setTimeout(() => setCameraBusy(false), 220);
          flyTimersRef.current.push(tUnlock);
        }
      }, (reduceMotion ? 0 : 420) + SETTLE_SLACK);
      flyTimersRef.current.push(tOnly);
      return;
    }

    const zoomedOut: MapRegion = {
      latitude: current.latitude,
      longitude: current.longitude,
      latitudeDelta: outLat,
      longitudeDelta: outLng,
    };
    flyPanRef.current = {
      latitude: target.latitude,
      longitude: target.longitude,
      latitudeDelta: outLat,
      longitudeDelta: outLng,
    };
    flyInRef.current = target;
    flyStepRef.current = "out";
    scheduleAnim(zoomedOut, 320);

    const t1 = setTimeout(() => {
      if (flyStepRef.current !== "out" || !flyPanRef.current) return;
      flyStepRef.current = "pan";
      scheduleAnim(flyPanRef.current, 450);
      const t2 = setTimeout(() => {
        if (flyStepRef.current !== "pan" || !flyInRef.current) return;
        flyStepRef.current = "in";
        scheduleAnim(flyInRef.current, 380);
        const t3 = setTimeout(() => {
          if (flyStepRef.current === "in") {
            flyStepRef.current = "idle";
            flushPendingRegion();
            flyInRef.current = null;
            const tUnlock = setTimeout(() => setCameraBusy(false), 220);
            flyTimersRef.current.push(tUnlock);
          }
        }, 380 + SETTLE_SLACK);
        flyTimersRef.current.push(t3);
      }, 450 + SETTLE_SLACK);
      flyTimersRef.current.push(t2);
    }, 320 + SETTLE_SLACK);
    flyTimersRef.current.push(t1);
  }

  function focusListingOnMap(listing: Listing) {
    if (listing.lat == null || listing.lng == null) return;
    const overlayH =
      mapCarouselOverlayHeight(mapWidthPx) +
      Math.max(insets.bottom, 12) +
      MAP_CAROUSEL_CLOSE_H +
      28;
    let zoom = 16;
    if (universityMode) {
      const campus = resolveNearestCampus(listing, campuses);
      if (campus) {
        const distM =
          listing.distanceMeters ??
          calculateDistanceMeters(
            campus.lat,
            campus.lng,
            listing.lat,
            listing.lng,
          );
        zoom = pinSelectZoomForCampusDistance(distM);
      }
    }
    const target = hasNativeMapbox
      ? regionForMapboxFocus(
          listing.lat, listing.lng, shellSize.width || mapWidthPx, shellSize.height || mapHeightPx,
          fillContainer ? overlayH : 0, Math.max(zoom - 1, CLUSTER_MAX_ZOOM + 1),
        )
      : regionForListingFocus(listing.lat, listing.lng, mapWidthPx, mapHeightPx, overlayH, zoom);
    const current = mapRegion;
    const outLat = current
      ? Math.min(
          Math.max(current.latitudeDelta, target.latitudeDelta) * 2.2,
          0.35,
        )
      : 0;
    const outLng = current
      ? Math.min(
          Math.max(current.longitudeDelta, target.longitudeDelta) * 2.2,
          0.25,
        )
      : 0;

    const now = Date.now();
    if (
      lastFocusRef.current &&
      lastFocusRef.current.id === listing.id &&
      now - lastFocusRef.current.t < 400
    ) {
      return;
    }
    lastFocusRef.current = { id: listing.id, t: now };

    if (hasNativeMapbox) {
      flyWithMapbox(target);
      return;
    }

    cancelFly({ keepBusy: true });
    setCameraBusy(true);

    if (reduceMotion || !current) {
      flyStepRef.current = "in";
      flyInRef.current = target;
      scheduleAnim(target, reduceMotion ? 0 : 420);
      const tOnly = setTimeout(() => {
        if (flyStepRef.current === "in") {
          flyStepRef.current = "idle";
          flushPendingRegion();
          flyInRef.current = null;
          const tUnlock = setTimeout(() => unlockCamera(), 220);
          flyTimersRef.current.push(tUnlock);
        }
      }, (reduceMotion ? 0 : 420) + SETTLE_SLACK);
      flyTimersRef.current.push(tOnly);
      return;
    }

    // 3-step fly. cameraBusy freezes clustering region until settle.
    const zoomedOut: MapRegion = {
      latitude: current.latitude,
      longitude: current.longitude,
      latitudeDelta: outLat,
      longitudeDelta: outLng,
    };
    flyPanRef.current = {
      latitude: target.latitude,
      longitude: target.longitude,
      latitudeDelta: outLat,
      longitudeDelta: outLng,
    };
    flyInRef.current = target;
    flyStepRef.current = "out";
    scheduleAnim(zoomedOut, 320);

    const t1 = setTimeout(() => {
      if (flyStepRef.current !== "out" || !flyPanRef.current) return;
      flyStepRef.current = "pan";
      scheduleAnim(flyPanRef.current, 450);
      const t2 = setTimeout(() => {
        if (flyStepRef.current !== "pan" || !flyInRef.current) return;
        flyStepRef.current = "in";
        scheduleAnim(flyInRef.current, 380);
        const t3 = setTimeout(() => {
          if (flyStepRef.current === "in") {
            flyStepRef.current = "idle";
            flushPendingRegion();
            flyPanRef.current = null;
            flyInRef.current = null;
            const tUnlock = setTimeout(() => unlockCamera(), 220);
            flyTimersRef.current.push(tUnlock);
          }
        }, 380 + SETTLE_SLACK);
        flyTimersRef.current.push(t3);
      }, 450 + SETTLE_SLACK);
      flyTimersRef.current.push(t2);
    }, 320 + SETTLE_SLACK);
    flyTimersRef.current.push(t1);
  }

  function openCarousel(listingId: string, fly = true) {
    if (fly) setCameraBusy(true);
    setSheet({ kind: "carousel", listingId });
    if (!fly) return;
    const listing = mappable.find((l) => l.id === listingId);
    if (!listing) {
      setCameraBusy(false);
      return;
    }
    const token = ++flyScheduleTokenRef.current;
    const t = setTimeout(() => {
      if (flyScheduleTokenRef.current !== token) return;
      focusListingOnMap(listing);
    }, 160);
    flyTimersRef.current.push(t);
  }

  const handledFocusNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!focusListingRequest || !mapReady) return;
    if (handledFocusNonceRef.current === focusListingRequest.nonce) return;
    const listing = mappable.find((item) => item.id === focusListingRequest.id);
    if (!listing) return;
    handledFocusNonceRef.current = focusListingRequest.nonce;
    openCarousel(listing.id, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- openCarousel consumes latest mappable/region
  }, [focusListingRequest, mapReady, mappable]);

  function onGroupPress(group: MapPinGroup) {
    markMarkerPress();
    const listing = group.listings[0];
    if (!listing) return;
    openCarousel(listing.id, hasNativeMapbox || universityMode);
  }

  function onClusterPress(
    feature: Extract<VisibleMapFeature, { kind: "cluster" }>,
  ) {
    markMarkerPress();
    const aspect =
      mapRegion && mapRegion.longitudeDelta > 0
        ? mapRegion.latitudeDelta / mapRegion.longitudeDelta
        : 1;
    const next = regionForExpansion(
      feature.lat,
      feature.lng,
      feature.expansionZoom + (hasNativeMapbox ? 1 : 0),
      mapWidthPx,
      aspect,
    );
    cancelFly();
    scheduleAnim(next, reduceMotion ? 0 : 400);
  }

  function startMapGesture() {
    if (hasNativeMapbox) {
      if (flyStepRef.current !== "idle") cancelFly();
      return;
    }
    cancelFly();
    if (!gestureMovingRef.current) {
      gestureMovingRef.current = true;
      setGestureMoving(true);
    }
  }

  function onRegionChange(region: BrowseMapRegion) {
    if (!gestureMovingRef.current && flyStepRef.current === "idle") {
      gestureMovingRef.current = true;
      setGestureMoving(true);
    }
    applyEdgeBeacons(region, shellSize.width || mapWidthPx, shellSize.height || mapHeightPx);
  }

  function onRegionChangeComplete(region: BrowseMapRegion) {
    if (gestureMovingRef.current) {
      gestureMovingRef.current = false;
      setGestureMoving(false);
    }
    // Keep the previous cluster set and fetch viewport during a staged fly-to.
    if (flyStepRef.current !== "idle") {
      pendingRegionRef.current = region;
      return;
    }
    commitRegion(region);
  }

  function dismissCarousel() {
    cancelFly();
    setSheet({ kind: "none" });
    setPendingCampusSlug(null);
  }

  function onMapPress() {
    if (ignoreNextMapPress.current) {
      ignoreNextMapPress.current = false;
      return;
    }
    dismissCarousel();
  }

  function openListingDetail(listing: Listing) {
    if (onOpenListing) {
      onOpenListing(listing);
      return;
    }
    router.push({
      pathname: "/(renter)/listing/[id]",
      params: { id: listing.id },
    });
  }

  const pinActions = {
    listing(groupId: string) {
      const group = groupsById.get(groupId);
      if (group) onGroupPress(group);
    },
    campus(slug: string) {
      markMarkerPress();
      if (campuses.length > 1 && onSelectCampus && slug !== focusCampusSlug) setPendingCampusSlug(slug);
    },
    cluster(lat: number, lng: number, zoom: number) {
      cancelFly();
      const width = shellSize.width || mapWidthPx;
      const height = shellSize.height || mapHeightPx;
      scheduleAnim(regionFromZoom(lat, lng, Math.min(zoom + 0.35, 22) + 1, width, height), reduceMotion ? 0 : 400);
    },
    markPress: markMarkerPress,
  };
  const pinActionsRef = useRef(pinActions);
  pinActionsRef.current = pinActions;
  const pendingCampus = pendingCampusSlug ? campuses.find((campus) => campus.slug === pendingCampusSlug) : null;

  const canToggleExpand = Boolean(onExpandedChange);
  const focusedTarget = focusListingRequest
    ? mappable.find((item) => item.id === focusListingRequest.id) ?? null
    : null;
  const firstCenter = focusedTarget ?? groups[0] ?? campuses[0];
  const initialRegion = regionAtZoom11(
    firstCenter?.lat ?? BROWSE_MAP_DEFAULT_CENTER.lat,
    firstCenter?.lng ?? BROWSE_MAP_DEFAULT_CENTER.lng,
    mapWidthPx,
    mapHeightPx,
  );

  return (
    <View
      style={[
        styles.root,
        fillContainer ? styles.rootFill : expanded && styles.rootExpanded,
      ]}
    >
      <Animated.View
        style={[
          styles.mapShell,
          fillContainer ? styles.mapShellFill : { height: heightAnim },
        ]}
        collapsable={false}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setShellSize({ width, height });
        }}
      >
        {!mapReady || loading ? (
          <GeneralLoadingBlock
            layout="stack"
            size={64}
            state="searching"
            label={loading ? "Updating map…" : "Loading map…"}
            style={styles.mapLoading}
          />
        ) : null}
        {groups.length === 0 && !(universityMode && campuses.length > 0) && mapReady && !loading ? (
          <View style={styles.emptyOverlay}>
            <LText variant="subtitle">No pins on the map</LText>
            <LText variant="body" tone="muted" style={styles.emptyBody}>
              {listings.length > 0
                ? "These listings don’t have a location pin yet. Switch to List to browse them."
                : "Nothing matches these filters. Try another city or campus."}
            </LText>
          </View>
        ) : null}

        <BrowseMapSurface
          ref={mapRef}
          width={shellSize.width || mapWidthPx}
          height={shellSize.height || mapHeightPx}
          initialRegion={initialRegion}
          initialMapboxCenter={campuses[0] ?? groups[0] ?? BROWSE_MAP_DEFAULT_CENTER}
          ornamentBottom={fillContainer ? Math.max(insets.bottom, 12) + 20 : 8}
          onReady={() => setMapReady(true)}
          onPress={onMapPress}
          onGestureStart={startMapGesture}
          onRegionChange={onRegionChange}
          onRegionChangeComplete={onRegionChangeComplete}
        >
          {routeCoords ? (
            <BrowseMapRoute
              coordinates={routeCoords}
              color={routeIsFeatured ? FEATURED_ROUTE_COLOR : ROUTE_COLOR}
            />
          ) : null}

          {hasNativeMapbox ? (
            <>
              <NativeBrowseMapLayers
                groups={groups}
                campuses={universityMode ? campuses : EMPTY_CAMPUSES}
                selectedGroupId={selectedGroupId}
                selectedCampusSlug={pendingCampusSlug ?? focusCampusSlug}
                actions={pinActionsRef}
              />
              {universityMode && midpointLabel && midpointCoord ? (
                <NativeBrowseDistance coordinate={midpointCoord} label={midpointLabel} featured={routeIsFeatured} />
              ) : null}
            </>
          ) : <>
          {universityMode
            ? campuses.map((campus) => {
                const selected = campus.slug === focusCampusSlug;
                const canSwitch =
                  campuses.length > 1 && Boolean(onSelectCampus) && !selected;
                const pending =
                  pendingCampusSlug === campus.slug && canSwitch;
                return (
                  <TrackedMarker
                    key={`campus-${campus.slug}`}
                    trackKey={`campus-${campus.slug}-${selected ? "on" : "off"}-${pending ? "ask" : "idle"}`}
                    freezeTracks={cameraBusy && !pending}
                    forceTracks={pending}
                    coordinate={pinCoord(
                      `campus-${campus.slug}`,
                      campus.lat,
                      campus.lng,
                    )}
                    anchor={{ x: 0.5, y: 1 }}
                    zIndex={selected || pending ? 80 : 50}
                    tappable={canSwitch}
                    onPress={() => {
                      if (ignoreCampusPressRef.current) {
                        ignoreCampusPressRef.current = false;
                        return;
                      }
                      if (!canSwitch) return;
                      markMarkerPress();
                      setPendingCampusSlug(campus.slug);
                    }}
                    accessibilityLabel={
                      canSwitch
                        ? `${campusPinLabel(campus)} campus. Double tap to switch.`
                        : `${campusPinLabel(campus)} campus`
                    }
                  >
                    <View style={styles.campusNamed} pointerEvents="box-none">
                      <View
                        style={[
                          styles.campusNameChip,
                          selected && styles.campusNameChipOn,
                        ]}
                      >
                        <LText
                          variant="caption"
                          style={[
                            styles.campusNameText,
                            selected && styles.campusNameTextOn,
                          ]}
                          numberOfLines={1}
                        >
                          {campusPinLabel(campus)}
                        </LText>
                      </View>
                      <View style={styles.campusPinSlot} pointerEvents="box-none">
                        <StudentlyMapPin
                          variant="campus"
                          dropped
                          selected={selected}
                        />
                        {pending ? (
                          <View
                            style={styles.campusSwitch}
                            accessibilityRole="toolbar"
                            accessibilityLabel={CAMPUS_SWITCH_PROMPT}
                          >
                            <SwapHorizIcon size={18} color="#121826" />
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Switch to this campus"
                              hitSlop={6}
                              onPress={() => {
                                ignoreCampusPressRef.current = true;
                                ignoreNextMapPress.current = true;
                                onSelectCampus?.(campus);
                                setPendingCampusSlug(null);
                              }}
                              style={({ pressed }) => [
                                styles.campusSwitchBtn,
                                styles.campusSwitchYes,
                                pressed && styles.campusSwitchBtnPressed,
                              ]}
                            >
                              <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Keep current campus"
                              hitSlop={6}
                              onPress={() => {
                                ignoreCampusPressRef.current = true;
                                ignoreNextMapPress.current = true;
                                setPendingCampusSlug(null);
                              }}
                              style={({ pressed }) => [
                                styles.campusSwitchBtn,
                                styles.campusSwitchNo,
                                pressed && styles.campusSwitchBtnPressed,
                              ]}
                            >
                              <Ionicons name="close" size={15} color="#121826" />
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  </TrackedMarker>
                );
              })
            : null}

          {groups.map((group) => {
                if (clusteredIds.has(group.id)) return null;
                const selected = selectedGroupId === group.id;
                const isFeatured = Boolean(group.isFeatured);
                const tracksFeatured =
                  !cameraBusy &&
                  !gestureMoving &&
                  (!reduceMotion || listingTracks || featuredImageThaw);
                const a11y =
                  group.count > 1
                    ? `${group.count} listings from ${shortPriceLabel(group.displayPriceUsd)}`
                    : `${group.listings[0]?.area ?? "Listing"}, ${shortPriceLabel(group.displayPriceUsd)}`;
                return (
                  <Marker
                    key={group.id}
                    identifier={group.id}
                    coordinate={pinCoord(group.id, group.lat, group.lng)}
                    anchor={isFeatured ? FEATURED_PIN_ANCHOR : PIN_ANCHOR}
                    centerOffset={
                      isFeatured
                        ? FEATURED_PIN_CENTER_OFFSET
                        : PIN_CENTER_OFFSET
                    }
                    zIndex={isFeatured ? 250 : 1}
                    tappable
                    tracksViewChanges={
                      isFeatured ? tracksFeatured : listingTracks
                    }
                    onPress={() => onGroupPress(group)}
                    accessibilityLabel={isFeatured ? `Featured listing, ${a11y}` : a11y}
                  >
                    <PriceMarker
                      amount={group.displayPriceUsd}
                      count={group.count}
                      selected={selected}
                      isFeatured={isFeatured}
                      reduceMotion={reduceMotion}
                      markerId={group.id}
                      onImageLoaded={isFeatured ? onFeaturedGemLoaded : undefined}
                    />
                  </Marker>
                );
              })}

          {clusterSlots.map((cluster, slot) => {
            const parked = cluster.hidden;
            if (parked) return null;
            return (
              <Marker
                key={`cluster-slot-${slot}`}
                identifier={`cluster-slot-${slot}`}
                coordinate={pinCoord(
                  `cluster-slot-${slot}`,
                  cluster.lat,
                  cluster.lng,
                )}
                anchor={CLUSTER_ANCHOR}
                zIndex={120}
                tappable
                tracksViewChanges={clusterTracks}
                onPress={() => onClusterPress(cluster)}
                accessibilityLabel={`${cluster.pointCount} places — tap to zoom`}
              >
                <ClusterBubble count={cluster.pointCount} />
              </Marker>
            );
          })}

          {universityMode && midpointLabel && midpointCoord ? (
            <Marker
              identifier="campus-distance"
              coordinate={midpointCoord}
              anchor={{ x: 0.5, y: 0.5 }}
              zIndex={200}
              tracksViewChanges={!cameraBusy && distTracks}
              tappable={false}
              accessibilityElementsHidden
            >
              <DistanceBadge label={midpointLabel} featured={routeIsFeatured} />
            </Marker>
          ) : null}
          </>}
        </BrowseMapSurface>

        {hasNativeMapbox && pendingCampus ? (
          <View style={[styles.nativeCampusSwitch, { top: fillContainer ? insets.top + 60 : 12 }]} accessibilityRole="toolbar">
            <LText variant="caption" numberOfLines={1} style={styles.nativeCampusSwitchLabel}>{campusPinLabel(pendingCampus)}</LText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Switch to this campus"
              style={[styles.campusSwitchBtn, styles.campusSwitchYes]}
              hitSlop={6}
              onPress={() => {
                onSelectCampus?.(pendingCampus);
                setPendingCampusSlug(null);
              }}
            >
              <Ionicons name="checkmark" size={15} color="#FFFFFF" />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Keep current campus"
              style={[styles.campusSwitchBtn, styles.campusSwitchNo]}
              hitSlop={6}
              onPress={() => setPendingCampusSlug(null)}
            >
              <Ionicons name="close" size={15} color="#121826" />
            </Pressable>
          </View>
        ) : null}

        {canToggleExpand ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={expanded ? "Collapse map" : "Expand map"}
            onPress={() => onExpandedChange?.(!expanded)}
            style={styles.expandBtn}
            hitSlop={8}
          >
            <Ionicons
              name={expanded ? "contract-outline" : "expand-outline"}
              size={20}
              color={Studently.color.primary}
            />
          </Pressable>
        ) : null}
        {campusBeacon && beaconCampus ? (
          <CampusOffscreenArrow
            x={campusBeacon.x}
            y={campusBeacon.y}
            angleDeg={campusBeacon.angleDeg}
            accessibilityLabel={`Show ${campusPinLabel(beaconCampus)} on the map`}
            onPress={() => {
              const current = mapRegion;
              if (!current) return;
              scheduleAnim(
                {
                  ...current,
                  latitude: beaconCampus.lat,
                  longitude: beaconCampus.lng,
                },
                reduceMotion ? 0 : 500,
              );
            }}
          />
        ) : null}
        {listingBeacon && selectedListing ? (
          <CampusOffscreenArrow
            tone="danger"
            x={listingBeacon.x}
            y={listingBeacon.y}
            angleDeg={listingBeacon.angleDeg}
            accessibilityLabel={
              selectedListing.title
                ? `Show ${selectedListing.title} on the map`
                : "Show selected listing on the map"
            }
            onPress={() => {
              const current = mapRegion;
              const listing = selectedListing;
              if (!current || listing.lat == null || listing.lng == null) {
                return;
              }
              const height = shellSize.height || mapHeightPx;
              const cover = listingCoverRef.current;
              const shift =
                height > 0
                  ? (cover / (2 * height)) * current.latitudeDelta
                  : 0;
              scheduleAnim(
                {
                  ...current,
                  latitude: listing.lat - shift,
                  longitude: listing.lng,
                },
                reduceMotion ? 0 : 500,
              );
            }}
          />
        ) : null}
      </Animated.View>

      {!sheetOpen ? (
        <View
          style={
            fillContainer
              ? [
                  styles.hintOverlay,
                  hintBottom !== undefined ? { bottom: hintBottom } : null,
                ]
              : styles.hintBar
          }
          accessibilityRole="text"
          pointerEvents="none"
        >
          <LText variant="caption" tone="muted">
            Tap a pin or cluster for details
          </LText>
        </View>
      ) : null}

      <CarouselWindowLayer
        fillContainer={fillContainer}
        open={sheet.kind === "carousel" && !!selectedListing}
      >
        {sheet.kind === "carousel" && selectedListing ? (
          <ListingMapCarousel
            listings={carouselListings}
            selectedId={selectedListing.id}
            onIndexChange={(listingId) => openCarousel(listingId, true)}
            onDismiss={dismissCarousel}
            onPressCard={openListingDetail}
            bottomInset={Math.max(insets.bottom, 12) + 20}
          />
        ) : null}
      </CarouselWindowLayer>
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    gap: 10,
    marginBottom: 8,
  },
  rootExpanded: {
    flex: 1,
    marginBottom: 0,
  },
  rootFill: {
    flex: 1,
    marginBottom: 0,
    gap: 0,
    position: "relative",
  },
  mapShell: {
    borderRadius: Studently.radius.lg,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: Studently.color.bgWash,
    position: "relative",
  },
  mapShellFill: {
    flex: 1,
    borderRadius: 0,
    borderWidth: 0,
    position: "relative",
    overflow: "hidden",
  },
  map: { ...StyleSheet.absoluteFill },
  expandBtn: {
    position: "absolute",
    top: 10,
    right: 10,
    zIndex: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.94)",
    borderWidth: 1,
    borderColor: Studently.color.border,
    shadowColor: "#121826",
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  markerSlot: {
    width: MARKER_W,
    height: MARKER_H,
    alignItems: "center",
  },
  markerBody: {
    marginTop: 7,
    alignItems: "center",
    transformOrigin: "center bottom",
  },
  markerBodySelected: {
    transform: [{ scale: 1.06 }],
  },
  listingPill: {
    height: 22,
    maxWidth: MARKER_W - 8,
    marginBottom: 3,
    paddingHorizontal: 9,
    paddingVertical: 0,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    shadowColor: "#121826",
    shadowOpacity: 0.22,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  listingPillSelected: {
    backgroundColor: Studently.color.ink,
    borderColor: Studently.color.ink,
  },
  priceTextSelected: {
    color: "#FFFFFF",
  },
  pricePill: {
    minHeight: 22,
    maxWidth: MARKER_W - 4,
    backgroundColor: Studently.color.surface,
    borderWidth: 1,
    borderColor: Studently.color.border,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Studently.radius.sm,
    marginBottom: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  priceText: {
    ...rentPriceTypeCompact,
    color: Studently.color.ink,
  },
  featuredMarkerSlot: {
    width: FEATURED_MARKER_W,
    height: FEATURED_MARKER_H,
    alignItems: "center",
    justifyContent: "flex-end",
  },
  featuredMarkerStack: {
    position: "absolute",
    bottom: FEATURED_MARKER_H - FEATURED_TIP_Y - 6.5,
    alignItems: "center",
  },
  featuredMarkerStackSelected: {
    transform: [{ scale: 1.06 }],
  },
  featuredTagWrap: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  featuredPill: {
    minWidth: 44,
    minHeight: 22,
    marginBottom: 0,
    paddingHorizontal: 9,
    paddingVertical: 2,
    backgroundColor: "#FFFFFF",
    borderColor: "#DDA124",
    borderWidth: 1.5,
    borderRadius: 999,
    shadowColor: "#8A5A00",
    shadowOpacity: 0.18,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  featuredPillSelected: {
    borderColor: "#B37400",
    borderWidth: 2,
  },
  featuredInk: {
    color: "#24180B",
    fontFamily: Studently.type.bodyBold,
  },
  featuredCrown: {
    position: "absolute",
    top: -9,
    left: -2.5,
    width: 16,
    height: 11.5,
    transform: [{ rotate: "-23deg" }],
    zIndex: 2,
  },
  featuredCrownShimmerClip: {
    position: "absolute",
    top: 2,
    left: 3,
    right: 3,
    bottom: 1,
    overflow: "hidden",
    borderRadius: 2,
  },
  featuredCrownShimmerBar: {
    position: "absolute",
    top: -4,
    bottom: -4,
    width: 6,
    backgroundColor: "rgba(255, 255, 255, 0.78)",
  },
  featuredGemWrap: {
    width: 38,
    height: 44,
    alignItems: "center",
    justifyContent: "flex-start",
  },
  featuredGem: {
    width: 30,
    height: 37,
    zIndex: 2,
  },
  featuredGroundRing: {
    position: "absolute",
    bottom: 0,
    width: 34,
    height: 13,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 0,
  },
  featuredTipShadow: {
    position: "absolute",
    bottom: 5,
    width: 10,
    height: 3.5,
    borderRadius: 5,
    backgroundColor: "rgba(120, 62, 0, 0.36)",
    zIndex: 1,
  },
  clusterBubble: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: CLUSTER_FILL,
    borderWidth: 2.5,
    borderColor: "#FFFFFF",
    shadowColor: "#121826",
    shadowOpacity: 0.28,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  clusterText: {
    color: "#FFFFFF",
    fontFamily: Studently.type.bodyBold,
    fontSize: 13,
  },
  clusterTextLg: {
    fontSize: 15,
  },
  sheetBelow: {
    gap: 6,
  },
  hintBar: {
    alignItems: "center",
    paddingVertical: 4,
  },
  hintOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 88,
    alignItems: "center",
    zIndex: 400,
  },
  sheetOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 450,
  },
  distanceBadge: {
    minHeight: 22,
    maxWidth: DIST_BADGE_W,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: Studently.color.surface,
    borderWidth: 1.5,
    borderColor: SELECTED_LINE,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#121826",
    shadowOpacity: 0.16,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  distanceBadgeFeatured: {
    borderColor: "#D49B00",
  },
  distanceBadgeText: {
    color: "#8E241A",
    fontFamily: Studently.type.bodySemi,
    fontSize: 11,
  },
  distanceBadgeTextFeatured: {
    color: "#7A4F00",
  },
  campusNamed: {
    alignItems: "center",
    overflow: "visible",
  },
  campusNameChip: {
    maxWidth: 120,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: "#C4A574",
    marginBottom: 4,
  },
  campusNameChipOn: {
    backgroundColor: "#121826",
  },
  campusNameText: {
    color: "#2A1F14",
    fontFamily: Studently.type.bodySemi,
    fontSize: 11,
    textAlign: "center",
  },
  campusNameTextOn: {
    color: "#FFFFFF",
  },
  campusPinSlot: {
    width: STUDENTLY_CAMPUS_PIN.width,
    height: STUDENTLY_CAMPUS_PIN.height,
    position: "relative",
    overflow: "visible",
  },
  campusSwitch: {
    position: "absolute",
    left: STUDENTLY_CAMPUS_PIN.width + 2,
    top: STUDENTLY_CAMPUS_PIN.headCenterY - 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingLeft: 8,
    paddingRight: 3,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#121826",
    shadowColor: "#121826",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  campusSwitchBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  campusSwitchYes: {
    backgroundColor: "#121826",
  },
  campusSwitchNo: {
    backgroundColor: "#EEF1F6",
  },
  campusSwitchBtnPressed: {
    opacity: 0.82,
  },
  nativeCampusSwitch: {
    position: "absolute",
    alignSelf: "center",
    maxWidth: "86%",
    zIndex: 350,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    padding: 6,
    paddingLeft: 12,
    borderRadius: 20,
    backgroundColor: Studently.color.surface,
    elevation: 6,
  },
  nativeCampusSwitchLabel: { flexShrink: 1 },
  mapLoading: {
    ...StyleSheet.absoluteFill,
    zIndex: 200,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Studently.color.primaryMist,
  },
  emptyOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 300,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 40,
    backgroundColor: "rgba(255,255,255,0.92)",
  },
  emptyBody: { textAlign: "center" },
});
