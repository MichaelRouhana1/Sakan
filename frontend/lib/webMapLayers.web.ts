import type { FeatureCollection, Point } from "geojson";
import type { GeoJSONSource, LayerSpecification, Map as MapboxMap } from "mapbox-gl";
import { BRAND_PALETTE_EVENT } from "@/constants/brandPalette";
import { CLUSTER_MAX_ZOOM, CLUSTER_RADIUS_PX } from "@/lib/mapClusters";
import { mapPinPriceLabel, type MapPinGroup } from "@/lib/mapPinGroups";
import { canAddWebMapLayers } from "@/lib/webMapStyle.web";
import {
  CLUSTER_IMAGE_PREFIX, FEATURED_GEM_HEIGHT, FEATURED_GEM_IMAGE_ID,
  FEATURED_GEM_WIDTH, FEATURED_TAG_IMAGE_PREFIX, PIN_IMAGE_PREFIX, PIN_IMAGE_RATIO,
  featuredTagImageId, loadFeaturedGemImage,
  makeClusterCountImage, makeFeaturedPriceTagImage, makePricePinImage, priceImageId,
} from "@/lib/webMapPinImages.web";

export const WEB_PIN_SOURCE = "studently-listing-points";
export const WEB_PIN_LAYER = "studently-listing-pins";
export const WEB_CLUSTER_SHADOW = "studently-listing-cluster-shadow";
export const WEB_CLUSTER_LAYER = "studently-listing-clusters";
export const WEB_CLUSTER_COUNT = "studently-listing-cluster-count";
export const WEB_ACTIVE_SOURCE = "studently-active-listing-points";
export const WEB_ACTIVE_LAYER = "studently-active-listing-pin";

export const WEB_FEATURED_SOURCE = "studently-featured-points";
export const WEB_FEATURED_GEM_LAYER = "studently-featured-gem";
export const WEB_FEATURED_LABEL_LAYER = "studently-featured-labels";
export const WEB_FEATURED_ACTIVE_GEM_LAYER = "studently-featured-active-gem";
export const WEB_FEATURED_ACTIVE_LABEL_LAYER = "studently-featured-active-labels";

export const WEB_PIN_LAYERS = [
  WEB_PIN_LAYER,
  WEB_CLUSTER_SHADOW,
  WEB_CLUSTER_LAYER,
  WEB_CLUSTER_COUNT,
  WEB_ACTIVE_LAYER,
  WEB_FEATURED_GEM_LAYER,
  WEB_FEATURED_LABEL_LAYER,
  WEB_FEATURED_ACTIVE_GEM_LAYER,
  WEB_FEATURED_ACTIVE_LABEL_LAYER,
] as const;

const FEATURED_PULSE_PERIOD_MS = 2600;
const FEATURED_SORT_KEY = 1000;
const FEATURED_TAG_OFFSET: [number, number] = [0, -35];
const NON_COLLIDING_SYMBOL_LAYOUT = {
  "icon-allow-overlap": true,
  "icon-ignore-placement": true,
  "text-allow-overlap": true,
  "text-ignore-placement": true,
  "icon-pitch-alignment": "viewport" as const,
  "icon-rotation-alignment": "viewport" as const,
};

type PinProperties = { groupId: string; price: number; memberCount: number; label: string; image: string; activeImage: string };
export type PinLayerData = FeatureCollection<Point, PinProperties>;

type FeaturedPinProperties = { groupId: string; price: number; memberCount: number; label: string; tagImage: string; activeTagImage: string };
export type FeaturedPinLayerData = FeatureCollection<Point, FeaturedPinProperties>;

export type LayerHit = { kind: "pin"; groupId: string } | { kind: "cluster"; clusterId: number; coordinates: [number, number] };

export function groupsToLayerData(groups: readonly MapPinGroup[], alwaysShowCount = false): PinLayerData {
  return {
    type: "FeatureCollection",
    features: [...groups].sort((a, b) => a.id.localeCompare(b.id)).map((group) => {
      const label = mapPinPriceLabel(group, alwaysShowCount);
      return {
        type: "Feature", id: group.id,
        geometry: { type: "Point", coordinates: [group.lng, group.lat] },
        properties: { groupId: group.id, price: group.displayPriceUsd, memberCount: group.count, label, image: priceImageId(label), activeImage: priceImageId(label, true) },
      };
    }),
  };
}

