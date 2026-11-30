import { Slot } from "expo-router";
import { RouteGroupErrorBoundary } from "@/components/network/AppErrorBoundary";

export { RouteErrorBoundary as ErrorBoundary } from "@/components/network/AppErrorBoundary";

export default function HostingLayout() {
  return (
    <RouteGroupErrorBoundary boundary="hosting">
      <Slot />
    </RouteGroupErrorBoundary>
  );
}
