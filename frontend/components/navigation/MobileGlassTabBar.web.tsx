import { Button, TabBar, type TabBarItem } from "glisse";
import { usePathname, useRouter } from "expo-router";
import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type AnchorHTMLAttributes,
  type CSSProperties,
  type MouseEvent,
} from "react";
import { createPortal } from "react-dom";
import { Image, useWindowDimensions } from "react-native";

import {
  MOBILE_FOOTER_MAX_WIDTH,
  computeMobileTabWidth,
  resolveMobileNavTarget,
  resolveTabLabel,
  shouldNavigateOnTabPress,
  tabsForMobileSection,
} from "@/constants/mobileNavConfig";
import { useIsMobileTransitionOverlayOpen } from "@/features/listings/mobileListingTransitionStore";
import { requestOpenMatcher } from "@/features/navigation/matcherBridge";
import {
  setMobileFooterVisible,
  useIsMobileFooterSuppressed,
} from "@/features/navigation/mobileFooterStore";
import { renderMobileNavSvgIcon } from "./glisseIcons";
import { MOBILE_GLASS_NAV_CSS } from "./mobileGlassCss";

const FIND_BOT_ASSET: unknown = require("../../assets/lottie/find-place-bot-icon.png");

function resolveAssetUri(asset: unknown): string | null {
  if (typeof asset === "string" && asset.length > 0) return asset;
  if (asset && typeof asset === "object" && "uri" in asset) {
    const uri = (asset as { uri: unknown }).uri;
    if (typeof uri === "string" && uri.length > 0) return uri;
  }
  if (typeof asset === "number") {
    return Image.resolveAssetSource(asset)?.uri ?? null;
  }
  return null;
}

function scrollActiveContainerToTop(): void {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const targets = [
    document.getElementById("studently-web-shell"),
    document.getElementById("studently-campus"),
    document.querySelector<HTMLElement>("[data-host-scroll-main='true']"),
  ];
  for (const el of targets) {
    if (el && el.scrollTop > 0) {
      el.scrollTo({ top: 0, behavior: "smooth" });
    }
  }
  if (window.scrollY > 0) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function isEditableElement(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const type = (el as HTMLInputElement).type?.toLowerCase();
    return type !== "checkbox" && type !== "radio" && type !== "button" && type !== "submit" && type !== "range";
  }
  return false;
}

/**
 * Anchor wrapper for Glisse `<TabBar link={...}>`.
 * Preserves native `<a href>` semantics (right-click, accessibility, drag-scrub)
 * while suppressing browser full-page reload on unmodified primary clicks so
 * `onValueChange` performs a single SPA transition via Expo Router.
 */
const GlisseRouterLink = forwardRef<
  HTMLAnchorElement,
  AnchorHTMLAttributes<HTMLAnchorElement>
>(function GlisseRouterLink({ onClick, ...props }, ref) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey &&
      event.button === 0
    ) {
      event.preventDefault();
    }
    onClick?.(event);
  };
  return <a ref={ref} {...props} onClick={handleClick} />;
});

function useMobileWebKeyboardOpen(): boolean {
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    const vv = window.visualViewport;
    const evaluate = () => {
      const focusedEditable = isEditableElement(document.activeElement);
      if (!focusedEditable) {
        setKeyboardOpen(false);
        return;
      }
      if (!vv) {
        setKeyboardOpen(true);
        return;
      }
      const delta = window.innerHeight - vv.height;
      setKeyboardOpen(delta > 130);
    };

    const onFocusIn = () => evaluate();
    const onFocusOut = () => {
      window.setTimeout(evaluate, 80);
    };

    document.addEventListener("focusin", onFocusIn, true);
    document.addEventListener("focusout", onFocusOut, true);
    vv?.addEventListener("resize", evaluate);
    window.addEventListener("resize", evaluate);

    return () => {
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("focusout", onFocusOut, true);
      vv?.removeEventListener("resize", evaluate);
      window.removeEventListener("resize", evaluate);
    };
  }, []);

  return keyboardOpen;
}

/**
 * Floating iOS 26 Liquid Glass footer navigation dock for Mobile Web
 * (powered by `glisse`), active on all mobile browsers at `< 768px`.
 */
