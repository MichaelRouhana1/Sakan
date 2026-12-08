import type { ReactNode } from "react";
import { useServerDocumentContext } from "expo-router/html";
import { brandPaletteCss } from "@/constants/brandPalette";
import { ADMIN_CSS } from "@/styles/adminCssText";
import { CAMPUS_CSS } from "@/styles/campusCssText";
import { desktopCssLengths } from "@/constants/desktopDesign";
import { PROFILE_CSS } from "@/styles/profileCssText";
import { MOBILE_GLASS_NAV_CSS } from "@/components/navigation/mobileGlassCss";

const BG = "#F9FAFB";

/** Applies the stored palette before first paint. Key matches brandPalette.ts. */
const BRAND_PALETTE_BOOT = `(function(){try{if(localStorage.getItem("studently-brand-palette")==="ocean")document.documentElement.setAttribute("data-palette","ocean");}catch(e){}})();`;

/**
 * Registers BEFORE Expo's setupHMR / error overlay listeners so @clerk/shared's
 * unawaited loadScript rejection (clerk/javascript#10483) does not trigger a
 * RedBox when loading offline. Strictly matches `failed_to_load_clerk_js` only.
 */
const CLERK_OFFLINE_GUARD_BOOT = `(function(){try{if(window.__STUDENTLY_CLERK_GUARD_INSTALLED)return;window.__STUDENTLY_CLERK_GUARD_INSTALLED=true;window.addEventListener("unhandledrejection",function(e){var r=e&&e.reason;var hit=false;if(typeof r==="string"){hit=r.indexOf("failed_to_load_clerk_js")!==-1;}else if(r&&typeof r==="object"){hit=r.code==="failed_to_load_clerk_js"||(typeof r.message==="string"&&r.message.indexOf("failed_to_load_clerk_js")!==-1)||(typeof r.stack==="string"&&r.stack.indexOf("failed_to_load_clerk_js")!==-1)||((r.clerkRuntimeError===true||r.name==="ClerkRuntimeError")&&typeof r.message==="string"&&/Failed to load Clerk JS/i.test(r.message));}if(!hit)return;e.preventDefault();e.stopImmediatePropagation();window.__STUDENTLY_CLERK_LOAD_FAILED=true;try{window.dispatchEvent(new CustomEvent("studently:clerk-load-failed"));}catch(_){}console.warn("[Clerk] Clerk JS could not load while offline; will retry automatically on reconnect.");},true);}catch(e){}})();`;

/** Homepage motion + tokens — kept in +html so Expo Router does not treat it as a route module. */
const STUDENTLY_HOME_CSS = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400&display=swap');

${brandPaletteCss}

:root {
  --sk-radius: 8px;
  --sk-radius-pill: 999px;
  --sk-pad-x: clamp(16px, 5vw, 80px);
  --sk-section-y: clamp(32px, 5vw, 48px);
  --sk-font: 'DM Sans', system-ui, sans-serif;
  --shine-degree: -120deg;
  --shine-color: rgba(255,255,255,.45);
}

.studently-home {
  font-family: var(--sk-font);
  color: var(--sk-ink);
  background: var(--sk-bg);
  min-height: 100%;
  -webkit-font-smoothing: antialiased;
}

.studently-home * { box-sizing: border-box; }

.studently-home a { color: inherit; text-decoration: none; cursor: pointer; }
.studently-home button { font-family: inherit; cursor: pointer; }

@keyframes sk-search-move {
  0% { opacity: 0; transform: translateY(100%); }
  33.33% { opacity: 1; transform: translateY(0); }
  66.67% { opacity: 1; transform: translateY(0); }
  100% { opacity: 0; transform: translateY(-100%); }
}

@keyframes sk-chip-shine {
  0% { left: -100%; }
  30%, 100% { left: 100%; }
}

@keyframes sk-skel-shine {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(100%); }
}

