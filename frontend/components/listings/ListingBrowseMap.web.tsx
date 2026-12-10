import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { GeneralLoadingBlock } from "@/components/common/GeneralLoadingBlock";
import { LText } from "@/components/lister/Typography";
import { appleTabScrollInset } from "@/components/ui/Glass";
import { Studently } from "@/constants/theme";
import {
  buildPinClusterIndex,
  CLUSTER_MAX_ZOOM,
  clusterBubbleSize,
  padBBox,
  queryVisibleFeatures,
  type MapBBox,
  type PinClusterIndex,
  type VisibleMapFeature,
} from "@/lib/mapClusters";
import { formatDistanceShort } from "@/lib/formatDistance";
import {
  groupListingsByPlace,
  mapPinPriceLabel,
  type MapPinGroup,
} from "@/lib/mapPinGroups";
import { useWalkingRoute } from "@/features/listings/useWalkingRoute";
import { MAP_TOKEN_MISSING_COPY } from "@/lib/mapboxEnv";
import { getWebMapPinRendererSelection, markWebMapPinRenderer } from "@/lib/webMapPinRenderer.web";
import { WebMapLayerRenderer } from "@/lib/webMapLayers.web";
import { webMapDisplayGroups } from "@/lib/webMapDisplayGroups.web";
import { WebMapCamera, type WebCameraIntent } from "@/lib/webMapCamera.web";
import { useStableWebMapCampuses, useStableWebMapListings, webMapIdentityKey } from "@/lib/webMapData.web";
import {
  campusPinHtml,
  clusterBubbleHtml,
  createStudentlyMap,
  destroyStudentlyMap,
  distanceBadgeHtml,
  distanceBadgeOnPath,
  FEATURED_MAP_PIN_Z_INDEX,
  loadMapbox,
  makeMarker,
  pricePinHtml,
  resolveFeaturedGemUrls,
  resolveUniPopupSide,
  setCampusRoute,
  toLngLat,
  type AmberPopupSide,
  type MapboxGL,
  type MapboxMap,
  type Marker,
} from "@/lib/studentlyMapbox.web";
import { CampusOffscreenArrow } from "@/components/listings/CampusOffscreenArrow";
import { campusPinLabel, CAMPUS_SWITCH_PROMPT } from "@/lib/campusPinLabel";
import {
  OFFSCREEN_BEACON_SIZE,
  offscreenBeaconRect,
  offscreenEdgeBeacon,
  sameOffscreenBeacon,
  type AvoidRect,
  type OffscreenBeacon,
} from "@/lib/offscreenBeacon";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { useBreakpoint } from "@/lib/breakpoints";
import { DesktopMapPinPopup, MapPinListingCarousel } from "@/components/listings/MapPinListingCarousel.web";
import { ListingMapCarousel, mapCarouselOverlayHeight } from "@/components/listings/ListingMapCarousel";
import type { CampusMeta, Listing } from "@/types/listing";

type Props = {
  listings: Listing[];
  campuses: CampusMeta[];
  universityMode?: boolean;
  loading?: boolean;
  /** Geographic search intent only; property filters/results cannot refit. */
  mapLocationKey?: string;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  fillContainer?: boolean;
  onCarouselOpenChange?: (open: boolean) => void;
  onOpenListing?: (listing: Listing) => void;
  onSelectedListingChange?: (id: string | null) => void;
  hoveredListingId?: string | null;
  /** Sidebar hover that passed the commit ring — drives uni-mode camera. */
  hoverFlyListingId?: string | null;
  onHoverFlyComplete?: () => void;
  /** Picked campus — fly camera here (zoom-out / pan / zoom-in). */
  focusCampusSlug?: string | null;
  /** Area / suggestion center — pan map (browse search). */
  focusPoint?: { lat: number; lng: number } | null;
  /** Open map with a specific listing pre-selected (mobile card map button). */
  focusListingRequest?: { id: string; nonce: number } | null;
  /** When pane is shown after keep-alive hide, trigger resize. */
  active?: boolean;
  /** Lift the “tap a pin” hint above the mobile List pill. */
  hintBottom?: number;
  /** Confirm switch from an unselected campus pin. */
  onSelectCampus?: (campus: CampusMeta) => void;
};

type MarkerRec = {
  marker: Marker;
  key?: string;
  html?: string;
  cluster?: Extract<VisibleMapFeature, { kind: "cluster" }>;
  group?: MapPinGroup;
  campusBound?: boolean;
};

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
  | { kind: "preview"; listingId: string };

function hasCoords(
  listing: Listing,
): listing is Listing & { lng: number; lat: number } {
  return listing.lng != null && listing.lat != null;
}

const MAP_HEIGHT_COLLAPSED = 320;
// Space for the desktop card, pointer, and the selected price marker above its tip.
const DESKTOP_PREVIEW_TOP_ROOM = 410;
const PIN_SELECT_MIN_ZOOM = 16;
/** One level past the last zoom that still draws a cluster, so a selected place is its own pin. */
const CAROUSEL_PIN_ZOOM = CLUSTER_MAX_ZOOM + 1;

function carouselPinZoom(zoom: number): number {
  return Math.max(zoom, CAROUSEL_PIN_ZOOM);
}
const PIN_SELECT_ZOOM_IN_MS = 550;
const PIN_SELECT_PAN_MS = 350;
const CAMPUS_ZOOM_BOOST_START_M = 400;
const CAMPUS_ZOOM_BOOST_FULL_M = 100;
const PIN_SELECT_NEAR_ZOOM = 18;
const HOVER_CAM_LOCK_MS = 600;
const HOVER_ZOOM_OUT_DELTA = 1.25;
const HOVER_ZOOM_OUT_MS = 650;
const HOVER_ZOOM_IN_MS = 700;
const HOVER_ZOOM_OUT_MIN = 8;

function pinSelectZoomForCampusDistance(meters: number): number {
  if (meters >= CAMPUS_ZOOM_BOOST_START_M) return PIN_SELECT_MIN_ZOOM;
  if (meters <= CAMPUS_ZOOM_BOOST_FULL_M) return PIN_SELECT_NEAR_ZOOM;
  const t =
    (CAMPUS_ZOOM_BOOST_START_M - meters) /
    (CAMPUS_ZOOM_BOOST_START_M - CAMPUS_ZOOM_BOOST_FULL_M);
  return PIN_SELECT_MIN_ZOOM + t * (PIN_SELECT_NEAR_ZOOM - PIN_SELECT_MIN_ZOOM);
}

/** Zoom out enough that current view + dest pin both fit; nearby pins still get a small pullback. */
function mapHasSize(map: MapboxMap): boolean {
  const el = map.getContainer?.();
  return Boolean(el && el.clientWidth > 8 && el.clientHeight > 8);
}

function hoverOutZoom(
  map: MapboxMap,
  gl: MapboxGL,
  dest: [number, number],
): number {
  const current = map.getZoom();
  const minPullback = current - HOVER_ZOOM_OUT_DELTA;
  if (
    !Number.isFinite(dest[0]) ||
    !Number.isFinite(dest[1]) ||
    !mapHasSize(map)
  ) {
    return Math.max(HOVER_ZOOM_OUT_MIN, minPullback);
  }
  try {
    const view = map.getBounds();
    let fitZoom = current;
    if (view) {
      const span = new gl.LngLatBounds(view.getSouthWest(), view.getNorthEast());
      span.extend(dest);
      const el = map.getContainer();
      const pad = Math.min(
        72,
        Math.max(8, Math.floor(Math.min(el.clientWidth, el.clientHeight) / 6)),
      );
      const fitted = map.cameraForBounds(span, {
        padding: pad,
        maxZoom: current,
      });
      if (typeof fitted?.zoom === "number") fitZoom = fitted.zoom;
    }
    return Math.max(HOVER_ZOOM_OUT_MIN, Math.min(minPullback, fitZoom));
  } catch {
    return Math.max(HOVER_ZOOM_OUT_MIN, minPullback);
  }
}

