import type { CameraStop, MapLoadingErrorPayload, MapState } from "@rnmapbox/maps";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ComponentProps, type ComponentRef, type ReactNode } from "react";
import { NativeModules, Platform, StyleSheet, Text, View } from "react-native";
import LegacyMap, { Marker as LegacyMarker, Polyline, PROVIDER_GOOGLE } from "react-native-maps";
import { Studently } from "@/constants/theme";
import {
  BROWSE_MAP_INITIAL_PITCH,
  BROWSE_MAP_INITIAL_ZOOM,
  getMapboxStyle,
  getMapboxToken,
  MAP_TOKEN_MISSING_COPY,
} from "@/lib/mapboxEnv";
import {
  mapboxZoomForRegion,
  regionFromMapboxCamera,
  type BrowseMapCamera,
  type BrowseMapRegion,
  type MapRegion,
} from "@/lib/nativeMapCamera";

// Importing the SDK without its native module throws, including in Expo Go.
const Mapbox = NativeModules.RNMBXModule
  ? (require("@rnmapbox/maps") as typeof import("@rnmapbox/maps")).default
  : null;
export const hasNativeMapbox = Mapbox !== null;
export { Mapbox as nativeBrowseMapbox };

type SurfaceProps = {
  width: number;
  height: number;
  initialRegion: MapRegion;
  initialMapboxCenter: { lat: number; lng: number };
  ornamentBottom: number;
  onReady: () => void;
  onPress: () => void;
  onGestureStart: () => void;
  onRegionChange: (region: BrowseMapRegion) => void;
  onRegionChangeComplete: (region: BrowseMapRegion) => void;
  children: ReactNode;
};

