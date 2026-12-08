export type AmenityIconName =
  | "zap"
  | "droplet"
  | "wifi"
  | "arrow-up-down"
  | "flame"
  | "building-2"
  | "fan"
  | "washing-machine"
  | "book-open"
  | "box"
  | "utensils"
  | "sun"
  | "car"
  | "thermometer"
  | "shield-check"
  | "dumbbell"
  | "tv"
  | "circle-check";

export type AmenityIconHandle = {
  startAnimation: () => void;
  stopAnimation: () => void;
};

export type AmenityIconProps = {
  name: AmenityIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  duration?: number;
};
