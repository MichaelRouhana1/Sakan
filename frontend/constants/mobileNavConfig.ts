export type MobileNavSection = "renter" | "host" | "campus";

export type MobileNavIconKey =
  | "search"
  | "heart"
  | "person"
  | "home"
  | "chart"
  | "wallet"
  | "calculator"
  | "calendar"
  | "time"
  | "gift";

export interface MobileNavTabDef {
  value: string;
  label: string;
  /** Shortened label used on narrow viewports (< 390px) to prevent clipping. */
  compactLabel?: string;
  href: string;
  icon: MobileNavIconKey;
  /** Native Expo Router tab screen name for Android `<Tabs>` / Campus `<Stack>`. */
  nativeRouteName: string;
}

export interface MobileNavResolution {
  section: MobileNavSection;
  activeTab: string;
  /**
   * True when `/` (Web Homepage) is mapped onto the Renter `search` tab so
   * tapping `Search` navigates to `/search` instead of only scrolling to top.
   */
  isHomeAlias: boolean;
}

/** Matches `breakpoints.ts` `"mobile"` (< 768px). */
export const MOBILE_FOOTER_MAX_WIDTH = 767;
export const MOBILE_FOOTER_COMPACT_LABEL_MAX_WIDTH = 389;
export const MOBILE_FOOTER_BAR_HEIGHT = 60;
export const MOBILE_FOOTER_CLEARANCE = 96;

/** Bottom offset of the floating Android Liquid Glass dock from the screen edge. */
export function androidGlassDockBottom(safeAreaBottom: number): number {
  return Math.max(safeAreaBottom, 10) + 6;
}

/**
 * Bottom offset for floating pills (Map pill, ProfileModePill) that must sit
 * cleanly above the floating Android Liquid Glass dock (matching iOS NativeTabs).
 */
export function androidAboveGlassDockBottom(
  safeAreaBottom: number,
  gap = 14,
): number {
  return androidGlassDockBottom(safeAreaBottom) + MOBILE_FOOTER_BAR_HEIGHT + gap;
}

export const RENTER_MOBILE_TABS: readonly MobileNavTabDef[] = [
  {
    value: "search",
    label: "Search",
    href: "/search",
    icon: "search",
    nativeRouteName: "(explore)",
  },
  {
    value: "saved",
    label: "Saved",
    href: "/saved",
    icon: "heart",
    nativeRouteName: "saved",
  },
  {
    value: "profile",
    label: "Profile",
    href: "/profile",
    icon: "person",
    nativeRouteName: "profile",
  },
] as const;

export const HOST_MOBILE_TABS: readonly MobileNavTabDef[] = [
  {
    value: "listings",
    label: "Listings",
    href: "/hosting/listing",
    icon: "home",
    nativeRouteName: "index",
  },
  {
    value: "analytics",
    label: "Analytics",
    href: "/hosting/analytics",
    icon: "chart",
    nativeRouteName: "analytics",
  },
  {
    value: "credits",
    label: "Credits",
    href: "/hosting/credits",
    icon: "wallet",
    nativeRouteName: "credits",
  },
  {
    value: "host-profile",
    label: "Profile",
    href: "/host-profile",
    icon: "person",
    nativeRouteName: "host-profile",
  },
] as const;

export const CAMPUS_MOBILE_DEFAULT_HREF = "/campus/calculator" as const;

export const CAMPUS_MOBILE_TABS = [
  {
    value: "calculator",
    label: "Calculator",
    compactLabel: "Calc",
    href: "/campus/calculator",
    icon: "calculator",
    nativeRouteName: "calculator",
  },
  {
    value: "calendar",
    label: "Calendar",
    href: "/campus/calendar",
    icon: "calendar",
    nativeRouteName: "calendar",
  },
  {
    value: "schedule",
    label: "Schedule",
    href: "/campus/schedule",
    icon: "time",
    nativeRouteName: "schedule",
  },
  {
    value: "benefits",
    label: "Benefits",
    href: "/campus/benefits",
    icon: "gift",
    nativeRouteName: "benefits",
  },
] as const satisfies readonly MobileNavTabDef[];

export function tabsForMobileSection(
  section: MobileNavSection,
): readonly MobileNavTabDef[] {
  if (section === "host") return HOST_MOBILE_TABS;
  if (section === "campus") return CAMPUS_MOBILE_TABS;
  return RENTER_MOBILE_TABS;
}

export function resolveTabLabel(
  tab: MobileNavTabDef,
  viewportWidth: number,
): string {
  if (
    tab.compactLabel &&
    viewportWidth > 0 &&
    viewportWidth <= MOBILE_FOOTER_COMPACT_LABEL_MAX_WIDTH
  ) {
    return tab.compactLabel;
  }
  return tab.label;
}

