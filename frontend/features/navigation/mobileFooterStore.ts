import { useEffect, useSyncExternalStore } from "react";

type Listener = () => void;

const listeners = new Set<Listener>();
const suppressionTokens = new Set<symbol>();
let footerVisible = false;

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Suppresses the mobile floating footer dock until the returned cleanup is
 * called. Reference-counted so overlapping modals/sheets never fight each other.
 */
export function acquireMobileFooterSuppression(): () => void {
  const token = Symbol("mobile-footer-suppression");
  suppressionTokens.add(token);
  emit();
  return () => {
    if (suppressionTokens.delete(token)) {
      emit();
    }
  };
}

export function getMobileFooterSuppressed(): boolean {
  return suppressionTokens.size > 0;
}

export function setMobileFooterVisible(visible: boolean): void {
  if (footerVisible === visible) return;
  footerVisible = visible;
  emit();
}

export function getMobileFooterVisible(): boolean {
  return footerVisible;
}

export function useIsMobileFooterSuppressed(): boolean {
  return useSyncExternalStore(
    subscribe,
    getMobileFooterSuppressed,
    () => false,
  );
}

export function useIsMobileFooterVisible(): boolean {
  return useSyncExternalStore(subscribe, getMobileFooterVisible, () => false);
}

/**
 * Declarative hook for modals, sheets, and drawers to temporarily hide the
 * mobile floating footer dock while open.
 */
export function useSuppressMobileFooter(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    return acquireMobileFooterSuppression();
  }, [active]);
}

/** Test-only reset helper. */
export function __resetMobileFooterStoreForTests(): void {
  suppressionTokens.clear();
  footerVisible = false;
  emit();
}