export function MobileGlassTabBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { width: reportedWidth } = useWindowDimensions();
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  const transitionOverlayOpen = useIsMobileTransitionOverlayOpen();
  const suppressedByModal = useIsMobileFooterSuppressed();
  const keyboardOpen = useMobileWebKeyboardOpen();

  // Mount portal only after hydration so SSR static HTML never mismatches.
  useEffect(() => {
    setPortalRoot(document.body);
  }, []);

  // Ensure Skoun's Glisse CSS overrides load in SPA mode (`output: "single"`),
  // where `app/+html.tsx` does not run.
  useLayoutEffect(() => {
    if (typeof document === "undefined") return;
    const id = "studently-glisse-nav-css";
    let style = document.getElementById(id) as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement("style");
      style.id = id;
      document.head.appendChild(style);
    }
    if (style.textContent !== MOBILE_GLASS_NAV_CSS) {
      style.textContent = MOBILE_GLASS_NAV_CSS;
    }
  }, []);

  const viewportWidth =
    reportedWidth > 0
      ? reportedWidth
      : typeof window !== "undefined"
        ? window.innerWidth
        : 1024;

  const isMobileViewport = Boolean(portalRoot) && viewportWidth <= MOBILE_FOOTER_MAX_WIDTH;
  const target = useMemo(() => resolveMobileNavTarget(pathname), [pathname]);

  const hidden =
    !isMobileViewport ||
    !target ||
    transitionOverlayOpen ||
    suppressedByModal ||
    keyboardOpen;

  const visible = !hidden;

  useEffect(() => {
    setMobileFooterVisible(visible);
    return () => setMobileFooterVisible(false);
  }, [visible]);

  const section = target?.section ?? "renter";
  const tabs = useMemo(() => tabsForMobileSection(section), [section]);
  const hasDetachedAction = section === "renter";
  const tabWidth = useMemo(
    () => computeMobileTabWidth(viewportWidth, tabs.length, hasDetachedAction),
    [viewportWidth, tabs.length, hasDetachedAction],
  );

  const tabItems = useMemo<TabBarItem[]>(() => {
    return tabs.map((tab) => {
      const active = target?.activeTab === tab.value;
      return {
        value: tab.value,
        label: resolveTabLabel(tab, viewportWidth),
        href: tab.href,
        icon: renderMobileNavSvgIcon(tab.icon, active),
      };
    });
  }, [tabs, target?.activeTab, viewportWidth]);

  const handleTabChange = useCallback(
    (nextValue: string) => {
      if (!target) return;
      const tab = tabs.find((item) => item.value === nextValue);
      if (!tab) return;
      if (shouldNavigateOnTabPress(target, nextValue)) {
        router.navigate(tab.href as never);
        return;
      }
      scrollActiveContainerToTop();
    },
    [router, tabs, target],
  );

  const handleFindMyPlace = useCallback(() => {
    const normalized = pathname.replace(/\/+$/, "") || "/";
    if (normalized === "/search") {
      if (!requestOpenMatcher()) {
        router.setParams({ guide: "1" } as never);
      }
      return;
    }
    router.push({ pathname: "/search", params: { guide: "1" } } as never);
  }, [pathname, router]);

  const botUri = useMemo(() => resolveAssetUri(FIND_BOT_ASSET), []);

  if (!portalRoot || !isMobileViewport || !target) {
    return null;
  }

  return createPortal(
    <div
      data-theme="light"
      data-testid="mobile-glass-footer"
      data-section={section}
      data-hidden={hidden ? "true" : "false"}
      aria-hidden={hidden || undefined}
      inert={hidden || undefined}
      className="sk-mobile-glass-dock"
    >
      <TabBar
        key={section}
        data-dense={tabs.length >= 5 && viewportWidth <= 360 ? "true" : undefined}
        aria-label={
          section === "host"
            ? "Host navigation"
            : section === "campus"
              ? "Campus navigation"
              : "Main navigation"
        }
        className="sk-mobile-glass-bar"
        style={{ "--lg-tab-width": `${tabWidth}px` } as CSSProperties}
        items={tabItems}
        value={target.activeTab}
        onValueChange={handleTabChange}
        link={GlisseRouterLink}
      />

      {hasDetachedAction ? (
        <Button
          type="button"
          className="sk-mobile-glass-action"
          data-testid="mobile-glass-find-button"
          aria-label="Find my place"
          onClick={handleFindMyPlace}
          icon={
            botUri ? (
              <img
                src={botUri}
                alt=""
                aria-hidden="true"
                className="sk-mobile-glass-bot-img"
              />
            ) : (
              renderMobileNavSvgIcon("search", true)
            )
          }
        />
      ) : null}
    </div>,
    portalRoot,
  );
}
