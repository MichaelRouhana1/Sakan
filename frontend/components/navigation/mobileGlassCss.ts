/**
 * Skoun Liquid Glass mobile footer dock CSS overrides for `glisse`.
 * Injected via `useLayoutEffect` in SPA mode (`output: "single"`) and embedded
 * in `app/+html.tsx` for static export (`output: "static"`).
 */
export const MOBILE_GLASS_NAV_CSS = `
.sk-mobile-glass-dock {
  --lg-fill: var(--sk-primary, #EA3F4A);
  --lg-foreground: var(--sk-ink, #1A1A1A);
  --lg-muted: var(--sk-muted, #5E5A55);
  --lg-ring: var(--sk-primary, #EA3F4A);
  --lg-tab-height: 52px;
  --lg-tab-inset: 4px;
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 55;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 0 12px calc(10px + env(safe-area-inset-bottom, 0px));
  pointer-events: none;
  font-family: var(--sk-font, 'DM Sans', system-ui, sans-serif);
  -webkit-font-smoothing: antialiased;
  transform: translate3d(0, 0, 0);
  opacity: 1;
  transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease;
}

.sk-mobile-glass-dock[data-hidden="true"] {
  transform: translate3d(0, calc(100% + 28px), 0);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}

.sk-mobile-glass-dock > * {
  pointer-events: auto;
}

.sk-mobile-glass-dock[data-hidden="true"] > * {
  pointer-events: none;
}

.sk-mobile-glass-bar.lg-tab-bar[data-icons] {
  --lg-tab-height: 52px;
  --lg-tab-inset: 4px;
  --lg-tab-selected: var(--sk-primary, #EA3F4A);
  max-width: 100%;
  box-shadow: 0 8px 26px rgba(18, 24, 38, 0.14), 0 2px 6px rgba(18, 24, 38, 0.08);
}

.sk-mobile-glass-bar.lg-tab-bar[data-icons] .lg-tab-icon > svg {
  width: 22px;
  height: 22px;
}

.sk-mobile-glass-bar.lg-tab-bar[data-icons] :is(.lg-tab, .lg-tab-copy) {
  gap: 2px;
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.sk-mobile-glass-bar.lg-tab-bar[data-icons] .lg-tab-text {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: calc(var(--lg-tab-width, 72px) - 8px);
}

.sk-mobile-glass-bar[data-dense="true"].lg-tab-bar[data-icons] {
  --lg-tab-inset: 5px;
}

.sk-mobile-glass-bar[data-dense="true"].lg-tab-bar[data-icons] :is(.lg-tab, .lg-tab-copy) {
  font-size: 9.5px;
}

.sk-mobile-glass-bar[data-dense="true"].lg-tab-bar[data-icons] .lg-tab-icon > svg {
  width: 20px;
  height: 20px;
}

.sk-mobile-glass-action.lg-button[data-icon="only"] {
  --lg-control-size: 60px;
  flex: none;
  box-shadow: 0 8px 26px rgba(18, 24, 38, 0.14), 0 2px 6px rgba(18, 24, 38, 0.08);
}

.sk-mobile-glass-bot-img {
  width: 34px;
  height: 34px;
  object-fit: contain;
  display: block;
  pointer-events: none;
  user-select: none;
  -webkit-user-drag: none;
}

@media (prefers-reduced-motion: reduce) {
  .sk-mobile-glass-dock {
    transition: none;
  }
}
`;
