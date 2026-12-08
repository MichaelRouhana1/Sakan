export type UnitSpecIconName =
  | "house"
  | "door-open"
  | "building-2"
  | "droplet"
  | "move-diagonal"
  | "layers"
  | "users"
  | "banknote"
  | "calendar-days"
  | "graduation-cap"
  | "user-check";

export type UnitSpecIconHandle = {
  startAnimation: () => void;
  stopAnimation: () => void;
};

export type UnitSpecIconProps = {
  name: UnitSpecIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  duration?: number;
};
