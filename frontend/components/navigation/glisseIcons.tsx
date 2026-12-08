import type { ReactNode } from "react";
import type { MobileNavIconKey } from "@/constants/mobileNavConfig";

/**
 * Clean 24x24 inline SVG glyphs for Glisse `<TabBar>`.
 * Intentionally omits hardcoded `width`/`height` so Glisse's `.lg-tab-icon > svg`
 * controls sizing and `currentColor` tints both resting and refracted lens layers.
 */
export function renderMobileNavSvgIcon(
  icon: MobileNavIconKey,
  active: boolean,
): ReactNode {
  switch (icon) {
    case "search":
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle
            cx="10.75"
            cy="10.75"
            r="6.75"
            stroke="currentColor"
            strokeWidth={active ? 2.35 : 1.9}
          />
          <path
            d="M15.85 15.85L20.5 20.5"
            stroke="currentColor"
            strokeWidth={active ? 2.35 : 1.9}
            strokeLinecap="round"
          />
        </svg>
      );

    case "heart":
      return active ? (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 20.4c-.3 0-.6-.1-.84-.31C6.14 15.72 3 12.87 3 9.05 3 6.18 5.22 4 8.05 4c1.61 0 3.14.76 3.95 1.98C12.81 4.76 14.34 4 15.95 4 18.78 4 21 6.18 21 9.05c0 3.82-3.14 6.67-8.16 11.04-.24.21-.54.31-.84.31Z" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 19.6C7.1 15.32 4 12.64 4 9.1 4 6.55 5.98 4.6 8.45 4.6c1.49 0 2.91.74 3.55 1.92.64-1.18 2.06-1.92 3.55-1.92C18.02 4.6 20 6.55 20 9.1c0 3.54-3.1 6.22-8 10.5Z"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinejoin="round"
          />
        </svg>
      );

    case "person":
      return active ? (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="7.75" r="4" />
          <path d="M4.25 19.2c0-3.55 3.45-6.2 7.75-6.2s7.75 2.65 7.75 6.2a1.3 1.3 0 0 1-1.3 1.3H5.55a1.3 1.3 0 0 1-1.3-1.3Z" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle
            cx="12"
            cy="7.75"
            r="3.75"
            stroke="currentColor"
            strokeWidth={1.9}
          />
          <path
            d="M4.75 19.5c.35-3.25 3.35-5.5 7.25-5.5s6.9 2.25 7.25 5.5"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinecap="round"
          />
        </svg>
      );

    case "home":
      return active ? (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M11.27 3.34a1.2 1.2 0 0 1 1.46 0l8 6.3a1.2 1.2 0 0 1 .47.95V19a2 2 0 0 1-2 2h-4.4a.8.8 0 0 1-.8-.8v-4.4a1.2 1.2 0 0 0-1.2-1.2h-1.6a1.2 1.2 0 0 0-1.2 1.2v4.4a.8.8 0 0 1-.8.8H4.8a2 2 0 0 1-2-2v-8.41c0-.37.17-.72.47-.95l8-6.3Z" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M3.75 10.6L12 4l8.25 6.6V19a1.5 1.5 0 0 1-1.5 1.5h-4.25v-5.25a1 1 0 0 0-1-1h-3a1 1 0 0 0-1 1v5.25H5.25a1.5 1.5 0 0 1-1.5-1.5v-8.4Z"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinejoin="round"
          />
        </svg>
      );

    case "chart":
      return active ? (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <rect x="3.5" y="12.5" width="4.2" height="8" rx="1.4" />
          <rect x="9.9" y="8" width="4.2" height="12.5" rx="1.4" />
          <rect x="16.3" y="3.5" width="4.2" height="17" rx="1.4" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect
            x="4"
            y="12.5"
            width="3.6"
            height="7.5"
            rx="1.1"
            stroke="currentColor"
            strokeWidth={1.85}
          />
          <rect
            x="10.2"
            y="8.5"
            width="3.6"
            height="11.5"
            rx="1.1"
            stroke="currentColor"
            strokeWidth={1.85}
          />
          <rect
            x="16.4"
            y="4.2"
            width="3.6"
            height="15.8"
            rx="1.1"
            stroke="currentColor"
            strokeWidth={1.85}
          />
        </svg>
      );

    case "wallet":
      return active ? (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M5.5 5A2.5 2.5 0 0 0 3 7.5v9A2.5 2.5 0 0 0 5.5 19h13a2.5 2.5 0 0 0 2.5-2.5v-1.2h-4.3a2.8 2.8 0 0 1 0-5.6H21V8.5A2.5 2.5 0 0 0 18.5 6H6.2a.7.7 0 0 1 0-1.4H18a1 1 0 0 0-1-1H5.5Z" />
          <circle cx="16.9" cy="12.5" r="1.35" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect
            x="3.5"
            y="5.75"
            width="17"
            height="12.5"
            rx="2.5"
            stroke="currentColor"
            strokeWidth={1.9}
          />
          <path
            d="M20.5 9.75h-4.25a2.25 2.25 0 0 0 0 4.5h4.25"
            stroke="currentColor"
            strokeWidth={1.9}
          />
          <circle cx="16.5" cy="12" r="1" fill="currentColor" />
        </svg>
      );

    case "calculator":
      return active ? (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M6.5 3A2.5 2.5 0 0 0 4 5.5v13A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5v-13A2.5 2.5 0 0 0 17.5 3h-11ZM7 6.5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v2.2a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V6.5Zm1.5 6a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Zm3.5 0a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Zm3.5 0a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Zm-7 3.6a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Zm3.5 0a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Zm3.5 0a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect
            x="4.5"
            y="3.5"
            width="15"
            height="17"
            rx="2.3"
            stroke="currentColor"
            strokeWidth={1.9}
          />
          <rect
            x="7.5"
            y="6.25"
            width="9"
            height="3"
            rx="0.8"
            stroke="currentColor"
            strokeWidth={1.6}
          />
          <circle cx="8.5" cy="13" r="1" fill="currentColor" />
          <circle cx="12" cy="13" r="1" fill="currentColor" />
          <circle cx="15.5" cy="13" r="1" fill="currentColor" />
          <circle cx="8.5" cy="16.6" r="1" fill="currentColor" />
          <circle cx="12" cy="16.6" r="1" fill="currentColor" />
          <circle cx="15.5" cy="16.6" r="1" fill="currentColor" />
        </svg>
      );

    case "calendar":
      return active ? (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M7.5 3a.9.9 0 0 1 .9.9V5h7.2V3.9a.9.9 0 1 1 1.8 0V5h1.1A2.5 2.5 0 0 1 21 7.5v1.6H3V7.5A2.5 2.5 0 0 1 5.5 5h1.1V3.9a.9.9 0 0 1 .9-.9Z" />
          <path d="M3 10.6h18v7.9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5v-7.9Z" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect
            x="3.75"
            y="5.25"
            width="16.5"
            height="15"
            rx="2.4"
            stroke="currentColor"
            strokeWidth={1.9}
          />
          <path
            d="M8 3.5v3M16 3.5v3M3.75 9.75h16.5"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinecap="round"
          />
        </svg>
      );

    case "time":
      return active ? (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm.85 4.5a.85.85 0 1 0-1.7 0v4.85c0 .3.16.58.42.73l3.3 1.95a.85.85 0 1 0 .86-1.46l-2.88-1.7V7.5Z"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle
            cx="12"
            cy="12"
            r="8.25"
            stroke="currentColor"
            strokeWidth={1.9}
          />
          <path
            d="M12 7.5v4.75l3.1 1.85"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case "gift":
      return active ? (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M9.1 4.2a2.55 2.55 0 0 0-1.8 4.35h4.1V7.1A2.9 2.9 0 0 0 9.1 4.2Zm5.8 0a2.9 2.9 0 0 0-2.3 2.9v1.45h4.1a2.55 2.55 0 0 0-1.8-4.35Z" />
          <rect x="3" y="9" width="8.25" height="3.6" rx="1" />
          <rect x="12.75" y="9" width="8.25" height="3.6" rx="1" />
          <path d="M4.2 13.8h7.05V20.5H6.2a2 2 0 0 1-2-2v-4.7Zm8.55 0h7.05v4.7a2 2 0 0 1-2 2h-5.05v-6.7Z" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect
            x="3.75"
            y="9.25"
            width="16.5"
            height="3.5"
            rx="1"
            stroke="currentColor"
            strokeWidth={1.85}
          />
          <path
            d="M5 12.75v6a1.75 1.75 0 0 0 1.75 1.75h10.5A1.75 1.75 0 0 0 19 18.75v-6M12 9.25V20.5"
            stroke="currentColor"
            strokeWidth={1.85}
          />
          <path
            d="M12 9.25H8.8a2.15 2.15 0 1 1 0-4.3C10.9 4.95 12 7.2 12 9.25Zm0 0h3.2a2.15 2.15 0 1 0 0-4.3C13.1 4.95 12 7.2 12 9.25Z"
            stroke="currentColor"
            strokeWidth={1.85}
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}
