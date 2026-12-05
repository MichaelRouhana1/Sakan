/** Canvas sprites stay client-side; no glyph service or remote image is needed. */
import { readSkColor } from "@/constants/brandPalette";

export const PIN_IMAGE_PREFIX = "studently-price-image:";
export const CLUSTER_IMAGE_PREFIX = "studently-cluster-count:";
export const FEATURED_GEM_IMAGE_ID = "studently-featured-gem";
export const FEATURED_TAG_IMAGE_PREFIX = "studently-featured-tag:";
export const PIN_IMAGE_RATIO = 2;
export const FEATURED_GEM_WIDTH = 30;
export const FEATURED_GEM_HEIGHT = 37;
const FEATURED_GEM_PAD = 4;

function canvas(width: number, height: number) {
  const element = document.createElement("canvas");
  element.width = Math.ceil(width * PIN_IMAGE_RATIO);
  element.height = Math.ceil(height * PIN_IMAGE_RATIO);
  const context = element.getContext("2d");
  if (!context) throw new Error("Map pin canvas is unavailable");
  context.scale(PIN_IMAGE_RATIO, PIN_IMAGE_RATIO);
  return { element, context };
}

export function priceImageId(label: string, highlighted = false): string {
  return `${PIN_IMAGE_PREFIX}${highlighted ? 'highlight:' : ''}${encodeURIComponent(label)}`;
}

export function featuredTagImageId(label: string, highlighted = false): string {
  return `${FEATURED_TAG_IMAGE_PREFIX}${highlighted ? 'highlight:' : ''}${encodeURIComponent(label)}`;
}

function pricePinMetrics(label: string) {
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) throw new Error("Map pin canvas is unavailable");
  measure.font = '600 12px "DM Sans", system-ui, sans-serif';
  const pillWidth = Math.ceil(measure.measureText(label).width) + 18;
  const width = Math.max(pillWidth, 30) + 8;
  return { pillWidth, width };
}

/** Keep a DOM popup outside the highlighted GL sprite's screen bounds. */
export function highlightedPinPopupOffset(label: string, side: "n" | "s" | "e" | "w"): [number, number] {
  if (side === "n") return [0, -(68 * 1.06 + 8)];
  if (side === "s") return [0, 8];
  const gap = pricePinMetrics(label).width * 1.06 / 2 + 8;
  return [side === "e" ? gap : -gap, 0];
}

export function makePricePinImage(label: string, highlighted = false): ImageData {
  const { pillWidth, width } = pricePinMetrics(label);
  const { element, context: ctx } = canvas(width, 72);
  const center = width / 2;
  const ink = readSkColor("ink");
  const border = readSkColor("border");
  const primary = readSkColor("primary");
  ctx.shadowColor = "rgba(18,24,38,.22)";
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = highlighted ? ink : "#FFFFFF";
  ctx.strokeStyle = highlighted ? ink : border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect((width - pillWidth) / 2, 3, pillWidth, 22, 8);
  ctx.fill();
  ctx.stroke();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = highlighted ? "#FFFFFF" : ink;
  ctx.font = '600 12px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, center, 14);
  ctx.shadowColor = "rgba(18,24,38,.28)";
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = highlighted ? "#8E241A" : ink;
  ctx.beginPath();
  ctx.moveTo(center - 9, 54);
  ctx.lineTo(center + 9, 54);
  ctx.lineTo(center, 68);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = highlighted ? "#C23B2E" : primary;
  ctx.beginPath();
  ctx.arc(center, 44, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.arc(center, 44, 5, 0, Math.PI * 2);
  ctx.fill();
  return ctx.getImageData(0, 0, element.width, element.height);
}

const compactCount = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export function formatClusterListingCount(count: number): string {
  return count < 1000 ? String(count) : compactCount.format(count);
}

function fillPolygon(ctx: CanvasRenderingContext2D, points: ReadonlyArray<[number, number]>, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fill();
}

function drawFeaturedCrown(ctx: CanvasRenderingContext2D, left: number, top: number): void {
  ctx.save();
  ctx.translate(left + 8, top + 5.75);
  ctx.rotate((-23 * Math.PI) / 180);
  ctx.scale(16 / 22, 11.5 / 16);
  ctx.translate(-11, -8);

  ctx.shadowColor = "rgba(105, 62, 0, 0.30)";
  ctx.shadowBlur = 2.2;
  ctx.shadowOffsetY = 1;
  fillPolygon(ctx, [[2.6, 5.4], [7.2, 8.7], [11, 2.4], [14.8, 8.7], [19.4, 5.4], [17.6, 12.6], [4.4, 12.6]], "#F6BA24");
  ctx.shadowColor = "transparent";

  fillPolygon(ctx, [[2.6, 5.4], [7.2, 8.7], [6.2, 12.6], [4.4, 12.6]], "#FFE885");
  fillPolygon(ctx, [[11, 2.4], [7.2, 8.7], [11, 12.6]], "#FFF09C");
  fillPolygon(ctx, [[11, 2.4], [14.8, 8.7], [11, 12.6]], "#E3970C");
  fillPolygon(ctx, [[19.4, 5.4], [14.8, 8.7], [15.8, 12.6], [17.6, 12.6]], "#D48204");

  ctx.strokeStyle = "#9C5A00";
  ctx.lineWidth = 0.9;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(2.6, 5.4);
  ctx.lineTo(7.2, 8.7);
  ctx.lineTo(11, 2.4);
  ctx.lineTo(14.8, 8.7);
  ctx.lineTo(19.4, 5.4);
  ctx.lineTo(17.6, 12.6);
  ctx.lineTo(4.4, 12.6);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = "#EAA20E";
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.roundRect(4.1, 12.1, 13.8, 2.4, 1.1);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "#FFF2A6";
  ctx.lineWidth = 0.65;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(5.0, 12.9);
  ctx.lineTo(17.0, 12.9);
  ctx.stroke();

  const pearls: ReadonlyArray<[number, number, number, string]> = [
    [2.3, 4.7, 1.55, "#FFE885"],
    [11, 1.95, 1.7, "#FFF2A6"],
    [19.7, 4.7, 1.55, "#FFC938"],
  ];
  ctx.strokeStyle = "#9C5A00";
  ctx.lineWidth = 0.8;
  for (const [cx, cy, r, fill] of pearls) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function makeFeaturedPriceTagImage(label: string, highlighted = false): ImageData {
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) throw new Error("Map pin canvas is unavailable");
  const font = '700 11.5px "DM Sans", system-ui, sans-serif';
  measure.font = font;
  const pillW = Math.max(44, Math.ceil(measure.measureText(label).width) + 18);
  const pillH = 22;
  const padX = 11;
  const topPad = 13;
  const bottomPad = 6;
  const width = pillW + padX * 2;
  const height = topPad + pillH + bottomPad;
  const { element, context: ctx } = canvas(width, height);
  const pillX = padX;
  const pillY = topPad;

  if (highlighted) {
    ctx.strokeStyle = "rgba(221, 161, 36, 0.38)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, pillH / 2);
    ctx.stroke();
  }

  ctx.shadowColor = highlighted ? "rgba(120, 76, 0, 0.24)" : "rgba(138, 90, 0, 0.16)";
  ctx.shadowBlur = highlighted ? 8 : 6;
  ctx.shadowOffsetY = highlighted ? 3 : 2;
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.shadowColor = "transparent";

  ctx.strokeStyle = highlighted ? "#B37400" : "#DDA124";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, pillH / 2);
  ctx.stroke();

  ctx.fillStyle = "#24180B";
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, width / 2, pillY + pillH / 2 + 0.5);

  drawFeaturedCrown(ctx, pillX - 2.5, pillY - 9);
  return ctx.getImageData(0, 0, element.width, element.height);
}

