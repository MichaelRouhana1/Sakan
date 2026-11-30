import type { ReactNode, ReactPortal } from "react";

/** Native no-op: portals are only needed on web to stack above RNW Modal portals. */
export function renderAboveModals(_children: ReactNode): ReactPortal | null {
  return null;
}
