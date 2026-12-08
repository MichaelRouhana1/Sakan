import { memo } from "react";
import { Platform, StyleSheet } from "react-native";
import Svg, { Line, Path } from "react-native-svg";

export type TicketTear =
  | { axis: "vertical"; at: number }
  | { axis: "horizontal"; at: number };

type Props = {
  w: number;
  h: number;
  /** Diameter of the concave corner bites. */
  corner: number;
  /** Diameter of the tear punches at either end of the perforation. */
  notch: number;
  tear: TicketTear;
  fill: string;
  stubFill: string;
  stubOpacity?: number;
  /** Dashed perforation stroke drawn natively in SVG (Android borderStyle:dashed renders solid). */
  perforationColor?: string;
};

const IS_ANDROID = Platform.OS === "android";
/**
 * Android ignores `elevation` on transparent Views, and SVG Gaussian blur
 * filters rasterise ~2GB across a long list. Layered vector paths in the exact
 * ticket silhouette cast a clean, cheap shadow that hugs every corner bite and
 * tear notch. iOS uses native View shadows which already trace SVG alpha.
 */
const PAD_X = IS_ANDROID ? 12 : 0;
const PAD_TOP = IS_ANDROID ? 4 : 0;
const PAD_BOTTOM = IS_ANDROID ? 14 : 0;

function clampTear(
  w: number,
  h: number,
  corner: number,
  notch: number,
  tear: TicketTear,
): number {
  const cr = corner / 2;
  const nr = notch / 2;
  return Math.min(
    Math.max(cr + nr, tear.at),
    (tear.axis === "vertical" ? w : h) - cr - nr,
  );
}

/**
 * Ticket outline traced clockwise from just after the top-left bite.
 * Every arc is concave (sweep=0 while going clockwise), so corners read as
 * bites and the tear punches read as half-circles cut into the edge.
 */
export function ticketOutline(
  w: number,
  h: number,
  corner: number,
  notch: number,
  tear: TicketTear,
): string {
  const cr = corner / 2;
  const nr = notch / 2;
  const at = clampTear(w, h, corner, notch, tear);
  const bite = (x: number, y: number) => `A ${cr} ${cr} 0 0 0 ${x} ${y}`;
  const punch = (x: number, y: number) => `A ${nr} ${nr} 0 0 0 ${x} ${y}`;
  const vertical = tear.axis === "vertical";

  let d = `M ${cr} 0`;
  if (vertical) d += ` L ${at - nr} 0 ${punch(at + nr, 0)}`;
  d += ` L ${w - cr} 0 ${bite(w, cr)}`;
  if (!vertical) d += ` L ${w} ${at - nr} ${punch(w, at + nr)}`;
  d += ` L ${w} ${h - cr} ${bite(w - cr, h)}`;
  if (vertical) d += ` L ${at + nr} ${h} ${punch(at - nr, h)}`;
  d += ` L ${cr} ${h} ${bite(0, h - cr)}`;
  if (!vertical) d += ` L 0 ${at + nr} ${punch(0, at - nr)}`;
  d += ` L 0 ${cr} ${bite(cr, 0)} Z`;
  return d;
}

/**
 * Exact stub sub-path traced clockwise — eliminates `<Defs>/<ClipPath>` masks
 * so Android SVG draws a single cheap path fill per card.
 */
export function ticketStubOutline(
  w: number,
  h: number,
  corner: number,
  notch: number,
  tear: TicketTear,
): string {
  const cr = corner / 2;
  const nr = notch / 2;
  const at = clampTear(w, h, corner, notch, tear);
  const bite = (x: number, y: number) => `A ${cr} ${cr} 0 0 0 ${x} ${y}`;
  const punch = (x: number, y: number) => `A ${nr} ${nr} 0 0 0 ${x} ${y}`;

  if (tear.axis === "vertical") {
    return (
      `M ${at} ${nr}` +
      ` ${punch(at + nr, 0)}` +
      ` L ${w - cr} 0 ${bite(w, cr)}` +
      ` L ${w} ${h - cr} ${bite(w - cr, h)}` +
      ` L ${at + nr} ${h} ${punch(at, h - nr)}` +
      ` Z`
    );
  }

  return (
    `M ${nr} ${at}` +
    ` L ${w - nr} ${at} ${punch(w, at + nr)}` +
    ` L ${w} ${h - cr} ${bite(w - cr, h)}` +
    ` L ${cr} ${h} ${bite(0, h - cr)}` +
    ` L 0 ${at + nr} ${punch(nr, at)}` +
    ` Z`
  );
}

/**
 * Native-only ticket surface. Web masks the DOM box with an SVG luminance
 * mask and casts a CSS drop-shadow; native draws the silhouette, tinted stub,
 * dashed perforation, and (on Android) layered silhouette shadows with pure
 * vector fills — zero `<ClipPath>` or blur filters.
 */
function TicketBackdropBase({
  w,
  h,
  corner,
  notch,
  tear,
  fill,
  stubFill,
  stubOpacity = 1,
  perforationColor = "rgba(186, 196, 210, 0.95)",
}: Props) {
  if (w < 8 || h < 8) return null;

  const rw = Math.round(w);
  const rh = Math.round(h);
  const nr = notch / 2;
  const at = clampTear(rw, rh, corner, notch, tear);
  const d = ticketOutline(rw, rh, corner, notch, tear);
  const stubD = ticketStubOutline(rw, rh, corner, notch, tear);
  const vertical = tear.axis === "vertical";

  const svgW = rw + PAD_X * 2;
  const svgH = rh + PAD_TOP + PAD_BOTTOM;

  return (
    <Svg
      style={[styles.svg, { pointerEvents: "none" }]}
      width={svgW}
      height={svgH}
      viewBox={`${-PAD_X} ${-PAD_TOP} ${svgW} ${svgH}`}
    >
      {IS_ANDROID ? (
        <>
          <Path
            d={d}
            transform="translate(0, 7)"
            fill="rgba(18, 24, 38, 0.03)"
            stroke="rgba(18, 24, 38, 0.025)"
            strokeWidth={8}
            strokeLinejoin="round"
          />
          <Path
            d={d}
            transform="translate(0, 4)"
            fill="rgba(18, 24, 38, 0.045)"
            stroke="rgba(18, 24, 38, 0.035)"
            strokeWidth={4}
            strokeLinejoin="round"
          />
          <Path
            d={d}
            transform="translate(0, 1.5)"
            fill="rgba(18, 24, 38, 0.055)"
            stroke="rgba(18, 24, 38, 0.04)"
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
        </>
      ) : null}
      <Path d={d} fill={fill} />
      <Path d={stubD} fill={stubFill} fillOpacity={stubOpacity} />
      {perforationColor ? (
        <Line
          x1={vertical ? at : nr + 2}
          y1={vertical ? nr + 2 : at}
          x2={vertical ? at : rw - nr - 2}
          y2={vertical ? rh - nr - 2 : at}
          stroke={perforationColor}
          strokeWidth={1.5}
          strokeDasharray="5 5"
          strokeLinecap="round"
        />
      ) : null}
      <Path
        d={d}
        fill="none"
        stroke="rgba(18, 24, 38, 0.08)"
        strokeWidth={1}
      />
    </Svg>
  );
}

export const TicketBackdrop = memo(TicketBackdropBase);

const styles = StyleSheet.create({
  svg: {
    position: "absolute",
    top: -PAD_TOP,
    left: -PAD_X,
  },
});