@keyframes sk-fade-up {
  from { opacity: 0; transform: translateY(16px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes sk-img-in {
  from { opacity: 0; transform: scale(0.94); }
  to { opacity: 1; transform: scale(1); }
}

@keyframes sk-ripple {
  to { opacity: 0; transform: scale(2.2); }
}

.sk-reveal { animation: sk-fade-up 0.55s ease both; }
.sk-img-anim { animation: sk-img-in 0.35s ease both; }
.sk-search-cycle { animation: sk-search-move 2.8s ease-in-out infinite; }

.sk-chip-shine::after {
  content: '';
  position: absolute;
  top: 0;
  left: -100%;
  width: 55%;
  height: 100%;
  background: linear-gradient(var(--shine-degree), transparent, var(--shine-color), transparent);
  animation: sk-chip-shine 4.2s ease-in-out infinite;
  pointer-events: none;
}

.sk-skel-shine {
  position: relative;
  overflow: hidden;
  background-color: var(--sk-bg-wash);
}
.sk-skel-shine::after,
.sk-skel-sweep {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image: linear-gradient(
    90deg,
    transparent 0%,
    rgba(255, 255, 255, 0.72) 50%,
    transparent 100%
  );
  animation: sk-skel-shine 1s linear infinite;
}

     .sk-rail {
       display: flex;
       gap: 12px;
       overflow-x: auto;
       scrollbar-width: none;
       -webkit-overflow-scrolling: touch;
       scroll-snap-type: x proximity;
       padding-bottom: 4px;
     }
     .sk-rail::-webkit-scrollbar { display: none; }

     .sk-cities-grid {
       overflow: hidden !important;
       overflow-x: hidden !important;
       scrollbar-width: none !important;
       -ms-overflow-style: none !important;
     }
     .sk-cities-grid::-webkit-scrollbar {
       display: none !important;
       width: 0 !important;
       height: 0 !important;
     }

     /* Amber popular-cities card (DevTools parity) */
     .sk-city-card {
       display: flex;
       position: relative;
       width: 100%;
       min-width: 0;
       border-radius: calc(8px * var(--sk-desktop-scale, 1));
       overflow: hidden;
       transition: opacity 0.2s ease-in-out;
     }
     .sk-city-card:hover { opacity: 0.92; }
     .sk-city-card__overlay {
       position: absolute;
       inset: 0;
       z-index: 1;
       pointer-events: none;
       background-image: linear-gradient(
         transparent 36.6%,
         rgba(0, 0, 0, 0.6) 100%
       );
     }
     .sk-city-card__text {
       position: absolute;
       bottom: 0;
       left: 0;
       width: 100%;
       z-index: 2;
       color: #fff !important;
       font-weight: 600 !important;
       text-align: center;
       padding: calc(8px * var(--sk-desktop-scale, 1)) calc(8px * var(--sk-desktop-scale, 1)) calc(10px * var(--sk-desktop-scale, 1));
       font-family: var(--sk-font);
     }

.sk-card:hover .sk-card-img { transform: scale(1.03); }

.sk-nav-solid {
  background: rgba(255,255,255,0.92) !important;
  backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--sk-border) !important;
  color: var(--sk-ink) !important;
}
.sk-nav-solid .sk-nav-link { color: var(--sk-muted) !important; }
.sk-nav-solid .sk-nav-brand { color: var(--sk-primary-deep) !important; }
.sk-nav-solid .sk-nav-cta {
  background: var(--sk-primary) !important;
  color: #fff !important;
}

@media (prefers-reduced-motion: reduce) {
  .sk-reveal, .sk-img-anim, .sk-search-cycle, .sk-chip-shine::after, .sk-skel-shine, .sk-skel-shine::after, .sk-skel-sweep {
    animation: none !important;
  }
  .sk-skel-shine::after, .sk-skel-sweep {
    content: none;
    background-image: none;
  }
  .sk-card:hover .sk-card-img,
  .sk-tile:hover img {
    transform: none !important;
  }
}
`;

export default function Root({ children }: { children: ReactNode }) {
  const { headNodes, bodyNodes, htmlAttributes, bodyAttributes } = useServerDocumentContext();
  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover"
        />
        <meta name="theme-color" content="#EA3F4A" />
        <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16.png" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <script dangerouslySetInnerHTML={{ __html: BRAND_PALETTE_BOOT }} />
        <script dangerouslySetInnerHTML={{ __html: CLERK_OFFLINE_GUARD_BOOT }} />
        <meta
          name="description"
          content="Studently — Lebanon rental classifieds. Find rooms and apartments by area or university, then connect on WhatsApp."
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Figtree:ital,wght@0,400;0,500;0,600;0,700;1,500&family=Outfit:wght@400;500;600;700&display=swap"
        />
        <link
          id="studently-mapbox-css"
          rel="stylesheet"
          href="https://api.mapbox.com/mapbox-gl-js/v3.28.1/mapbox-gl.css"
        />
        <style
          dangerouslySetInnerHTML={{
            __html: `
html {
  height: auto;
  min-height: 100%;
  /* Reserve scrollbar lane so sticky headers don't jump horizontally. */
  scrollbar-gutter: stable;
}
body {
  margin: 0;
  min-height: 100%;
  height: auto;
  background-color: ${BG};
  /* Body (not html) must own scroll — html-only scroll collapsed #root to 0 height. */
  overflow-y: scroll;
  overflow-x: hidden;
  scrollbar-gutter: stable;
  -webkit-font-smoothing: antialiased;
}
#root {
  min-height: 100vh;
  height: auto;
  width: 100%;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
}
#root > div {
  min-height: 100%;
  height: auto;
  width: 100%;
  flex: 1 0 auto;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
}
#studently-web-shell {
  scrollbar-gutter: stable;
}
html:has([data-testid="creation-wizard"]),
body:has([data-testid="creation-wizard"]) {
  overflow: hidden;
  scrollbar-gutter: auto;
}
*, *::before, *::after { box-sizing: border-box; }
a { text-decoration: none; color: inherit; }
button, [role="button"], [role="link"] { cursor: pointer; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
${STUDENTLY_HOME_CSS}
${CAMPUS_CSS}
${desktopCssLengths(PROFILE_CSS)}
${ADMIN_CSS}
${MOBILE_GLASS_NAV_CSS}
`,
          }}
        />
        {headNodes}
      </head>
      <body {...bodyAttributes}>{children}{bodyNodes}</body>
    </html>
  );
}
