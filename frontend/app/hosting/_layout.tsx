import { Stack } from "expo-router";
import { RouteGroupErrorBoundary } from "@/components/network/AppErrorBoundary";

export { RouteErrorBoundary as ErrorBoundary } from "@/components/network/AppErrorBoundary";

/** Native hosting stack (promote / outcome / renew). Web uses `_layout.web.tsx`. */
export default function HostingLayout() {
  return (
    <RouteGroupErrorBoundary boundary="hosting">
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "slide_from_right",
          gestureEnabled: true,
        }}
      />
    </RouteGroupErrorBoundary>
  );
}
