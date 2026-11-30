import type { ReactNode, ReactPortal } from "react";
import { createPortal } from "react-dom";

/** Portals into document.body so fixed max-z-index bars sit above RNW Modal portals. */
export function renderAboveModals(children: ReactNode): ReactPortal | null {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}