/**
 * Camera center that holds the pin in the middle of the map still visible
 * above the carousel. The shift is in degrees at the final zoom. A pixel
 * offset on the zoomed-out pan would throw the camera kilometers off the pin.
 */
function centerAboveCarousel(
  dest: [number, number],
  zoom: number,
  width: number,
  height: number,
): [number, number] {
  const cover = mapCarouselOverlayHeight(width) + 20;
  const visibleBottom = Math.max(height * 0.34, height - cover);
  const pinFromTop = visibleBottom * 0.5;
  const offsetY = pinFromTop - height / 2;
  const world = 512 * Math.pow(2, zoom);
  const lat = dest[1];
  const sin = Math.sin((lat * Math.PI) / 180);
  const mercY = 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI);
  const nextY = mercY - offsetY / world;
  const nextLat = (180 / Math.PI) * Math.atan(Math.sinh(Math.PI - 2 * Math.PI * nextY));
  return [dest[0], nextLat];
}

function flyZoomOutPanIn(
  map: MapboxMap,
  gl: MapboxGL | null,
  dest: [number, number],
  targetZoom: number,
  reduceMotion: boolean,
  intent: WebCameraIntent,
  offset?: [number, number],
): void {
  if (!Number.isFinite(dest[0]) || !Number.isFinite(dest[1])) return;
  const shift = offset ? { offset } : {};
  if (reduceMotion || !mapHasSize(map)) {
    try {
      intent.run([(eventData) => map.easeTo({
        center: dest,
        zoom: targetZoom,
        ...shift,
        duration: reduceMotion ? 0 : 420,
      }, eventData)]);
    } catch {
      /* map not ready */
    }
    return;
  }
  const outZoom = gl
    ? hoverOutZoom(map, gl, dest)
    : Math.max(HOVER_ZOOM_OUT_MIN, map.getZoom() - HOVER_ZOOM_OUT_DELTA);
  intent.run([
    (data) => map.easeTo({ zoom: outZoom, duration: HOVER_ZOOM_OUT_MS }, data),
    (data) => map.easeTo({ center: dest, ...shift, duration: PIN_SELECT_PAN_MS }, data),
    (data) => map.easeTo({ center: dest, zoom: targetZoom, ...shift, duration: HOVER_ZOOM_IN_MS }, data),
  ]);
}

function expandedMapHeight(): number {
  const h = Dimensions.get("window").height;
  return Math.max(360, h - appleTabScrollInset - 148);
}

function mapBBox(map: MapboxMap): MapBBox | null {
  const b = map.getBounds();
  if (!b) return null;
  return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
}

/**
 * Web browse map — Mapbox GL loaded client-side only (Expo SSR safe).
 */
