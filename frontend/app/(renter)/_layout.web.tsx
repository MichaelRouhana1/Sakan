import { Slot } from "expo-router";
import { RouteGroupErrorBoundary } from "@/components/network/AppErrorBoundary";

export { RouteErrorBoundary as ErrorBoundary } from "@/components/network/AppErrorBoundary";

/**
 * Web-only layout for `(renter)` group.
 * Mobile web's shared-card transition host is mounted at root `_layout.tsx`
 * so `/`, `/search`, and `/saved` share a single instance without double-mounting.
 */
export default function RenterWebLayout() {
  return (
    <RouteGroupErrorBoundary boundary="renter">
      <Slot />
    </RouteGroupErrorBoundary>
  );
}
