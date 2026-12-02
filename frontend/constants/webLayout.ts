import { scaleLength } from "./desktopDesign";

/**
 * Shared web content width — Find browse, top nav, footer, shell.
 * Midway between cramped gutters (1680+) and oversized side margins (1360).
 */
export const WEB_CONTENT_MAX = 1600;
export const WEB_CONTENT_PAD_X = 32;

/** Desktop search-page layout constants shared with wizard card previews. */
export const WEB_SEARCH_SIDEBAR_WIDTH = 300;
export const WEB_SEARCH_MAIN_GAP = 24;
export const WEB_SEARCH_GRID_GAP = 20;
const WEB_SEARCH_DESKTOP_MIN = 1024;
const WEB_SEARCH_TABLET_MIN = 768;

/**
 * Exact desktop/tablet card widths on the web `/search` page (`FindBrowse` +
 * `FindResultsGrid` + `FindBrowseSidebar`), honoring `DesktopDesignProvider`
 * `scaleLength` rounding and the inner scroll-container width (which accounts
 * for classic scrollbars when present).
 */
export function searchPageCardWidths(
  viewportWidth: number,
  scale = 1,
  scrollContainerWidth = viewportWidth,
): { listWidth: number; gridWidth: number; columns: 1 | 2 | 3 } {
  const s = scale || 1;
  const effectiveShell = scrollContainerWidth > 0 ? scrollContainerWidth : viewportWidth;
  const contentMax = scaleLength(WEB_CONTENT_MAX, s);
  const padX = scaleLength(WEB_CONTENT_PAD_X, s);
  const contentWidth = Math.min(effectiveShell, contentMax);
  const innerWidth = Math.max(0, contentWidth - padX * 2);

  const layoutWidth = viewportWidth / s;
  const isDesktop = layoutWidth >= WEB_SEARCH_DESKTOP_MIN;
  const columns: 1 | 2 | 3 = isDesktop ? 3 : layoutWidth >= WEB_SEARCH_TABLET_MIN ? 2 : 1;

  const sidebar = isDesktop ? scaleLength(WEB_SEARCH_SIDEBAR_WIDTH, s) : 0;
  const mainGap = isDesktop ? scaleLength(WEB_SEARCH_MAIN_GAP, s) : 0;
  const listWidth = Math.max(0, innerWidth - mainGap - sidebar);

  const gridGap = scaleLength(WEB_SEARCH_GRID_GAP, s);
  const gridWidth = Math.max(0, (listWidth - gridGap * (columns - 1)) / columns);

  return { listWidth, gridWidth, columns };
}

/**
 * Sticky chrome metrics. Keep nav height in sync with FindFilterBar `top`.
 * Nav uses minHeight = WEB_NAV_HEIGHT so sticky offset stays stable.
 */
export const WEB_NAV_STICKY_TOP = 0;
export const WEB_NAV_HEIGHT = 70;
export const WEB_FILTER_BAR_STICKY_TOP = WEB_NAV_HEIGHT;
/** Nav (~70) + filter bar (~52) + breathing room under chrome. */
export const WEB_SIDEBAR_STICKY_TOP = 134;