export function featuredGroupsToLayerData(groups: readonly MapPinGroup[], alwaysShowCount = false): FeaturedPinLayerData {
  return {
    type: "FeatureCollection",
    features: [...groups].sort((a, b) => a.id.localeCompare(b.id)).map((group) => {
      const label = mapPinPriceLabel(group, alwaysShowCount);
      return {
        type: "Feature", id: group.id,
        geometry: { type: "Point", coordinates: [group.lng, group.lat] },
        properties: {
          groupId: group.id, price: group.displayPriceUsd, memberCount: group.count, label,
          tagImage: featuredTagImageId(label), activeTagImage: featuredTagImageId(label, true),
        },
      };
    }),
  };
}

export type WebMapLayerOptions = {
  cluster?: boolean;
  alwaysShowCount?: boolean;
  featuredGemUrls?: readonly string[];
  reducedMotion?: boolean;
};

/** Trace the gem teardrop silhouette (anchored at tip 0,0) for masking the aura behind the WebGL gem. */
function traceGemMaskPath(ctx: CanvasRenderingContext2D, scale: number): void {
  const sx = (FEATURED_GEM_WIDTH / 23.6) * scale;
  const sy = (FEATURED_GEM_HEIGHT / 29.5) * scale;
  const tx = (x: number) => (x - 12) * sx;
  const ty = (y: number) => (y - 29.45) * sy;
  ctx.beginPath();
  ctx.moveTo(tx(12), ty(0.6));
  ctx.bezierCurveTo(tx(6.22), ty(0.6), tx(1.6), ty(5.22), tx(1.6), ty(10.95));
  ctx.bezierCurveTo(tx(1.6), ty(13.28), tx(2.34), ty(15.42), tx(3.62), ty(17.24));
  ctx.bezierCurveTo(tx(5.86), ty(20.58), tx(9.24), ty(25.18), tx(12), ty(29.45));
  ctx.bezierCurveTo(tx(14.76), ty(25.18), tx(18.14), ty(20.58), tx(20.38), ty(17.24));
  ctx.bezierCurveTo(tx(21.66), ty(15.42), tx(22.4), ty(13.28), tx(22.4), ty(10.95));
  ctx.bezierCurveTo(tx(22.4), ty(5.22), tx(17.78), ty(0.6), tx(12), ty(0.6));
  ctx.closePath();
}

/** Clustered ordinary pins, an unclustered highlight, and unclustered featured layers share stable place IDs. */
export class WebMapLayerRenderer {
  private data: PinLayerData = { type: "FeatureCollection", features: [] };
  private dataKey = "";
  private featuredData: FeaturedPinLayerData = { type: "FeatureCollection", features: [] };
  private featuredDataKey = "";
  private active: string | null = null;
  private fontsReady = false;
  private gemImage: ImageData | null = null;
  private disposed = false;
  private priceImages = new Set<string>();
  private featuredTagImages = new Set<string>();
  private reducedMotion = false;
  private pulseRaf = 0;
  private pulsePhase = 0.6;
  private motionQuery: MediaQueryList | null = null;
  private auraCanvas: HTMLCanvasElement | null = null;
  private auraCtx: CanvasRenderingContext2D | null = null;
  private activePinVisible: boolean | null = null;
  private clusterFrame = 0;

  constructor(private map: MapboxMap, private options: WebMapLayerOptions = {}) {
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      this.motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
      this.reducedMotion = options.reducedMotion ?? this.motionQuery.matches;
      this.motionQuery.addEventListener?.("change", this.onMotionMediaChange);
    } else {
      this.reducedMotion = Boolean(options.reducedMotion);
    }

