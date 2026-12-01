import Svg, { Path } from "react-native-svg";

const ORGANIC_CHECK_PATH =
  "M5.4 12.6C5.0 12.0 5.5 11.1 6.3 11.2C7.2 11.3 8.0 12.2 10.3 14.8C12.6 10.7 15.1 7.2 17.5 4.8C18.1 4.2 19.3 4.5 19.3 5.3C19.3 5.8 18.9 6.3 18.4 7.0C15.8 10.4 13.4 14.4 11.7 18.4C11.4 19.1 10.7 19.4 9.9 19.3C9.2 19.2 8.7 18.8 8.3 18.1C7.2 16.0 6.2 14.1 5.4 12.6Z";

const ORGANIC_CROSS_STROKE_1 =
  "M5.2 7.0C4.6 6.1 5.4 4.9 6.5 5.3C8.4 5.9 10.9 8.1 13.0 10.6C15.2 13.1 17.5 15.6 18.9 16.9C19.6 17.6 19.0 19.0 17.8 18.8C16.1 18.5 13.8 16.2 11.4 13.6C9.0 11.1 6.5 8.8 5.2 7.0Z";

const ORGANIC_CROSS_STROKE_2 =
  "M17.3 4.8C18.3 4.1 19.6 5.1 19.0 6.2C17.8 8.4 15.7 11.4 13.2 14.1C10.9 16.6 8.3 18.7 6.8 19.5C5.8 20.0 4.6 19.0 5.3 17.9C6.6 15.9 9.1 13.2 11.5 10.5C13.8 7.9 15.8 5.8 17.3 4.8Z";

/** Organic, slightly curved green checkmark for allowed house rules ("yes"). */
export function OrganicCheckIcon({
  size = 20,
  color = "#129A34",
}: {
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden>
      <Path d={ORGANIC_CHECK_PATH} fill={color} />
    </Svg>
  );
}

/** Matching organic, slightly curved red X for disallowed house rules ("no"). */
export function OrganicCrossIcon({
  size = 20,
  color = "#DC2626",
}: {
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden>
      <Path d={ORGANIC_CROSS_STROKE_1} fill={color} />
      <Path d={ORGANIC_CROSS_STROKE_2} fill={color} />
    </Svg>
  );
}

/** Clean outline cigarette icon for the Smoking house rule title. */
export function CigaretteIcon({
  size = 18,
  color = "#5E5A55",
}: {
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden>
      <Path
        d="M2 15.5h15.5v3.5H2zM20.5 15.5H22v3.5h-1.5zM6 15.5V19"
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M18.5 12.5c0-1.6-1.4-2.1-1.4-3.7 0-1.1.8-1.9 1.6-2.3M21.2 12.5c0-1.5-1.1-2-1.1-3.3"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
    </Svg>
  );
}
