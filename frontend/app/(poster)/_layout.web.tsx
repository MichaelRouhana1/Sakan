import { Slot } from "expo-router";
import { RouteGroupErrorBoundary } from "@/components/network/AppErrorBoundary";

export { RouteErrorBoundary as ErrorBoundary } from "@/components/network/AppErrorBoundary";

/** Web-only layout for `(poster)` group — pass through without React Navigation Stack wrapper. */
export default function PosterWebLayout() {
  return (
    <RouteGroupErrorBoundary boundary="poster">
      <Slot />
    </RouteGroupErrorBoundary>
  );
}
