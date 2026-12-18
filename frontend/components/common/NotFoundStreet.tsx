import { StyleSheet, View } from "react-native";
import Svg, { Circle, Ellipse, G, Path } from "react-native-svg";

import { Studently } from "@/constants/theme";
import { StudentlyLogo } from "./StudentlyLogo";

const { color } = Studently;

// DM Sans Bold's 4, outlined so the street and both baselines scale together.
const four = "M77.8 0V-25.4H9V-46.8L74.2-140H104.8V-48.8H123V-25.4H104.8V0ZM37.8-48.8H79.6V-110.2Z";

function Balcony({ x, y }: { x: number; y: number }) {
  return (
    <G transform={`translate(${x} ${y})`}>
      {[0, 15, 30].map((offset) => (
        <Path key={offset} transform={`translate(${offset} 0)`} fill={color.bgWash} d="M0 24V6Q0 2 5 0Q10 2 10 6V24M5 7V24M0 7H10" />
      ))}
      <Path fill={color.surface} d="M-5 25H45V29H-5Z" />
      <Path d="M-4 25V17H44V25M2 18V25M8 18V25M14 18V25M20 18V25M26 18V25M32 18V25M38 18V25" />
    </G>
  );
}

/** A small street elevation with the Studently pin at the end of the route. */
export function NotFoundStreet() {
  return (
    <View aria-hidden pointerEvents="none" style={styles.street}>
      <Svg width="100%" height="100%" viewBox="0 0 680 232">
        <G fill="none" stroke={color.borderStrong} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round">
          {/* Distant blocks, rooflines and swifts */}
          <Path stroke={color.border} fill={color.surfaceMuted} d="M19 186V151H55V124H85V139H122V112H154V186ZM523 186V134H550V118H592V157H618V132H650V186Z" />
          <Path d="M94 49q7-1 11 6q2-8 10-10M118 24q6 0 8 5q2-6 8-7M536 62q6-1 10 5q2-7 10-9" />
          {/* Left house and its tiled roof */}
          <Path fill={color.surface} d="M51 186V93H109V186ZM109 127H132V186H109" />
          <Path fill={color.primaryMist} d="M44 93L67 75H93L116 93ZM60 93L73 75M87 75L100 93" />
          <Path d="M64 77V63M58 66H70M59 70H69M116 137H124V149H116ZM116 160H124V172H116Z" />
          <Balcony x={60} y={101} />
          <Path fill={color.bgWash} d="M58 186V155a6 6 0 0 1 12 0V186M74 186V151a6 6 0 0 1 12 0V186M90 186V155a6 6 0 0 1 12 0V186" />
          {/* Apartment block with roof terrace */}
          <Path fill={color.surface} d="M565 186V82H625V186ZM542 186V146H565V186Z" />
          <Path d="M561 82H629M569 82V72H621V82M575 72V82M615 72V82M583 72V55H601V72M581 55H603M607 71V39M601 44H613M601 49H613M550 155H557V167H550Z" />
          <Balcony x={575} y={91} />
          <Balcony x={575} y={129} />
          <Path fill={color.bgWash} d="M575 186V169H589V186M601 186V169H615V186" />
          {/* Trees and pavement */}
          <Path fill={color.bgWash} d="M33 174C12 174 27 117 33 117S54 174 33 174ZM638 175C612 175 631 103 638 103S664 175 638 175Z" />
          <Path d="M33 186V148M638 186V144M5 186H132M545 186H675M26 194H68M598 194H640M660 194H666" />
        </G>
        <G fill={color.ink} fillRule="evenodd">
          <Path d={four} transform="translate(130 186)" />
          <Path d={four} transform="translate(418 186)" />
        </G>
        <Ellipse cx={340} cy={193} rx={23} ry={6} fill={color.primarySoft} />
        <Path
          d="M113 206C162 235 255 206 223 201C203 198 214 227 251 223S302 193 340 193"
          fill="none"
          stroke={color.primary}
          strokeWidth={2.5}
          strokeDasharray="6 8"
          strokeLinecap="round"
        />
        <Circle cx={113} cy={206} r={5} fill={color.surface} stroke={color.primary} strokeWidth={3} />
      </Svg>
      <StudentlyLogo size={202} style={styles.pin} />
    </View>
  );
}

const styles = StyleSheet.create({
  street: { width: "100%", maxWidth: 680, aspectRatio: 680 / 232 },
  // Match the pin to the SVG viewBox, including the clear space in the logo asset.
  pin: {
    position: "absolute",
    left: `${(245 / 680) * 100}%`,
    width: `${(202 / 680) * 100}%`,
    height: `${(202 / 232) * 100}%`,
  },
});