export const BrowseMapSurface = forwardRef<BrowseMapCamera, SurfaceProps>(function BrowseMapSurface({
  width, height, initialRegion, initialMapboxCenter, ornamentBottom, onReady, onPress,
  onGestureStart, onRegionChange, onRegionChangeComplete, children,
}, ref) {
  const legacyRef = useRef<LegacyMap>(null);
  const cameraRef = useRef<ComponentRef<typeof import("@rnmapbox/maps").Camera>>(null);
  const initialCamera = useRef<CameraStop>({
    centerCoordinate: [initialMapboxCenter.lng, initialMapboxCenter.lat],
    zoomLevel: BROWSE_MAP_INITIAL_ZOOM,
    pitch: BROWSE_MAP_INITIAL_PITCH,
    heading: 0,
  });
  const lastSettled = useRef<BrowseMapRegion | null>(null);
  const styleReady = useRef(false);
  const onReadyRef = useRef(onReady);
  const onPressRef = useRef(onPress);
  const onGestureRef = useRef(onGestureStart);
  const onCompleteRef = useRef(onRegionChangeComplete);
  onReadyRef.current = onReady;
  onPressRef.current = onPress;
  onGestureRef.current = onGestureStart;
  onCompleteRef.current = onRegionChangeComplete;
  const token = getMapboxToken();
  const [initialized, setInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!Mapbox || !token) return;
    let cancelled = false;
    void Mapbox.setAccessToken(token).then(
      () => { if (!cancelled) setInitialized(true); },
      () => { if (!cancelled) setError("Couldn’t initialize the map."); },
    );
    return () => { cancelled = true; };
  }, [token]);

  useImperativeHandle(ref, () => {
    function move(region: MapRegion, duration: number, animationMode: "easeTo" | "flyTo") {
      if (!Mapbox) {
        legacyRef.current?.animateToRegion(region, duration);
        return;
      }
      cameraRef.current?.setCamera({
        centerCoordinate: [region.longitude, region.latitude],
        zoomLevel: mapboxZoomForRegion(region.longitudeDelta, width),
        animationDuration: duration,
        animationMode: duration > 0 ? animationMode : "none",
      });
    }

    return {
      animateToRegion: (region, duration = 0) => move(region, duration, "easeTo"),
      flyToRegion: (region, duration) => move(region, duration, "flyTo"),
    };
  }, [width]);

  const settle = useCallback((region: BrowseMapRegion | null) => {
    if (!region || !styleReady.current) return;
    const previous = lastSettled.current;
    if (previous && previous.zoom === region.zoom &&
      previous.bbox?.every((value, index) => value === region.bbox?.[index])) return;
    lastSettled.current = region;
    onCompleteRef.current(region);
  }, []);
  const handlePress = useCallback(() => { onPressRef.current(); }, []);
  const handleGesture = useCallback(() => { onGestureRef.current(); }, []);
  const handleStyle = useCallback(() => {
    styleReady.current = true;
    onReadyRef.current();
  }, []);
  const handleError = useCallback((event?: MapLoadingErrorPayload) => {
    if (!styleReady.current && event?.type?.toLowerCase() === "style") setError("Couldn’t load the map style.");
  }, []);
  const handleIdle = useCallback((state: MapState) => {
    if (!state.gestures.isGestureActive) settle(regionFromMapboxCamera(state.properties));
  }, [settle]);

  if (!Mapbox) {
    return (
      <LegacyMap
        ref={legacyRef}
        style={{ width, height }}
        provider={Platform.OS === "android" ? PROVIDER_GOOGLE : undefined}
        initialRegion={initialRegion}
        pitchEnabled
        rotateEnabled
        onLayout={onReady}
        onMapReady={onReady}
        onPress={onPress}
        onPanDrag={onGestureStart}
        onRegionChange={onRegionChange}
        onRegionChangeComplete={onRegionChangeComplete}
      >
        {children}
      </LegacyMap>
    );
  }

  const errorMessage = !token ? MAP_TOKEN_MISSING_COPY : error;
  if (errorMessage) {
    return <View style={[{ width, height }, styles.error]}><Text accessibilityRole="alert">{errorMessage}</Text></View>;
  }
  if (!initialized) return null;

  return (
    <Mapbox.MapView
      style={{ width, height }}
      styleURL={getMapboxStyle()}
      pitchEnabled
      rotateEnabled
      scaleBarEnabled={false}
      logoPosition={{ left: 8, bottom: ornamentBottom }}
      attributionPosition={{ right: 8, bottom: ornamentBottom }}
      onPress={handlePress}
      onTouchStart={handleGesture}
      onDidFinishLoadingStyle={handleStyle}
      onMapLoadingError={handleError}
      onMapIdle={handleIdle}
    >
      <Mapbox.Camera ref={cameraRef} defaultSettings={initialCamera.current} />
      {children}
    </Mapbox.MapView>
  );
});

type MarkerProps = Omit<ComponentProps<typeof LegacyMarker>, "onPress"> & { onPress?: () => void };

export function BrowseMapMarker(props: MarkerProps) {
  return <LegacyMarker {...props} />;
}

export function BrowseMapRoute({ coordinates, color }: {
  coordinates: { latitude: number; longitude: number }[];
  color: string;
}) {
  const shape = useMemo(() => ({
    type: "LineString" as const,
    coordinates: coordinates.map(({ latitude, longitude }) => [longitude, latitude]),
  }), [coordinates]);
  if (!Mapbox) {
    return <Polyline coordinates={coordinates} strokeColor={color} strokeWidth={6} lineCap="round" lineJoin="round" zIndex={2} />;
  }
  if (coordinates.length < 2) return null;
  return (
    <Mapbox.ShapeSource id="browse-walk-route" shape={shape}>
      <Mapbox.LineLayer
        id="browse-walk-route-line"
        slot="top"
        belowLayerID="browse-place-cluster"
        style={{ lineColor: color, lineWidth: 6, lineJoin: "round", lineCap: "round" }}
      />
    </Mapbox.ShapeSource>
  );
}

const styles = StyleSheet.create({
  error: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Studently.color.bgWash,
    zIndex: 301,
  },
});