export function ListingBrowseMap({
  listings: incomingListings,
  campuses: incomingCampuses,
  universityMode = false,
  loading,
  mapLocationKey = "initial",
  expanded = false,
  onExpandedChange,
  fillContainer = false,
  onCarouselOpenChange,
  onOpenListing,
  onSelectedListingChange,
  hoveredListingId = null,
  hoverFlyListingId = null,
  onHoverFlyComplete,
  focusCampusSlug = null,
  focusPoint = null,
  focusListingRequest = null,
  active = true,
  hintBottom,
  onSelectCampus,
}: Props) {
  const listings = useStableWebMapListings(incomingListings);
  const campuses = useStableWebMapCampuses(incomingCampuses);
  const layerMode = useMemo(() => getWebMapPinRendererSelection().renderer === "layers", []);
  const layerRendererRef = useRef<WebMapLayerRenderer | null>(null);
  const layerActivateGroupRef = useRef<((id: string) => void) | null>(null);
  const mobileWeb = useBreakpoint() !== "desktop";
  const mobileWebRef = useRef(mobileWeb);
  mobileWebRef.current = mobileWeb;
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapboxMap | null>(null);
  const cameraRef = useRef<WebMapCamera | null>(null);
  const focusIntentRef = useRef<{ key: string; intent: WebCameraIntent; started: boolean } | null>(null);
  const fitIntentKeyRef = useRef<string | null>(null);
  const mapboxRef = useRef<MapboxGL | null>(null);
  const clusterIndexRef = useRef<PinClusterIndex | null>(null);
  const listingMarkersRef = useRef<Map<string, MarkerRec>>(new Map());
  const featuredVisibilityRef = useRef<IntersectionObserver | null>(null);
  const clusterMarkersRef = useRef<Map<number, MarkerRec>>(new Map());
  const overlayBadgeRef = useRef<Marker | null>(null);
  const ignoreNextMapClickUntil = useRef(0);
  const stickyPreviewListingIdRef = useRef<string | null>(null);
  const moveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const universityModeRef = useRef(universityMode);
  universityModeRef.current = universityMode;
  const campusesRef = useRef(campuses);
  campusesRef.current = campuses;
  const walkingPathRef = useRef<{
    listingId: string;
    coords: { lat: number; lng: number }[];
    featured: boolean;
  } | null>(null);
  const uniCameraRanForListingRef = useRef<string | null>(null);
  const hoverCamLockUntilRef = useRef(0);
  const onHoverFlyCompleteRef = useRef(onHoverFlyComplete);
  onHoverFlyCompleteRef.current = onHoverFlyComplete;
  const onSelectCampusRef = useRef(onSelectCampus);
  onSelectCampusRef.current = onSelectCampus;
  const focusCampusSlugRef = useRef(focusCampusSlug);
  focusCampusSlugRef.current = focusCampusSlug;
  const reduceMotion = useReducedMotion();
  const reduceMotionRef = useRef(reduceMotion);
  reduceMotionRef.current = reduceMotion;
  const heightAnim = useRef(new Animated.Value(MAP_HEIGHT_COLLAPSED)).current;

  const [sheet, setSheet] = useState<SheetState>({ kind: "none" });
  const [mobileCardInset, setMobileCardInset] = useState(0);
  const [pendingCampusSlug, setPendingCampusSlug] = useState<string | null>(
    null,
  );
  /** Survives brief sheet flicker during zoom/popup replace — drives walking route. */
  const [routeListingId, setRouteListingId] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [tokenMissing, setTokenMissing] = useState(false);
  const [visibleFeatures, setVisibleFeatures] = useState<VisibleMapFeature[]>(
    [],
  );
  const [campusBeacon, setCampusBeacon] = useState<OffscreenBeacon | null>(
    null,
  );
  const [listingBeacon, setListingBeacon] = useState<OffscreenBeacon | null>(
    null,
  );
  const sheetKindRef = useRef(sheet.kind);
  sheetKindRef.current = sheet.kind;
  const fillContainerRef = useRef(fillContainer);
  fillContainerRef.current = fillContainer;

  const dismissPreview = useCallback((cancelCamera = true) => {
    if (cancelCamera) cameraRef.current?.cancel();
    stickyPreviewListingIdRef.current = null;
    uniCameraRanForListingRef.current = null;
    setRouteListingId(null);
    setSheet({ kind: "none" });
    setPendingCampusSlug(null);
  }, []);

  const selectPreviewListing = useCallback((id: string) => {
    stickyPreviewListingIdRef.current = id;
    setRouteListingId(id);
    setSheet((prev) => prev.kind === "preview" && prev.listingId === id ? prev : { kind: "preview", listingId: id });
  }, []);

  useEffect(() => {
    window._studentlyDismissPreview = dismissPreview;
    return () => {
      window._studentlyDismissPreview = null;
    };
  }, []);

  useEffect(() => {
    if (fillContainer || mapReady) {
      mapRef.current?.resize();
      return;
    }
    const to = expanded ? expandedMapHeight() : MAP_HEIGHT_COLLAPSED;
    Animated.timing(heightAnim, {
      toValue: to,
      duration: reduceMotion ? 0 : 300,
      useNativeDriver: false,
    }).start(() => {
      mapRef.current?.resize();
    });
  }, [expanded, fillContainer, mapReady, reduceMotion, heightAnim]);

  useEffect(() => {
    if (!active || !mapReady) return;
    // Let the kept-alive pane's visible layout commit before measuring Mapbox.
    const frame = requestAnimationFrame(() => mapRef.current?.resize());
    return () => cancelAnimationFrame(frame);
  }, [active, mapReady]);

  useEffect(() => {
    if (!active && mobileWeb) dismissPreview();
    // Desktop keeps its existing preview behavior while parked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, mobileWeb]);

  useEffect(() => {
    if (!active) cameraRef.current?.cancel();
  }, [active]);

  const mappable = useMemo(() => listings.filter(hasCoords), [listings]);
  const appCarouselListings = useMemo(
    () =>
      [...mappable].sort((a, b) => {
        const rent = a.monthlyRentUsd - b.monthlyRentUsd;
        if (rent !== 0) return rent;
        return a.id.localeCompare(b.id);
      }),
    [mappable],
  );
  const mappableRef = useRef(mappable);
  mappableRef.current = mappable;
  const hoveredIdRef = useRef(hoveredListingId);
  hoveredIdRef.current = hoveredListingId;
  const hoverFlyIdRef = useRef(hoverFlyListingId);
  hoverFlyIdRef.current = hoverFlyListingId;

  const groups = useMemo(
    () => {
      const places = groupListingsByPlace(mappable);
      return layerMode ? webMapDisplayGroups(places) : places;
    },
    [mappable, layerMode],
  );
  const groupsRef = useRef(groups);
  groupsRef.current = groups;

  const groupsById = useMemo(() => {
    const map = new Map<string, MapPinGroup>();
    for (const g of groups) map.set(g.id, g);
    return map;
  }, [groups]);

  const clusterIndex = useMemo(
    () => (groups.length > 0 ? buildPinClusterIndex(groups) : null),
    [groups],
  );

  useEffect(() => {
    clusterIndexRef.current = clusterIndex;
  }, [clusterIndex]);

  function refreshVisibleFeatures() {
    const map = mapRef.current;
    const index = clusterIndexRef.current;
    if (!map || !index) {
      setVisibleFeatures([]);
      return;
    }
    const bbox = mapBBox(map);
    if (!bbox) {
      setVisibleFeatures([]);
      return;
    }
    setVisibleFeatures(
      queryVisibleFeatures(index, padBBox(bbox), map.getZoom()),
    );
  }

  const selectedListing = useMemo(() => {
    const id =
      sheet.kind === "preview" ? sheet.listingId : routeListingId;
    if (!id) return null;
    return mappable.find((l) => l.id === id) ?? null;
  }, [sheet, mappable, routeListingId]);
  const selectedListingRef = useRef(selectedListing);
  selectedListingRef.current = selectedListing;

  const walkingCampus = useMemo(
    () => resolveNearestCampus(selectedListing, campuses),
    [selectedListing, campuses],
  );

  const walkingRoute = useWalkingRoute({
    enabled: Boolean(universityMode && routeListingId),
    retainPrevious: mobileWeb,
    listingId: routeListingId,
    campusSlug: walkingCampus?.slug ?? null,
    from: walkingCampus
      ? { lng: walkingCampus.lng, lat: walkingCampus.lat }
      : null,
    to:
      selectedListing?.lng != null && selectedListing.lat != null
        ? { lng: selectedListing.lng, lat: selectedListing.lat }
        : null,
  });

  const activeGroupId = useMemo(() => {
    const listingId =
      routeListingId ??
      (sheet.kind === "preview" ? sheet.listingId : null) ??
      hoveredListingId;
    if (!listingId) return null;
    for (const g of groups) {
      if (g.listings.some((l) => l.id === listingId)) return g.id;
    }
    return null;
  }, [sheet, groups, hoveredListingId, routeListingId]);

  const listingIdsKey = useMemo(
    () => webMapIdentityKey(mappable.map((l) => l.id)),
    [mappable],
  );

  const campusesKey = useMemo(
    () => webMapIdentityKey(campuses.map((c) => c.slug)),
    [campuses],
  );

  useEffect(() => {
    cameraRef.current?.cancelKinds("hover", "selection", "cluster");
    dismissPreview(false);
    walkingPathRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- membership reset only
  }, [listingIdsKey, campusesKey, universityMode]);

  const handledFocusNonceRef = useRef<number | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    const camera = cameraRef.current;
    if (!focusListingRequest || !active || !mapReady || !map || !camera) return;
    if (handledFocusNonceRef.current === focusListingRequest.nonce) return;
    const listing = mappable.find((item) => item.id === focusListingRequest.id);
    if (!listing) return;
    const group = groups.find((item) =>
      item.listings.some((member) => member.id === listing.id),
    );
    if (!group) return;
    handledFocusNonceRef.current = focusListingRequest.nonce;
    selectPreviewListing(listing.id);
    uniCameraRanForListingRef.current = listing.id;
    hoverCamLockUntilRef.current = Date.now() + HOVER_CAM_LOCK_MS;
    const intent = camera.begin("selection");
    intent.after(0, () => {
      map.resize();
      if (!mapHasSize(map)) {
        intent.cancel();
        return;
      }
      const campus = universityModeRef.current
        ? resolveNearestCampus(listing, campusesRef.current)
        : null;
      const baseZoom = campus
        ? pinSelectZoomForCampusDistance(
            listing.distanceMeters ??
              calculateDistanceMeters(
                campus.lat,
                campus.lng,
                group.lat,
                group.lng,
              ),
          )
        : PIN_SELECT_MIN_ZOOM;
      const targetZoom = mobileWebRef.current ? carouselPinZoom(baseZoom) : baseZoom;
      const place = toLngLat(group);
      const center = mobileWebRef.current
        ? centerAboveCarousel(
            place,
            targetZoom,
            map.getContainer().clientWidth,
            map.getContainer().clientHeight,
          )
        : place;
      intent.run([
        (data) =>
          map.easeTo(
            {
              center,
              zoom: targetZoom,
              duration: reduceMotionRef.current ? 0 : PIN_SELECT_PAN_MS,
            },
            data,
          ),
      ]);
    });
  }, [focusListingRequest, active, mapReady, mappable, groups, selectPreviewListing]);

  const sheetOpen = sheet.kind !== "none";
  const previewListingId = active && sheet.kind === "preview" ? sheet.listingId : null;
  const previewGroup = previewListingId && activeGroupId ? groupsById.get(activeGroupId) : null;

  useEffect(() => {
    onSelectedListingChange?.(previewGroup ? previewListingId : null);
  }, [previewGroup, previewListingId, onSelectedListingChange]);

  useEffect(() => () => onSelectedListingChange?.(null), [onSelectedListingChange]);

  useEffect(() => {
    onCarouselOpenChange?.(sheetOpen);
  }, [sheetOpen, onCarouselOpenChange]);

  useEffect(() => {
    const camera = cameraRef.current;
    const map = mapRef.current;
    if (!mapReady || !active || !camera || !map) return;
    const id = universityMode ? hoverFlyListingId : hoveredListingId;
    // A new card must finish its own commit ring before starting a uni flight.
    if (!id || (universityMode && id !== hoveredListingId)) return;
    if (sheetKindRef.current === "preview") return;
    const intent = camera.begin("hover", () => {
      if (universityMode && hoveredIdRef.current === id && hoverFlyIdRef.current === id) onHoverFlyCompleteRef.current?.();
    });
    const run = () => {
      const listing = mappableRef.current.find((item) => item.id === id);
      if (!listing) { intent.cancel(); return; }
      if (universityMode) {
        dismissPreview(false);
        const campus = resolveNearestCampus(listing, campusesRef.current);
        const target = campus ? pinSelectZoomForCampusDistance(listing.distanceMeters ?? calculateDistanceMeters(campus.lat, campus.lng, listing.lat, listing.lng)) : PIN_SELECT_MIN_ZOOM;
        flyZoomOutPanIn(map, mapboxRef.current, toLngLat(listing), target, reduceMotionRef.current, intent);
        return;
      }
      if (sheetKindRef.current === "preview") { intent.cancel(); return; }
      const wait = hoverCamLockUntilRef.current - Date.now();
      if (wait > 0) { intent.after(wait, run); return; }
      if (map.getBounds()?.contains(toLngLat(listing))) { intent.run([]); return; }
      intent.run([(data) => map.easeTo({ center: toLngLat(listing), duration: reduceMotionRef.current ? 0 : 400 }, data)]);
    };
    if (universityMode) run();
    else intent.after(80, run);
    return () => intent.cancel();
    // Camera requests follow hover identity, not refreshed listing objects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoveredListingId, hoverFlyListingId, mapReady, universityMode, active]);

  const focusCampus = useMemo(
    () => campuses.find((c) => c.slug === focusCampusSlug) ?? null,
    [campuses, focusCampusSlug],
  );
  const beaconCampus = universityMode ? (focusCampus ?? campuses[0] ?? null) : null;
  const focusKey = focusListingRequest
    ? null
    : universityMode && focusCampusSlug
      ? JSON.stringify([mapLocationKey, "campus", focusCampusSlug])
      : !focusCampusSlug && focusPoint
        ? JSON.stringify([mapLocationKey, "point", focusPoint.lng, focusPoint.lat])
        : null;

  useEffect(() => {
    if (!focusKey) { focusIntentRef.current?.intent.cancel(); focusIntentRef.current = null; return; }
    const map = mapRef.current;
    const camera = cameraRef.current;
    if (!mapReady || !active || !map || !camera) return;
    let request = focusIntentRef.current;
    if (!request || request.key !== focusKey) {
      request = { key: focusKey, intent: camera.begin("focus"), started: false };
      focusIntentRef.current = request;
    }
    if (request.started || !request.intent.isCurrent()) return;
    const dest: [number, number] | null = universityMode && focusCampus ? toLngLat(focusCampus)
      : focusPoint ? [focusPoint.lng, focusPoint.lat] : null;
    if (!dest || !dest.every(Number.isFinite)) return;
    request.started = true;
    flyZoomOutPanIn(map, mapboxRef.current, dest, universityMode ? PIN_SELECT_MIN_ZOOM : 13.5, reduceMotionRef.current, request.intent);
    // A campus metadata/coordinate refresh is not another campus-pick intent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, active, focusKey, Boolean(focusCampus)]);

  useEffect(() => {
    setPendingCampusSlug(null);
  }, [focusCampusSlug, universityMode]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    markWebMapPinRenderer(el);

    let cancelled = false;

    void (async () => {
      try {
        const mapboxgl = await loadMapbox();
        if (cancelled || !hostRef.current) return;

        const firstCampus = campuses[0];
        const center = firstCampus
          ? { lat: firstCampus.lat, lng: firstCampus.lng }
          : groups[0]
            ? { lat: groups[0].lat, lng: groups[0].lng }
            : { lat: 33.8938, lng: 35.5018 };

        const map = createStudentlyMap(mapboxgl, hostRef.current, center, 12);
        if (!map) {
          if (!cancelled) setTokenMissing(true);
          return;
        }
        mapRef.current = map;
        cameraRef.current = new WebMapCamera(map);
        focusIntentRef.current = null;
        fitIntentKeyRef.current = null;
        mapboxRef.current = mapboxgl;

        map.on("click", (e) => {
          const target = e.originalEvent?.target;
          if (
            target instanceof Element &&
            target.closest(
              ".studently-marker-el, .mapboxgl-ctrl, .studently-pin-carousel",
            )
          ) {
            return;
          }
          const layerHit = layerRendererRef.current?.pick(e.point, mobileWebRef.current ? 8 : 0);
          if (layerHit) {
            ignoreNextMapClickUntil.current = Date.now() + 250;
            if (layerHit.kind === "cluster") {
              const intent = cameraRef.current?.begin("cluster");
              layerRendererRef.current?.expandCluster(layerHit, reduceMotionRef.current, (center, zoom) => {
                intent?.run([(data) => map.easeTo({ center, zoom, duration: reduceMotionRef.current ? 0 : 450 }, data)]);
              });
            }
            else layerActivateGroupRef.current?.(layerHit.groupId);
            return;
          }
          if (Date.now() < ignoreNextMapClickUntil.current) {
            return;
          }
          window._studentlyDismissPreview?.();
        });

        const onViewport = () => {
          if (moveTimerRef.current) clearTimeout(moveTimerRef.current);
          moveTimerRef.current = setTimeout(() => {
            const m = mapRef.current;
            const index = clusterIndexRef.current;
            const path = walkingPathRef.current;
            const badge = overlayBadgeRef.current;
            if (m && path && path.coords.length >= 2 && badge) {
              const recomputed = distanceBadgeOnPath(m, path.coords, badge.getElement().textContent ?? "");
              if (recomputed) {
                badge.setLngLat([recomputed.lng, recomputed.lat]);
              }
            }
            if (!m || !index) {
              setVisibleFeatures([]);
              return;
            }
            const bbox = mapBBox(m);
            if (!bbox) {
              setVisibleFeatures([]);
              return;
            }
            setVisibleFeatures(
              queryVisibleFeatures(index, padBBox(bbox), m.getZoom()),
            );
          }, 80);
        };
        map.on("moveend", onViewport);
        map.on("zoomend", onViewport);

        if (!cancelled) setMapReady(true);
      } catch {
        // SSR / missing window / Mapbox init failure
      }
    })();

    return () => {
      cancelled = true;
      cameraRef.current?.destroy();
      cameraRef.current = null;
      if (moveTimerRef.current) clearTimeout(moveTimerRef.current);
      for (const rec of listingMarkersRef.current.values()) rec.marker.remove();
      for (const rec of clusterMarkersRef.current.values()) rec.marker.remove();
      listingMarkersRef.current.clear();
      clusterMarkersRef.current.clear();
      layerActivateGroupRef.current = null;
      layerRendererRef.current?.destroy();
      layerRendererRef.current = null;
      overlayBadgeRef.current?.remove();
      overlayBadgeRef.current = null;
      destroyStudentlyMap(mapRef.current);
      mapRef.current = null;
      mapboxRef.current = null;
      setMapReady(false);
      setVisibleFeatures([]);
      setCampusBeacon(null);
      setListingBeacon(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- client init once
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!layerMode || !mapReady || !map) return;
    const renderer = new WebMapLayerRenderer(map, {
      featuredGemUrls: resolveFeaturedGemUrls().candidates,
      reducedMotion: reduceMotionRef.current,
    });
    layerRendererRef.current = renderer;
    const onMove = (event: { point: { x: number; y: number } }) => {
      map.getCanvas().style.cursor = renderer.pick(event.point) ? "pointer" : "";
    };
    const onLeave = () => { map.getCanvas().style.cursor = ""; };
    map.on("mousemove", onMove);
    map.on("mouseout", onLeave);
    return () => {
      map.off("mousemove", onMove);
      map.off("mouseout", onLeave);
      renderer.destroy();
      layerRendererRef.current = null;
    };
  }, [layerMode, mapReady]);

  useEffect(() => {
    layerRendererRef.current?.setReducedMotion(reduceMotion);
  }, [reduceMotion, layerMode, mapReady]);

  useEffect(() => {
    layerRendererRef.current?.updateGroups(groups);
  }, [groups, layerMode, mapReady]);

  useEffect(() => {
    if (!mapReady || !hostRef.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        target.classList.toggle("studently-featured-in-view", isIntersecting);
      }
    }, { root: hostRef.current });
    featuredVisibilityRef.current = observer;
    return () => {
      observer.disconnect();
      featuredVisibilityRef.current = null;
    };
  }, [mapReady]);

  useEffect(() => {
    // Highlight and ordinary suppression change state, never either source's data.
    layerRendererRef.current?.setActiveGroup(activeGroupId);
  }, [activeGroupId, layerMode, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) {
      setCampusBeacon(null);
      setListingBeacon(null);
      return;
    }

    let raf = 0;
    const sync = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const live = mapRef.current;
        if (!live) {
          setCampusBeacon((prev) => (prev ? null : prev));
          setListingBeacon((prev) => (prev ? null : prev));
          return;
        }
        const el = live.getContainer();
        const w = el.clientWidth;
        const appMap = mobileWebRef.current;
        const cardCover = appMap && sheetKindRef.current === "preview"
          ? mapCarouselOverlayHeight(w) + 20
          : 0;
        // Pins behind the bottom card need an arrow above the card, too.
        const h = cardCover > 0
          ? Math.max(60, el.clientHeight - cardCover)
          : el.clientHeight;
        const fill = fillContainerRef.current;
        const chromeAvoid: AvoidRect[] = fill
          ? appMap
            ? [
                { left: 0, top: 0, right: 64, bottom: 72 },
                { left: w - 64, top: 0, right: w, bottom: 72 },
              ]
            : [
                { left: w - 160, top: 0, right: w, bottom: 64 },
                { left: w - 72, top: 48, right: w, bottom: 236 },
              ]
          : [{ left: w - 62, top: 0, right: w, bottom: 58 }];
        const beaconOpts = {
          size: OFFSCREEN_BEACON_SIZE,
          hideInset: 12,
          pad: { top: 16, left: 14, bottom: 26, right: 14 },
        };

        let campusNext: OffscreenBeacon | null = null;
        if (!universityModeRef.current) {
          setCampusBeacon((prev) => (prev ? null : prev));
        } else {
          const list = campusesRef.current;
          const slug = focusCampusSlugRef.current;
          const campus =
            (slug ? list.find((c) => c.slug === slug) : null) ??
            list[0] ??
            null;
          if (!campus) {
            setCampusBeacon((prev) => (prev ? null : prev));
          } else {
            const pt = live.project(toLngLat(campus));
            campusNext = offscreenEdgeBeacon(
              { x: pt.x, y: pt.y },
              { width: w, height: h },
              { ...beaconOpts, avoid: chromeAvoid },
            );
            setCampusBeacon((prev) =>
              sameOffscreenBeacon(prev, campusNext) ? prev : campusNext,
            );
          }
        }

        const listing = selectedListingRef.current;
        if (listing?.lat == null || listing.lng == null) {
          setListingBeacon((prev) => (prev ? null : prev));
          return;
        }
        const listingPt = live.project(toLngLat(listing));
        const listingNext = offscreenEdgeBeacon(
          { x: listingPt.x, y: listingPt.y },
          { width: w, height: h },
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
      });
    };

    map.on("move", sync);
    map.on("resize", sync);
    sync();
    return () => {
      map.off("move", sync);
      map.off("resize", sync);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [
    mapReady,
    universityMode,
    focusCampusSlug,
    campusesKey,
    selectedListing?.id,
    selectedListing?.lat,
    selectedListing?.lng,
    mobileWeb,
    mobileCardInset,
  ]);

  useEffect(() => {
    if (!mapReady || !clusterIndex) {
      setVisibleFeatures([]);
      return;
    }
    refreshVisibleFeatures();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, clusterIndex]);

  useEffect(() => {
    const map = mapRef.current;
    const mapboxgl = mapboxRef.current;
    if (!map || !mapboxgl || !mapReady) return;
    const gl = mapboxgl;
    const hostMap = map;

    const listingMarkers = listingMarkersRef.current;
    const clusterMarkers = clusterMarkersRef.current;
    const seenListings = new Set<string>();
    const seenClusters = new Set<number>();

    function expandCluster(
      feature: Extract<VisibleMapFeature, { kind: "cluster" }>,
    ) {
      ignoreNextMapClickUntil.current = Date.now() + 80;
      const live = mapRef.current;
      if (!live) return;
      cameraRef.current?.begin("cluster").run([(data) => live.easeTo({
        center: [feature.lng, feature.lat],
        zoom: feature.expansionZoom,
        duration: reduceMotion ? 0 : 450,
      }, data)]);
    }

    if (universityMode) {
      const canSwitchCampuses =
        campuses.length > 1 && Boolean(onSelectCampusRef.current);

      function bindCampusMarker(marker: Marker, slug: string) {
        const onCampusActivate = (e: Event) => {
          e.stopPropagation();
          ignoreNextMapClickUntil.current = Date.now() + 250;
          const action = (e.target as Element | null)
            ?.closest("[data-campus-switch]")
            ?.getAttribute("data-campus-switch");
          const campus = campusesRef.current.find((c) => c.slug === slug);
          const canSwitch =
            campusesRef.current.length > 1 &&
            Boolean(onSelectCampusRef.current);
          if (action === "cancel") {
            setPendingCampusSlug(null);
            return;
          }
          if (action === "confirm") {
            if (campus) onSelectCampusRef.current?.(campus);
            setPendingCampusSlug(null);
            return;
          }
          if (!canSwitch || slug === focusCampusSlugRef.current) {
            return;
          }
          setPendingCampusSlug(slug);
        };
        const el = marker.getElement();
        el.addEventListener("click", onCampusActivate);
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          if ((e.target as Element).closest("[data-campus-switch]")) return;
          e.preventDefault();
          onCampusActivate(e);
        });
      }

      for (const campus of campuses) {
        if (!Number.isFinite(campus.lat) || !Number.isFinite(campus.lng)) {
          continue;
        }
        const key = `campus:${campus.slug}`;
        seenListings.add(key);
        const selected = campus.slug === focusCampusSlug;
        const clickable = canSwitchCampuses && !selected;
        const pending = pendingCampusSlug === campus.slug && clickable;
        const html = campusPinHtml(campusPinLabel(campus), selected, {
          pending,
          clickable,
        });
        const existing = listingMarkers.get(key);
        if (existing) {
          existing.marker.setLngLat(toLngLat(campus));
          if (existing.html !== html) {
            existing.marker.getElement().innerHTML = html;
            existing.html = html;
          }
          const el = existing.marker.getElement();
          el.classList.toggle("inert", !clickable);
          el.style.zIndex = selected || pending ? "900" : "2";
          if (clickable && !pending) {
            el.setAttribute("role", "button");
            el.setAttribute(
              "aria-label",
              `Switch campus to ${campusPinLabel(campus)}`,
            );
            el.tabIndex = 0;
          } else if (clickable && pending) {
            el.removeAttribute("role");
            el.setAttribute("aria-label", CAMPUS_SWITCH_PROMPT);
            el.tabIndex = -1;
          } else {
            el.removeAttribute("role");
            el.removeAttribute("aria-label");
            el.tabIndex = -1;
          }
          if (!existing.campusBound) {
            bindCampusMarker(existing.marker, campus.slug);
            existing.campusBound = true;
          }
          continue;
        }
        const campusMarker = makeMarker(gl, html, campus, {
          inert: !clickable,
          zIndex: selected || pending ? 900 : 2,
        });
        const el = campusMarker.getElement();
        if (clickable && !pending) {
          el.setAttribute("role", "button");
          el.setAttribute(
            "aria-label",
            `Switch campus to ${campusPinLabel(campus)}`,
          );
          el.tabIndex = 0;
        }
        bindCampusMarker(campusMarker, campus.slug);
        campusMarker.addTo(hostMap);
        listingMarkers.set(key, {
          marker: campusMarker,
          key,
          html,
          campusBound: true,
        });
      }
    }

    function activateGroup(group: MapPinGroup) {
      const listing = group.listings[0];
      if (!listing) return;
      cameraRef.current?.cancel();
      ignoreNextMapClickUntil.current = Date.now() + 250;
      selectPreviewListing(listing.id);
      const inUniversityMode = universityModeRef.current;
      const campus = inUniversityMode ? resolveNearestCampus(listing, campusesRef.current) : null;
      const mobile = mobileWebRef.current;
      const center = toLngLat(group);
      const height = hostMap.getContainer().clientHeight;
      const width = hostMap.getContainer().clientWidth;
      const duration = reduceMotionRef.current ? 0 : PIN_SELECT_PAN_MS;
      if (!mobile && !inUniversityMode) {
        const desktopPinY = Math.min(DESKTOP_PREVIEW_TOP_ROOM, height - 56);
        if (!hostMap.getBounds()?.contains(center)) {
          cameraRef.current?.begin("selection").run([(data) => hostMap.easeTo({
            center, offset: [0, Math.max(0, desktopPinY - height / 2)], duration,
          }, data)]);
        } else {
          const shift = desktopPinY - hostMap.project(center).y;
          if (shift > 1) cameraRef.current?.begin("selection").run([(data) => hostMap.panBy([0, -shift], { duration }, data)]);
        }
        return;
      }
      if (mobile) {
        const zoom = carouselPinZoom(
          inUniversityMode && campus
            ? pinSelectZoomForCampusDistance(listing.distanceMeters ?? calculateDistanceMeters(campus.lat, campus.lng, group.lat, group.lng))
            : PIN_SELECT_MIN_ZOOM,
        );
        uniCameraRanForListingRef.current = listing.id;
        hoverCamLockUntilRef.current = Date.now() + HOVER_CAM_LOCK_MS;
        const intent = cameraRef.current?.begin("selection");
        if (!intent) return;
        flyZoomOutPanIn(
          hostMap,
          mapboxRef.current,
          centerAboveCarousel(center, zoom, width, height),
          zoom,
          reduceMotionRef.current,
          intent,
        );
        return;
      }
      if (!campus || uniCameraRanForListingRef.current === listing.id) return;
      const currentZoom = hostMap.getZoom();
      const targetZoom = pinSelectZoomForCampusDistance(listing.distanceMeters ?? calculateDistanceMeters(campus.lat, campus.lng, group.lat, group.lng));
      const nextZoom = Math.max(currentZoom, targetZoom);
      uniCameraRanForListingRef.current = listing.id;
      hoverCamLockUntilRef.current = Date.now() + HOVER_CAM_LOCK_MS;
      cameraRef.current?.begin("selection").run([(data) => hostMap.easeTo({
        center, zoom: nextZoom,
        duration: !reduceMotionRef.current && nextZoom > currentZoom ? PIN_SELECT_ZOOM_IN_MS : duration,
      }, data)]);
    }

    layerActivateGroupRef.current = layerMode ? (id) => {
      const group = groupsById.get(id);
      if (group) activateGroup(group);
    } : null;

    for (const feature of layerMode ? [] : visibleFeatures) {
      if (feature.kind === "cluster") {
        seenClusters.add(feature.clusterId);
        const size = clusterBubbleSize(feature.pointCount);
        const iconKey = `${feature.pointCount}:${feature.lat.toFixed(5)}:${feature.lng.toFixed(5)}`;
        const existing = clusterMarkers.get(feature.clusterId);
        if (existing) {
          existing.cluster = feature;
          existing.marker.setLngLat([feature.lng, feature.lat]);
          if (existing.key !== iconKey) {
            existing.marker.getElement().innerHTML = clusterBubbleHtml(
              feature.pointCount,
              size,
            );
            existing.key = iconKey;
          }
          continue;
        }
        const marker = makeMarker(
          gl,
          clusterBubbleHtml(feature.pointCount, size),
          feature,
          { anchor: "center", zIndex: 200 },
        );
        const rec: MarkerRec = { marker, key: iconKey, cluster: feature };
        marker.getElement().addEventListener("click", (e) => {
          e.stopPropagation();
          const next = rec.cluster;
          if (next) expandCluster(next);
        });
        marker.addTo(hostMap);
        clusterMarkers.set(feature.clusterId, rec);
        continue;
      }

      const group = groupsById.get(feature.groupId);
      if (!group) continue;
      upsertListingMarker(group);
    }

    if (!layerMode && activeGroupId) {
      const selectedGroup = groupsById.get(activeGroupId);
      if (selectedGroup) upsertListingMarker(selectedGroup);
    }

    // Legacy HTML-marker rollback renders featured pins as DOM markers; layerMode renders them in GL layers.
    if (!layerMode) {
      for (const group of groupsById.values()) {
        if (group.isFeatured) upsertListingMarker(group);
      }
    }

    function upsertListingMarker(group: MapPinGroup) {
      if (seenListings.has(group.id) && listingMarkers.has(group.id)) return;
      seenListings.add(group.id);
      const selected = activeGroupId === group.id;
      const label = mapPinPriceLabel(group);
      const a11yLabel = group.isFeatured ? `Featured listing, ${label}` : label;
      const zIndex = group.isFeatured ? FEATURED_MAP_PIN_Z_INDEX : selected ? 1000 : 1;
      const iconKey = `${label}|${selected ? "1" : "0"}`;
      const existing = listingMarkers.get(group.id);
      if (existing) {
        if (group.isFeatured && (group.lat !== existing.group?.lat || group.lng !== existing.group?.lng)) {
          existing.marker.setLngLat(toLngLat(group));
        }
        existing.group = group;
        if (existing.key !== iconKey) {
          const element = existing.marker.getElement();
          const featuredPin = element.querySelector(".studently-featured-pin");
          const featuredPrice = featuredPin?.querySelector(".studently-price-pill");
          if (featuredPin && featuredPrice) {
            // Keep the crown and gem mounted when price or selection updates.
            featuredPin.classList.toggle("on", selected);
            featuredPrice.textContent = label;
          } else {
            element.innerHTML = pricePinHtml(label, selected, group.isFeatured);
          }
          element.style.zIndex = String(zIndex);
          element.setAttribute("aria-label", a11yLabel);
          existing.key = iconKey;
        }
        return;
      }
      const marker = makeMarker(gl, pricePinHtml(label, selected, group.isFeatured), group, { zIndex });
      const element = marker.getElement();
      element.setAttribute("role", "button");
      element.setAttribute("aria-label", a11yLabel);
      element.tabIndex = 0;
      const rec: MarkerRec = { marker, key: iconKey, group };
      element.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        element.click();
      });
      element.addEventListener("click", (event) => {
        event.stopPropagation();
        if (rec.group) activateGroup(rec.group);
      });
      marker.addTo(hostMap);
      if (group.isFeatured) {
        const observer = featuredVisibilityRef.current;
        if (observer) observer.observe(element);
        else element.classList.add("studently-featured-in-view");
      }
      listingMarkers.set(group.id, rec);
    }

    for (const [id, rec] of listingMarkers) {
      if (seenListings.has(id)) continue;
      // Keep the chosen pin visible while its surroundings cluster.
      if (activeGroupId && id === activeGroupId && groupsById.has(id)) continue;
      featuredVisibilityRef.current?.unobserve(rec.marker.getElement());
      rec.marker.remove();
      listingMarkers.delete(id);
    }
    for (const [id, rec] of clusterMarkers) {
      if (seenClusters.has(id)) continue;
      rec.marker.remove();
      clusterMarkers.delete(id);
    }

  }, [
    mapReady,
    visibleFeatures,
    groupsById,
    campuses,
    universityMode,
    focusCampusSlug,
    pendingCampusSlug,
    activeGroupId,
    reduceMotion,
    layerMode,
  ]);

  useEffect(() => {
    const hostMap = mapRef.current;
    const gl = mapboxRef.current;
    if (!hostMap || !gl || !mapReady) return;

    const clearRouteUi = () => {
      overlayBadgeRef.current?.remove();
      overlayBadgeRef.current = null;
      walkingPathRef.current = null;
      setCampusRoute(hostMap, null);
    };

    // Sticky listing keeps route through brief sheet/popup churn during zoom.
    if (!universityMode) {
      stickyPreviewListingIdRef.current = null;
      clearRouteUi();
      return;
    }
    if (!stickyPreviewListingIdRef.current) {
      clearRouteUi();
      return;
    }

    const stickyId = stickyPreviewListingIdRef.current;
    const listingForRoute =
      selectedListing ??
      (stickyId ? mappable.find((l) => l.id === stickyId) ?? null : null);

    if (
      !walkingCampus ||
      !listingForRoute ||
      listingForRoute.lat == null ||
      listingForRoute.lng == null
    ) {
      // Keep painted route while sheet flickers.
      if (
        stickyId &&
        walkingPathRef.current?.listingId === stickyId
      ) {
        setCampusRoute(hostMap, walkingPathRef.current.coords, {
          featured: walkingPathRef.current.featured,
        });
      }
      return;
    }

    const path =
      walkingRoute?.status === "ok" && walkingRoute.coords.length >= 2
        ? walkingRoute.coords
        : null;
    const isFeaturedRoute = Boolean(listingForRoute.isFeatured);

    if (!path || walkingRoute?.status !== "ok") {
      if (walkingPathRef.current?.listingId === listingForRoute.id) {
        // Re-assert line if a prior clear wiped the layer while preview stayed open.
        setCampusRoute(hostMap, walkingPathRef.current.coords, {
          featured: walkingPathRef.current.featured,
        });
        return;
      }
      clearRouteUi();
      return;
    }

    walkingPathRef.current = {
      listingId: listingForRoute.id,
      coords: path,
      featured: isFeaturedRoute,
    };
    setCampusRoute(hostMap, path, { featured: isFeaturedRoute });

    const distLabel = formatDistanceShort(walkingRoute.distanceM);
    if (!distLabel) return;
    const badgePos = distanceBadgeOnPath(hostMap, path, distLabel);
    if (!badgePos) {
      overlayBadgeRef.current?.remove();
      overlayBadgeRef.current = null;
      return;
    }
    if (overlayBadgeRef.current) {
      overlayBadgeRef.current.setLngLat([badgePos.lng, badgePos.lat]);
      const html = distanceBadgeHtml(distLabel, isFeaturedRoute);
      if (overlayBadgeRef.current.getElement().innerHTML !== html) overlayBadgeRef.current.getElement().innerHTML = html;
    } else {
      const badge = makeMarker(gl, distanceBadgeHtml(distLabel, isFeaturedRoute), badgePos, {
        anchor: "center",
        inert: true,
        zIndex: 300,
      });
      badge.addTo(hostMap);
      overlayBadgeRef.current = badge;
    }
  }, [
    mapReady,
    universityMode,
    sheet.kind,
    walkingCampus,
    selectedListing,
    walkingRoute,
    mobileCardInset,
  ]);


  const fitKey = mapLocationKey;
  useEffect(() => {
    if (focusCampusSlug || focusPoint || focusListingRequest) { fitIntentKeyRef.current = null; return; }
    const map = mapRef.current;
    const camera = cameraRef.current;
    if (!mapReady || !active || loading || !map || !camera || fitIntentKeyRef.current === fitKey) return;
    fitIntentKeyRef.current = fitKey;
    // Consume an empty geographic result too: a later property filter must not
    // unexpectedly fit after the user has panned an empty map.
    if (!groupsRef.current.length && !(universityMode && campusesRef.current.length)) return;
    const intent = camera.begin("fit");
    intent.after(expanded ? 320 : 80, () => {
      map.resize();
      if (!mapHasSize(map)) { intent.cancel(); return; }
      const points: [number, number][] = groupsRef.current.map((group) => toLngLat(group));
      if (universityMode) for (const campus of campusesRef.current) {
        if (Number.isFinite(campus.lat) && Number.isFinite(campus.lng)) points.push(toLngLat(campus));
      }
      if (!points.length) { intent.cancel(); return; }
      let [west, south] = points[0];
      let [east, north] = points[0];
      for (const [lng, lat] of points) {
        west = Math.min(west, lng); east = Math.max(east, lng);
        south = Math.min(south, lat); north = Math.max(north, lat);
      }
      intent.run([(data) => {
        if (west === east || south === north) map.easeTo({ center: [west, south], zoom: 15, duration: reduceMotionRef.current ? 0 : 600 }, data);
        else map.fitBounds([[west, south], [east, north]], { padding: 48, maxZoom: 15, duration: reduceMotionRef.current ? 0 : 600 }, data);
      }]);
    });
    return () => intent.cancel();
    // Initial/geographic search intent only. Wait for its complete result snapshot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, active, loading, fitKey, focusCampusSlug, focusPoint?.lat, focusPoint?.lng, focusListingRequest]);

  const canToggleExpand = Boolean(onExpandedChange) && !fillContainer;
  const showLoading = !mapReady && !tokenMissing;
  const preview = !mobileWeb && previewGroup && previewListingId ? (
    <MapPinListingCarousel
      key={previewGroup.id}
      group={previewGroup}
      listingId={previewListingId}
      mobile={false}
      onSelect={selectPreviewListing}
      onClose={dismissPreview}
      onInsetChange={setMobileCardInset}
      onOpenListing={onOpenListing}
    />
  ) : null;
  const desktopMap = mobileWeb ? null : mapRef.current;
  let desktopPopupSide: AmberPopupSide | undefined;
  if (preview && desktopMap && universityMode) {
    const path = walkingRoute?.status === "ok" ? walkingRoute.coords : null;
    desktopPopupSide = selectedListing && hasCoords(selectedListing) && walkingCampus
      ? resolveUniPopupSide(desktopMap, selectedListing, walkingCampus, path)
      : "n";
  }

  return (
    <View
      style={[
        styles.root,
        expanded && styles.rootExpanded,
        fillContainer && styles.rootFill,
      ]}
    >
      <Animated.View
        style={[
          styles.mapShell,
          fillContainer ? styles.mapShellFill : { height: heightAnim },
        ]}
      >
        {showLoading ? (
          <GeneralLoadingBlock
            layout="stack"
            size={64}
            state="searching"
            label="Loading map…"
            style={styles.mapLoading}
          />
        ) : loading && !tokenMissing ? (
          <GeneralLoadingBlock
            layout="inline"
            size={20}
            state="searching"
            label="Updating map…"
            style={styles.mapUpdating}
          />
        ) : null}
        {tokenMissing ? (
          <View style={styles.emptyOverlay}>
            <LText variant="subtitle">Map unavailable</LText>
            <LText variant="body" tone="muted" style={styles.emptyBody}>
              {MAP_TOKEN_MISSING_COPY}
            </LText>
          </View>
        ) : null}
        {groups.length === 0 && mapReady && !loading ? (
          <View style={styles.emptyOverlay}>
            <LText variant="subtitle">No pins on the map</LText>
            <LText variant="body" tone="muted" style={styles.emptyBody}>
              {listings.length > 0
                ? "These listings don’t have a location pin yet. Switch to List to browse them."
                : "Nothing matches these filters. Try another city or campus."}
            </LText>
          </View>
        ) : null}
        <div
          ref={hostRef}
          className={
            mobileWeb
              ? "studently-mapbox-map studently-mapbox-map--app"
              : fillContainer
                ? "studently-mapbox-map studently-mapbox-map--chrome-offset"
                : "studently-mapbox-map"
          }
          style={{ width: "100%", height: "100%" }}
        />
        {preview && previewGroup && desktopMap && mapboxRef.current ? (
          <DesktopMapPinPopup
            map={desktopMap}
            gl={mapboxRef.current}
            group={previewGroup}
            side={desktopPopupSide}
          >
            {preview}
          </DesktopMapPinPopup>
        ) : null}
        {layerMode && active && mapReady && groups.length > 0 ? (
          <label className="studently-map-pin-keyboard">
            <select aria-label="Choose a listing on the map" value="" onChange={(event) => {
              if (event.target.value) layerActivateGroupRef.current?.(event.target.value);
            }}>
              <option value="">Choose a listing on the map</option>
              {groups.map((group) => <option key={group.id} value={group.id}>
                {group.isFeatured ? "Featured: " : ""}{group.listings[0]?.title ?? "Listing"} — {mapPinPriceLabel(group)}
              </option>)}
            </select>
          </label>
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
              const map = mapRef.current;
              const campus = beaconCampus;
              if (!map || !campus) return;
              cameraRef.current?.begin("beacon").run([(data) => map.easeTo({
                center: toLngLat(campus),
                duration: reduceMotionRef.current ? 0 : 550,
              }, data)]);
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
              const map = mapRef.current;
              const listing = selectedListing;
              if (!map || listing.lat == null || listing.lng == null) return;
              cameraRef.current?.begin("beacon").run([(data) => map.easeTo({
                center: toLngLat(listing),
                duration: reduceMotionRef.current ? 0 : 550,
              }, data)]);
            }}
          />
        ) : null}
        {fillContainer && !sheetOpen ? (
          <View
            style={[
              styles.hintOverlay,
              hintBottom != null ? { bottom: hintBottom } : null,
            ]}
            accessibilityRole="text"
          >
            <LText variant="caption" tone="muted">
              Tap a pin or cluster for details
            </LText>
          </View>
        ) : null}
      </Animated.View>

      {mobileWeb && previewListingId ? (
        <View style={styles.sheetOverlay} pointerEvents="box-none">
          <ListingMapCarousel
            listings={appCarouselListings}
            selectedId={previewListingId}
            onIndexChange={(id) => {
              selectPreviewListing(id);
              const listing = mappableRef.current.find((item) => item.id === id);
              const map = mapRef.current;
              const intent = cameraRef.current?.begin("selection");
              if (!map || !intent || listing?.lat == null || listing.lng == null) return;
              const width = map.getContainer().clientWidth;
              const height = map.getContainer().clientHeight;
              let zoom = PIN_SELECT_MIN_ZOOM;
              if (universityModeRef.current) {
                const campus = resolveNearestCampus(listing, campusesRef.current);
                if (campus) {
                  zoom = pinSelectZoomForCampusDistance(
                    listing.distanceMeters ??
                      calculateDistanceMeters(campus.lat, campus.lng, listing.lat, listing.lng),
                  );
                }
              }
              zoom = carouselPinZoom(zoom);
              flyZoomOutPanIn(
                map,
                mapboxRef.current,
                centerAboveCarousel(toLngLat(listing), zoom, width, height),
                zoom,
                reduceMotionRef.current,
                intent,
              );
            }}
            onDismiss={() => dismissPreview()}
            onPressCard={(listing) => onOpenListing?.(listing)}
            bottomInset={20}
          />
        </View>
      ) : null}

      {!fillContainer && !sheetOpen ? (
        <View style={styles.hintBar} accessibilityRole="text">
          <LText variant="caption" tone="muted">
            Tap a pin or cluster for details
          </LText>
        </View>
      ) : null}
    </View>
  );
}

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
    minHeight: 0,
    minWidth: 0,
    height: "100%" as unknown as number,
    width: "100%" as unknown as number,
    gap: 0,
    marginBottom: 0,
    position: "relative",
    overflow: "hidden",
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
    minHeight: 0,
    minWidth: 0,
    height: "100%" as unknown as number,
    width: "100%" as unknown as number,
    borderRadius: 0,
    borderWidth: 0,
    position: "relative",
    overflow: "hidden",
    zIndex: 10,
  },
  mapLoading: {
    ...StyleSheet.absoluteFill,
    zIndex: 2,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Studently.color.primaryMist,
  },
  mapUpdating: {
    position: "absolute",
    top: 16,
    left: 16,
    zIndex: 400,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.94)",
    pointerEvents: "none",
  },
  expandBtn: {
    position: "absolute",
    top: 10,
    right: 10,
    zIndex: 500,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.94)",
    borderWidth: 1,
    borderColor: Studently.color.border,
    boxShadow: "0 1px 4px rgba(18, 24, 38, 0.12)",
  },
  hintBar: {
    alignItems: "center",
    paddingVertical: 4,
  },
  hintOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 72,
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