let cachedGemPromise: Promise<ImageData> | null = null;
let cachedGemKey = "";

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load featured gem image: ${url}`));
    img.src = url;
  });
}

export function loadFeaturedGemImage(urls: readonly string[]): Promise<ImageData> {
  const candidates = urls.filter(Boolean);
  const key = candidates.join("|");
  if (cachedGemPromise && cachedGemKey === key) return cachedGemPromise;
  cachedGemKey = key;
  cachedGemPromise = (async () => {
    let loaded: HTMLImageElement | null = null;
    for (const url of candidates) {
      try {
        loaded = await loadHtmlImage(url);
        if (loaded.naturalWidth > 0 && loaded.naturalHeight > 0) break;
      } catch {
        /* try fallback candidate */
      }
    }
    if (!loaded) throw new Error("Unable to load featured gem PNG asset");
    const width = FEATURED_GEM_WIDTH + FEATURED_GEM_PAD * 2;
    const height = FEATURED_GEM_HEIGHT + FEATURED_GEM_PAD * 2;
    const { element, context: ctx } = canvas(width, height);
    // Subtle dark amber tip contact shadow right under the gem point.
    ctx.save();
    ctx.translate(width / 2, FEATURED_GEM_PAD + FEATURED_GEM_HEIGHT - 0.5);
    ctx.scale(6.5, 2.2);
    const tipGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    tipGrad.addColorStop(0, "rgba(120, 62, 0, 0.45)");
    tipGrad.addColorStop(0.75, "rgba(120, 62, 0, 0.14)");
    tipGrad.addColorStop(1, "rgba(120, 62, 0, 0)");
    ctx.fillStyle = tipGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.shadowColor = "rgba(115, 64, 0, 0.26)";
    ctx.shadowBlur = 2.5;
    ctx.shadowOffsetY = 1;
    ctx.drawImage(loaded, FEATURED_GEM_PAD, FEATURED_GEM_PAD, FEATURED_GEM_WIDTH, FEATURED_GEM_HEIGHT);
    ctx.shadowColor = "transparent";
    return ctx.getImageData(0, 0, element.width, element.height);
  })();
  cachedGemPromise.catch(() => {
    if (cachedGemKey === key) cachedGemPromise = null;
  });
  return cachedGemPromise;
}

export function makeClusterCountImage(count: number): ImageData {
  const label = formatClusterListingCount(count);
  const font = '700 16px "DM Sans", system-ui, sans-serif';
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) throw new Error("Map count canvas is unavailable");
  measure.font = font;
  const { element, context: ctx } = canvas(Math.max(36, measure.measureText(label).width + 8), 24);
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText(label, element.width / PIN_IMAGE_RATIO / 2, 12);
  return ctx.getImageData(0, 0, element.width, element.height);
}