function normalizePathname(raw: string): string {
  const withoutQuery = raw.split(/[?#]/, 1)[0] ?? "";
  if (!withoutQuery || withoutQuery === "/") return "/";
  return withoutQuery.replace(/\/+$/, "") || "/";
}

/**
 * Resolves the active mobile footer section + tab for a given pathname, or
 * returns `null` when the footer dock must be hidden (listing details, create
 * & edit wizards, benefit details, admin, OAuth callback).
 */
export function resolveMobileNavTarget(
  rawPathname: string,
): MobileNavResolution | null {
  const path = normalizePathname(rawPathname);

  // Explicitly suppressed routes (detail pages, wizards, admin, auth callbacks)
  if (
    path === "/admin" ||
    path.startsWith("/admin/") ||
    path === "/create" ||
    path.startsWith("/create/") ||
    path.startsWith("/listing/") ||
    path.startsWith("/edit/") ||
    path.startsWith("/oauth-native-callback")
  ) {
    return null;
  }

  // Host per-listing wizard/leaf screens (analytics drill-in keeps Analytics active)
  if (/^\/hosting\/listing\/[^/]+\/analytics$/.test(path)) {
    return { section: "host", activeTab: "analytics", isHomeAlias: false };
  }
  if (/^\/hosting\/listing\/[^/]+(?:\/.*)?$/.test(path)) {
    return null;
  }

  // Campus benefit detail screen
  if (/^\/campus\/benefits\/[^/]+$/.test(path)) {
    return null;
  }

  // Renter routes (including `/` web homepage alias)
  if (path === "/") {
    return { section: "renter", activeTab: "search", isHomeAlias: true };
  }
  if (path === "/search" || path.startsWith("/search/")) {
    return { section: "renter", activeTab: "search", isHomeAlias: false };
  }
  if (path === "/saved" || path.startsWith("/saved/")) {
    return { section: "renter", activeTab: "saved", isHomeAlias: false };
  }
  if (path === "/profile" || path.startsWith("/profile/")) {
    return { section: "renter", activeTab: "profile", isHomeAlias: false };
  }

  // Host routes
  if (path === "/hosting" || path === "/hosting/listing") {
    return { section: "host", activeTab: "listings", isHomeAlias: false };
  }
  if (path === "/hosting/analytics" || path.startsWith("/hosting/analytics/")) {
    return { section: "host", activeTab: "analytics", isHomeAlias: false };
  }
  if (path === "/hosting/credits" || path.startsWith("/hosting/credits/")) {
    return { section: "host", activeTab: "credits", isHomeAlias: false };
  }
  if (path === "/host-profile" || path.startsWith("/host-profile/")) {
    return { section: "host", activeTab: "host-profile", isHomeAlias: false };
  }

  // Campus routes (`/campus` aliases to the default Calculator tab on mobile)
  if (path === "/campus") {
    return { section: "campus", activeTab: "calculator", isHomeAlias: true };
  }
  if (path === "/campus/calculator" || path.startsWith("/campus/calculator/")) {
    return { section: "campus", activeTab: "calculator", isHomeAlias: false };
  }
  if (path === "/campus/calendar" || path.startsWith("/campus/calendar/")) {
    return { section: "campus", activeTab: "calendar", isHomeAlias: false };
  }
  if (path === "/campus/schedule" || path.startsWith("/campus/schedule/")) {
    return { section: "campus", activeTab: "schedule", isHomeAlias: false };
  }
  if (path === "/campus/benefits") {
    return { section: "campus", activeTab: "benefits", isHomeAlias: false };
  }

  return null;
}

/**
 * Computes a per-tab pixel width that fits comfortably inside `viewportWidth`
 * without horizontal overflow across 320px–767px mobile screens.
 */
export function computeMobileTabWidth(
  viewportWidth: number,
  tabCount: number,
  hasDetachedAction: boolean,
): number {
  const safeCount = Math.max(1, tabCount);
  const effectiveWidth = viewportWidth > 0 ? viewportWidth : 375;
  const dockOuterPad = 24; // 12px left + 12px right
  const barInnerPad = 8; // 4px left + 4px right (--lg-tab-inset)
  const detachedReserve = hasDetachedAction ? 70 : 0; // 60px circle + 10px gap
  const maxDock = Math.min(effectiveWidth - dockOuterPad, 420);
  const available = Math.max(0, maxDock - detachedReserve - barInnerPad);
  const raw = Math.floor(available / safeCount);
  const maxPerTab = safeCount <= 3 ? 92 : safeCount === 4 ? 84 : 74;
  return Math.max(52, Math.min(maxPerTab, raw));
}

/**
 * Returns true if tapping the given tab should navigate to its href instead of
 * only scrolling the current page to top.
 */
export function shouldNavigateOnTabPress(
  target: MobileNavResolution,
  pressedValue: string,
): boolean {
  if (target.activeTab !== pressedValue) return true;
  // On home aliases (`/` -> `search`, `/campus` -> `calculator`), tapping the
  // highlighted default tab navigates to its concrete route instead of only
  // scrolling to top.
  if (target.isHomeAlias) return true;
  return false;
}