    this.mountAuraCanvas();
    map.on("style.load", this.install);
    map.on("styleimagemissing", this.onMissingImage);
    map.on("idle", this.onIdle);
    map.on("move", this.onMove);
    map.on("sourcedata", this.onSourceData);
    map.on("render", this.onMapRender);
    map.on("resize", this.onMapResize);
    window.addEventListener(BRAND_PALETTE_EVENT, this.repaintPins);
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.syncPulse);
    }

    void Promise.all([
      document.fonts?.load('600 12px "DM Sans"'),
      document.fonts?.load('700 12px "DM Sans"'),
      document.fonts?.load('700 15px "DM Sans"'),
    ]).catch(() => undefined).then(() => {
      if (this.disposed) return;
      this.fontsReady = true;
      this.install();
    });

    if (options.featuredGemUrls && options.featuredGemUrls.length > 0) {
      void loadFeaturedGemImage(options.featuredGemUrls)
        .then((image) => {
          if (this.disposed) return;
          this.gemImage = image;
          this.install();
        })
        .catch(() => undefined);
    }
  }

  setReducedMotion(reduced: boolean): void {
    if (this.reducedMotion === reduced) return;
    this.reducedMotion = reduced;
    this.syncPulse();
    this.drawAuraOverlay();
  }

  isPulseRunning(): boolean {
    return this.pulseRaf !== 0;
  }

  getPulsePhase(): number {
    return this.pulsePhase;
  }

  updateGroups(groups: readonly MapPinGroup[]): void {
    const ordinary = groupsToLayerData(groups.filter((group) => !group.isFeatured), this.options.alwaysShowCount);
    const featured = featuredGroupsToLayerData(groups.filter((group) => group.isFeatured), this.options.alwaysShowCount);
    const key = JSON.stringify(ordinary);
    const featuredKey = JSON.stringify(featured);
    const ordinaryChanged = key !== this.dataKey;
    const featuredChanged = featuredKey !== this.featuredDataKey;
    if (!ordinaryChanged && !featuredChanged) return;

    if (ordinaryChanged) {
      this.data = ordinary;
      this.dataKey = key;
      this.priceImages = new Set(ordinary.features.flatMap((feature) => [feature.properties.image, feature.properties.activeImage]));
    }
    if (featuredChanged) {
      this.featuredData = featured;
      this.featuredDataKey = featuredKey;
      this.featuredTagImages = new Set(featured.features.flatMap((feature) => [feature.properties.tagImage, feature.properties.activeTagImage]));
    }
    if (!this.fontsReady || this.disposed) return;

    if (ordinaryChanged) {
      const source = this.map.getSource(WEB_PIN_SOURCE) as GeoJSONSource | undefined;
      if (source) {
        this.addPriceImages();
        source.setData(ordinary);
        (this.map.getSource(WEB_ACTIVE_SOURCE) as GeoJSONSource | undefined)?.setData(ordinary);
      }
    }
    if (featuredChanged) {
      const featuredSource = this.map.getSource(WEB_FEATURED_SOURCE) as GeoJSONSource | undefined;
      if (featuredSource) {
        this.addFeaturedImages();
        featuredSource.setData(featured);
      }
      this.syncPulse();
      this.drawAuraOverlay();
    }
    this.restoreActive();
    this.syncClusteredActive();
  }

  setActiveGroup(groupId: string | null): void {
    if (groupId === this.active) return;
    for (const source of [WEB_PIN_SOURCE, WEB_ACTIVE_SOURCE, WEB_FEATURED_SOURCE]) {
      if (this.map.getSource(source) && this.active) this.map.removeFeatureState({ source, id: this.active }, "active");
    }
    this.active = groupId;
    this.restoreActive();
    this.syncClusteredActive();
    this.drawAuraOverlay();
  }

  /**
   * The highlight source is unclustered, so a selected place would otherwise
   * paint on top of the cluster that still contains it. Hide it until the
   * place is its own leaf, matching the native map.
   */
  private syncClusteredActive = (): void => {
    if (this.disposed || this.options.cluster === false || !this.map.getLayer(WEB_ACTIVE_LAYER)) return;
    if (this.active && (!this.map.getSource(WEB_PIN_SOURCE) || !this.map.isSourceLoaded(WEB_PIN_SOURCE))) return;
    const visible = this.active != null && this.activeIsLeaf(this.active);
    if (visible === this.activePinVisible) return;
    this.activePinVisible = visible;
    this.map.setLayoutProperty(WEB_ACTIVE_LAYER, "visibility", visible ? "visible" : "none");
  };

  private activeIsLeaf(groupId: string): boolean {
    return this.map.querySourceFeatures(WEB_PIN_SOURCE, {
      filter: ["all", ["!", ["has", "point_count"]], ["==", ["get", "groupId"], groupId]],
    }).length > 0;
  }

  private onMove = (): void => {
    if (this.clusterFrame) return;
    this.clusterFrame = requestAnimationFrame(() => {
      this.clusterFrame = 0;
      this.syncClusteredActive();
    });
  };

  private onSourceData = (event: { sourceId?: string }): void => {
    if (event.sourceId === WEB_PIN_SOURCE) this.syncClusteredActive();
  };

  pick(point: { x: number; y: number }, padding = 0): LayerHit | null {
    if (this.disposed || !this.map.getLayer(WEB_PIN_LAYER)) return null;
    const box: [[number, number], [number, number]] = [[point.x - padding, point.y - padding], [point.x + padding, point.y + padding]];
    const layers = [
      WEB_FEATURED_ACTIVE_LABEL_LAYER,
      WEB_FEATURED_ACTIVE_GEM_LAYER,
      WEB_FEATURED_LABEL_LAYER,
      WEB_FEATURED_GEM_LAYER,
      WEB_ACTIVE_LAYER,
      WEB_PIN_LAYER,
      WEB_CLUSTER_LAYER,
    ].filter((id) => this.map.getLayer(id));
    const features = this.map.queryRenderedFeatures(box, { layers });

    const featuredActive = features.find(
      (feature) =>
        (feature.layer?.id === WEB_FEATURED_ACTIVE_LABEL_LAYER || feature.layer?.id === WEB_FEATURED_ACTIVE_GEM_LAYER) &&
        feature.properties?.groupId === this.active,
    );
    if (featuredActive) return { kind: "pin", groupId: String(featuredActive.properties?.groupId) };

    const featuredPin = features.find(
      (feature) =>
        (feature.layer?.id === WEB_FEATURED_LABEL_LAYER || feature.layer?.id === WEB_FEATURED_GEM_LAYER) &&
        feature.properties?.groupId !== this.active,
    );
    if (featuredPin) return { kind: "pin", groupId: String(featuredPin.properties?.groupId) };

    const active = features.find((feature) => feature.layer?.id === WEB_ACTIVE_LAYER && feature.properties?.groupId === this.active);
    if (active) return { kind: "pin", groupId: String(active.properties?.groupId) };
    // queryRenderedFeatures also returns opacity-zero icons.
    const pin = features.find((feature) => feature.layer?.id === WEB_PIN_LAYER && feature.properties?.groupId !== this.active);
    if (pin) return { kind: "pin", groupId: String(pin.properties?.groupId) };
    const cluster = features.find((feature) => feature.layer?.id === WEB_CLUSTER_LAYER);
    if (cluster?.geometry.type === "Point") return {
      kind: "cluster", clusterId: Number(cluster.properties?.cluster_id),
      coordinates: cluster.geometry.coordinates as [number, number],
    };
    return null;
  }

  expandCluster(hit: Extract<LayerHit, { kind: "cluster" }>, reducedMotion: boolean, onExpand?: (center: [number, number], zoom: number) => void): void {
    const source = this.map.getSource(WEB_PIN_SOURCE) as GeoJSONSource | undefined;
    const dataKey = this.dataKey;
    source?.getClusterExpansionZoom(hit.clusterId, (error, zoom) => {
      if (error || zoom == null || this.disposed || dataKey !== this.dataKey || source !== this.map.getSource(WEB_PIN_SOURCE)) return;
      if (onExpand) { onExpand(hit.coordinates, zoom); return; }
      this.map.easeTo({ center: hit.coordinates, zoom, duration: reducedMotion ? 0 : 450 });
    });
  }

  private mountAuraCanvas(): void {
    if (typeof document === "undefined") return;
    const container = this.map.getCanvasContainer?.();
    if (!container) return;
    const canvas = document.createElement("canvas");
    canvas.className = "studently-featured-aura-canvas";
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.position = "absolute";
    canvas.style.inset = "0";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.pointerEvents = "none";
    container.appendChild(canvas);
    this.auraCanvas = canvas;
    this.auraCtx = canvas.getContext("2d");
    this.sizeAuraCanvas();
  }

  private sizeAuraCanvas(): void {
    const canvas = this.auraCanvas;
    if (!canvas) return;
    const mapCanvas = this.map.getCanvas?.();
    const cssW = mapCanvas?.clientWidth || canvas.clientWidth || 0;
    const cssH = mapCanvas?.clientHeight || canvas.clientHeight || 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.max(1, Math.round(cssW * dpr));
    const targetH = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  }

  private onMapResize = (): void => {
    this.sizeAuraCanvas();
    this.drawAuraOverlay();
  };

  private onMapRender = (): void => {
    this.drawAuraOverlay();
  };

  /**
   * Draw the pulsing elliptical ground aura on a lightweight 2D canvas synced to Mapbox's
   * render frame (zero setPaintProperty/triggerRepaint calls, so Mapbox never re-runs
   * basemap POI collision placement on pulse frames).
   */
  private drawAuraOverlay(now = typeof performance !== "undefined" ? performance.now() : 0): void {
    const canvas = this.auraCanvas;
    const ctx = this.auraCtx;
    if (!canvas || !ctx || this.disposed) return;

    this.sizeAuraCanvas();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const features = this.featuredData.features;
    if (features.length === 0) {
      canvas.dataset.pulseState = "idle";
      return;
    }

    const mapCanvas = this.map.getCanvas?.();
    const cssW = mapCanvas?.clientWidth || canvas.clientWidth || 1;
    const cssH = mapCanvas?.clientHeight || canvas.clientHeight || 1;
    const dpr = canvas.width / cssW;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const phase = this.reducedMotion
      ? 0.6
      : 0.5 - 0.5 * Math.cos((now / FEATURED_PULSE_PERIOD_MS) * Math.PI * 2);
    this.pulsePhase = phase;
    canvas.dataset.pulseState = this.reducedMotion ? "static" : "pulsing";
    canvas.dataset.pulsePhase = phase.toFixed(4);

    const ringScale = this.reducedMotion ? 1 : 0.92 + phase * 0.14;
    const ringOpacity = this.reducedMotion ? 0.76 : 0.42 + phase * 0.58;
    const bloomOpacity = this.reducedMotion ? 0.46 : 0.18 + phase * 0.62;

    const projected: Array<{ x: number; y: number; active: boolean }> = [];
    for (const feature of features) {
      const pt = this.map.project(feature.geometry.coordinates as [number, number]);
      if (pt.x < -60 || pt.x > cssW + 60 || pt.y < -60 || pt.y > cssH + 60) continue;
      const isActive = this.options.cluster !== false && this.active === feature.properties.groupId;
      projected.push({ x: pt.x, y: pt.y, active: isActive });

      const activeScale = isActive ? 1.06 : 1;
      const totalScale = ringScale * activeScale;

      // Soft outer golden elliptical bloom
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.scale(17.5 * totalScale, 6.5 * totalScale);
      ctx.globalAlpha = bloomOpacity;
      const outer = ctx.createRadialGradient(0, 0, 0.25, 0, 0, 1);
      outer.addColorStop(0, "rgba(245, 174, 12, 0.24)");
      outer.addColorStop(0.62, "rgba(245, 180, 0, 0.42)");
      outer.addColorStop(0.85, "rgba(255, 224, 116, 0.18)");
      outer.addColorStop(1, "rgba(245, 180, 0, 0)");
      ctx.fillStyle = outer;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Core horizontal glowing oval ring
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.scale(totalScale, totalScale);
      ctx.globalAlpha = ringOpacity;

      ctx.save();
      ctx.scale(14, 5);
      const inner = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      inner.addColorStop(0, "rgba(245, 172, 12, 0.22)");
      inner.addColorStop(0.68, "rgba(255, 220, 110, 0.12)");
      inner.addColorStop(1, "rgba(255, 220, 110, 0)");
      ctx.fillStyle = inner;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.shadowColor = "rgba(245, 180, 0, 0.78)";
      ctx.shadowBlur = 4.5;
      ctx.strokeStyle = "rgba(245, 180, 0, 0.65)";
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12.5, 4, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.shadowColor = "rgba(255, 232, 130, 0.85)";
      ctx.shadowBlur = 2;
      ctx.strokeStyle = "#FFE98A";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12.5, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Punch out the WebGL gem teardrop silhouette so the gem always renders cleanly ON TOP of the aura.
    if (projected.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "#000000";
      for (const item of projected) {
        ctx.save();
        ctx.translate(item.x, item.y);
        traceGemMaskPath(ctx, item.active ? 1.06 : 1);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  private onMotionMediaChange = (event: MediaQueryListEvent): void => {
    this.setReducedMotion(event.matches);
  };

  private restoreActive(): void {
    for (const source of [WEB_PIN_SOURCE, WEB_ACTIVE_SOURCE, WEB_FEATURED_SOURCE]) {
      if (this.active && this.map.getSource(source)) this.map.setFeatureState({ source, id: this.active }, { active: true });
    }
  }

  private repaintPins = (): void => {
    if (this.disposed || !this.fontsReady || !canAddWebMapLayers(this.map)) return;
    this.addPriceImages(true);
    this.addFeaturedImages(true);
  };

  private addPriceImages(refresh = false): void {
    for (const feature of this.data.features) {
      const { image, activeImage, label } = feature.properties;
      this.putPinImage(image, makePricePinImage(label), refresh);
      if (this.options.cluster !== false) this.putPinImage(activeImage, makePricePinImage(label, true), refresh);
    }
  }

  private addFeaturedImages(refresh = false): void {
    if (this.gemImage) {
      this.putPinImage(FEATURED_GEM_IMAGE_ID, this.gemImage, refresh);
    }
    for (const feature of this.featuredData.features) {
      const { tagImage, activeTagImage, label } = feature.properties;
      this.putPinImage(tagImage, makeFeaturedPriceTagImage(label, false), refresh);
      if (this.options.cluster !== false) this.putPinImage(activeTagImage, makeFeaturedPriceTagImage(label, true), refresh);
    }
  }

  private putPinImage(id: string, image: ImageData, refresh: boolean): void {
    if (!this.map.hasImage(id)) {
      this.map.addImage(id, image, { pixelRatio: PIN_IMAGE_RATIO });
      return;
    }
    if (refresh) this.map.updateImage(id, image);
  }

  private onMissingImage = (event: { id: string }): void => {
    if (this.disposed || !this.fontsReady || this.map.hasImage(event.id)) return;
    if (event.id === FEATURED_GEM_IMAGE_ID && this.gemImage) {
      this.map.addImage(FEATURED_GEM_IMAGE_ID, this.gemImage, { pixelRatio: PIN_IMAGE_RATIO });
      return;
    }
    if (event.id.startsWith(FEATURED_TAG_IMAGE_PREFIX) && this.featuredTagImages.has(event.id)) {
      const feature = this.featuredData.features.find((item) => item.properties.tagImage === event.id || item.properties.activeTagImage === event.id);
      if (feature) this.map.addImage(event.id, makeFeaturedPriceTagImage(feature.properties.label, feature.properties.activeTagImage === event.id), { pixelRatio: PIN_IMAGE_RATIO });
      return;
    }
    if (event.id.startsWith(PIN_IMAGE_PREFIX) && this.priceImages.has(event.id)) {
      const feature = this.data.features.find((item) => item.properties.image === event.id || item.properties.activeImage === event.id);
      if (feature) this.map.addImage(event.id, makePricePinImage(feature.properties.label, feature.properties.activeImage === event.id), { pixelRatio: PIN_IMAGE_RATIO });
      return;
    }
    if (!event.id.startsWith(CLUSTER_IMAGE_PREFIX)) return;
    const count = Number(event.id.slice(CLUSTER_IMAGE_PREFIX.length));
    if (!Number.isSafeInteger(count) || count < 2 || this.map.hasImage(event.id)) return;
    this.map.addImage(event.id, makeClusterCountImage(count), { pixelRatio: PIN_IMAGE_RATIO });
  };

  private syncPulse = (): void => {
    const hidden = typeof document !== "undefined" && document.hidden;
    const shouldPulse = !this.disposed && !this.reducedMotion && this.featuredData.features.length > 0 && !hidden;
    if (!shouldPulse) {
      if (this.pulseRaf) {
        cancelAnimationFrame(this.pulseRaf);
        this.pulseRaf = 0;
      }
      if (!this.disposed) this.drawAuraOverlay();
      return;
    }
    if (!this.pulseRaf) {
      this.pulseRaf = requestAnimationFrame(this.tickPulse);
    }
  };

  private tickPulse = (now: number): void => {
    const hidden = typeof document !== "undefined" && document.hidden;
    if (this.disposed || this.reducedMotion || this.featuredData.features.length === 0 || hidden) {
      this.pulseRaf = 0;
      return;
    }
    this.pulseRaf = requestAnimationFrame(this.tickPulse);
    this.drawAuraOverlay(now);
  };

  private install = (): void => {
    if (this.disposed || !this.fontsReady || !canAddWebMapLayers(this.map)) return;
    this.addPriceImages();
    this.addFeaturedImages();

    if (!this.map.getSource(WEB_PIN_SOURCE)) this.map.addSource(WEB_PIN_SOURCE, {
      type: "geojson", data: this.data, promoteId: "groupId",
      cluster: this.options.cluster !== false, clusterRadius: CLUSTER_RADIUS_PX,
      clusterMaxZoom: CLUSTER_MAX_ZOOM, clusterMinPoints: 2,
      clusterProperties: { listingCount: ["+", ["get", "memberCount"]] },
    });
    // Mirror only on real data edits. Selection/hover change feature state on
    // both sources, never their data, so a highlight survives any cluster zoom.
    if (this.options.cluster !== false && !this.map.getSource(WEB_ACTIVE_SOURCE)) this.map.addSource(WEB_ACTIVE_SOURCE, {
      type: "geojson", data: this.data, promoteId: "groupId", cluster: false,
    });
    // Featured listings always stay unclustered in their own source above clusters.
    if (!this.map.getSource(WEB_FEATURED_SOURCE)) this.map.addSource(WEB_FEATURED_SOURCE, {
      type: "geojson", data: this.featuredData, promoteId: "groupId", cluster: false,
    });

    const inactiveOpacity = ["case", ["boolean", ["feature-state", "active"], false], 0, 1] as const;
    const activeOpacity = ["case", ["boolean", ["feature-state", "active"], false], 1, 0] as const;

    const specs: LayerSpecification[] = [
      {
        id: WEB_PIN_LAYER, type: "symbol", source: WEB_PIN_SOURCE, filter: ["!", ["has", "point_count"]],
        layout: {
          "icon-image": ["get", "image"], "icon-anchor": "bottom", "icon-offset": [0, 4],
          ...NON_COLLIDING_SYMBOL_LAYOUT,
        },
        paint: { "icon-opacity": [...inactiveOpacity] as any, "icon-opacity-transition": { duration: 0 }, "icon-occlusion-opacity": 1 },
      },
      {
        id: WEB_CLUSTER_SHADOW, type: "circle", source: WEB_PIN_SOURCE, filter: ["has", "point_count"],
        paint: {
          "circle-radius": ["step", ["get", "listingCount"], 24, 10, 34, 50, 44],
          "circle-color": "#121826", "circle-opacity": 0.2, "circle-blur": 0.5, "circle-translate": [0, 2],
          "circle-pitch-alignment": "viewport", "circle-pitch-scale": "viewport",
        },
      },
      {
        id: WEB_CLUSTER_LAYER, type: "circle", source: WEB_PIN_SOURCE, filter: ["has", "point_count"],
        paint: {
          "circle-radius": ["step", ["get", "listingCount"], 20, 10, 30, 50, 40],
          "circle-color": "#ea3f4a", "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 1,
          "circle-pitch-alignment": "viewport", "circle-pitch-scale": "viewport",
        },
      },
      {
        id: WEB_CLUSTER_COUNT, type: "symbol", source: WEB_PIN_SOURCE, filter: ["has", "point_count"],
        layout: {
          "icon-image": ["concat", CLUSTER_IMAGE_PREFIX, ["to-string", ["get", "listingCount"]]],
          ...NON_COLLIDING_SYMBOL_LAYOUT,
        },
        // Mapbox 3.28.1 can pass an empty layer list to a stateless symbol
        // bucket when this source has selection state and zoom updates its UBO.
        // Match the leaf's state dependency so the count bucket gets its layer.
        // Generated numeric cluster IDs never equal our string place IDs.
        paint: { "icon-opacity": [...inactiveOpacity] as any, "icon-opacity-transition": { duration: 0 }, "icon-occlusion-opacity": 1 },
      },
      {
        id: WEB_ACTIVE_LAYER, type: "symbol", source: WEB_ACTIVE_SOURCE,
        layout: {
          "icon-image": ["get", "activeImage"], "icon-anchor": "bottom", "icon-offset": [0, 4], "icon-size": 1.06,
          ...NON_COLLIDING_SYMBOL_LAYOUT,
        },
        paint: { "icon-opacity": [...activeOpacity] as any, "icon-opacity-transition": { duration: 0 }, "icon-occlusion-opacity": 1 },
      },
      ...(this.gemImage ? [{
        id: WEB_FEATURED_GEM_LAYER, type: "symbol" as const, source: WEB_FEATURED_SOURCE,
        layout: {
          "icon-image": FEATURED_GEM_IMAGE_ID, "icon-anchor": "bottom" as const, "icon-offset": [0, 4] as [number, number],
          ...NON_COLLIDING_SYMBOL_LAYOUT,
          "symbol-sort-key": FEATURED_SORT_KEY,
        },
        paint: {
          "icon-opacity": (this.options.cluster === false ? 1 : [...inactiveOpacity]) as any,
          "icon-opacity-transition": { duration: 0 },
          "icon-occlusion-opacity": 1,
        },
      }] : []),
      {
        id: WEB_FEATURED_LABEL_LAYER, type: "symbol", source: WEB_FEATURED_SOURCE,
        layout: {
          "icon-image": ["get", "tagImage"], "icon-anchor": "bottom", "icon-offset": FEATURED_TAG_OFFSET,
          ...NON_COLLIDING_SYMBOL_LAYOUT,
          "symbol-sort-key": FEATURED_SORT_KEY,
        },
        paint: {
          "icon-opacity": (this.options.cluster === false ? 1 : [...inactiveOpacity]) as any,
          "icon-opacity-transition": { duration: 0 },
          "icon-occlusion-opacity": 1,
        },
      },
      ...(this.gemImage ? [{
        id: WEB_FEATURED_ACTIVE_GEM_LAYER, type: "symbol" as const, source: WEB_FEATURED_SOURCE,
        layout: {
          "icon-image": FEATURED_GEM_IMAGE_ID, "icon-anchor": "bottom" as const, "icon-offset": [0, 4] as [number, number], "icon-size": 1.06,
          ...NON_COLLIDING_SYMBOL_LAYOUT,
          "symbol-sort-key": FEATURED_SORT_KEY,
        },
        paint: { "icon-opacity": [...activeOpacity] as any, "icon-opacity-transition": { duration: 0 }, "icon-occlusion-opacity": 1 },
      }] : []),
      {
        id: WEB_FEATURED_ACTIVE_LABEL_LAYER, type: "symbol", source: WEB_FEATURED_SOURCE,
        layout: {
          "icon-image": ["get", "activeTagImage"], "icon-anchor": "bottom", "icon-offset": FEATURED_TAG_OFFSET, "icon-size": 1.06,
          ...NON_COLLIDING_SYMBOL_LAYOUT,
          "symbol-sort-key": FEATURED_SORT_KEY,
        },
        paint: { "icon-opacity": [...activeOpacity] as any, "icon-opacity-transition": { duration: 0 }, "icon-occlusion-opacity": 1 },
      },
    ];

    const previewLayers = new Set<string>([
      WEB_PIN_LAYER,
      WEB_FEATURED_GEM_LAYER,
      WEB_FEATURED_LABEL_LAYER,
    ]);
    for (const spec of specs) {
      if (this.options.cluster === false && !previewLayers.has(spec.id)) continue;
      if (!this.map.getLayer(spec.id)) this.map.addLayer(spec);
    }
    this.keepPinsAboveBasemap();
    this.restoreActive();
    this.syncClusteredActive();
    this.syncPulse();
    this.drawAuraOverlay();
  };

  private keepPinsAboveBasemap(): void {
    // Standard's "top" slot is BELOW place/transit labels. Unslotted layers
    // render above its imported basemap; moving within "top" cannot fix that.
    const layers = this.map.getStyle().layers ?? [];
    const pins = WEB_PIN_LAYERS.filter((id) => this.map.getLayer(id));
    for (const id of pins) {
      if (this.map.getSlot(id)) this.map.setSlot(id, null);
    }
    // Append the whole group, preserving its order and leaving routes below
    // it, even if a route or root-style label was inserted after installation.
    // Do nothing once ordered: unconditional moves would cause an idle loop.
    const tail = layers.slice(-pins.length);
    if (pins.some((id, index) => tail[index]?.id !== id)) {
      for (const id of pins) this.map.moveLayer(id);
    }
  }

  private onIdle = (): void => {
    if (this.disposed || !this.fontsReady) return;
    if (!this.map.getSource(WEB_PIN_SOURCE)) { this.install(); return; }
    this.keepPinsAboveBasemap();
    // Wait for source workers to finish before retiring old price sprites.
    for (const id of this.map.listImages()) {
      if (id.startsWith(PIN_IMAGE_PREFIX) && !this.priceImages.has(id)) this.map.removeImage(id);
      if (id.startsWith(FEATURED_TAG_IMAGE_PREFIX) && !this.featuredTagImages.has(id)) this.map.removeImage(id);
    }
  };

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.pulseRaf) {
      cancelAnimationFrame(this.pulseRaf);
      this.pulseRaf = 0;
    }
    this.motionQuery?.removeEventListener?.("change", this.onMotionMediaChange);
    this.motionQuery = null;
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.syncPulse);
    }
    this.map.off("style.load", this.install);
    this.map.off("styleimagemissing", this.onMissingImage);
    this.map.off("idle", this.onIdle);
    this.map.off("move", this.onMove);
    this.map.off("sourcedata", this.onSourceData);
    this.map.off("render", this.onMapRender);
    if (this.clusterFrame) cancelAnimationFrame(this.clusterFrame);
    this.map.off("resize", this.onMapResize);
    window.removeEventListener(BRAND_PALETTE_EVENT, this.repaintPins);
    this.auraCanvas?.remove();
    this.auraCanvas = null;
    this.auraCtx = null;
    if (!this.map.isStyleLoaded()) return; // The owning map is being destroyed too.
    for (const id of [...WEB_PIN_LAYERS].reverse()) if (this.map.getLayer(id)) this.map.removeLayer(id);
    if (this.map.getSource(WEB_PIN_SOURCE)) this.map.removeSource(WEB_PIN_SOURCE);
    if (this.map.getSource(WEB_ACTIVE_SOURCE)) this.map.removeSource(WEB_ACTIVE_SOURCE);
    if (this.map.getSource(WEB_FEATURED_SOURCE)) this.map.removeSource(WEB_FEATURED_SOURCE);
    for (const id of this.map.listImages()) {
      if (
        id === FEATURED_GEM_IMAGE_ID ||
        id.startsWith(FEATURED_TAG_IMAGE_PREFIX) ||
        id.startsWith(PIN_IMAGE_PREFIX) ||
        id.startsWith(CLUSTER_IMAGE_PREFIX)
      ) {
        this.map.removeImage(id);
      }
    }
  }
}
