import type { Ionicons } from "@expo/vector-icons";

export type CampusToolMatch = "calculator" | "schedule" | "calendar" | "benefits";

export type CampusTool = {
  href: string;
  label: string;
  /** Header tab text; the full label names the tool on Home cards and in the narrow drawer. */
  shortLabel: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  match: CampusToolMatch;
};

/** Same names and order as the tool cards on Campus Home. The brand lockup is Home. */
export const CAMPUS_TOOLS: readonly CampusTool[] = [
  {
    href: "/campus/calculator",
    label: "Tuition calculator",
    shortLabel: "Tuition",
    icon: "calculator-outline",
    match: "calculator",
  },
  {
    href: "/campus/schedule",
    label: "Weekly class schedule",
    shortLabel: "Schedule",
    icon: "time-outline",
    match: "schedule",
  },
  {
    href: "/campus/calendar",
    label: "Academic calendar",
    shortLabel: "Calendar",
    icon: "calendar-outline",
    match: "calendar",
  },
  {
    href: "/campus/benefits",
    label: "Student benefits",
    shortLabel: "Benefits",
    icon: "gift-outline",
    match: "benefits",
  },
];

/** Benefit detail pages (`/campus/benefits/<id>`) keep "Student benefits" active. */
export function isCampusToolActive(pathname: string, match: CampusToolMatch): boolean {
  return pathname.includes(`/${match}`);
}

export function isCampusHome(pathname: string): boolean {
  return pathname === "/campus" || pathname === "/campus/";
}
