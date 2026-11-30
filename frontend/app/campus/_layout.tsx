import { Slot } from "expo-router";
import { RouteGroupErrorBoundary } from "@/components/network/AppErrorBoundary";

export { RouteErrorBoundary as ErrorBoundary } from "@/components/network/AppErrorBoundary";

/** Native: file routes render through Slot (same as hosting). Web uses `_layout.web.tsx`. */
export default function CampusLayout() {
  return (
    <RouteGroupErrorBoundary boundary="campus">
      <Slot />
    </RouteGroupErrorBoundary>
  );
}
