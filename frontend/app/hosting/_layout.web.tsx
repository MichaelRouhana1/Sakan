import { Slot } from "expo-router";
import { RouteGroupErrorBoundary } from "@/components/network/AppErrorBoundary";
import { HostWebShell } from "@/components/web/HostWebShell";

export { RouteErrorBoundary as ErrorBoundary } from "@/components/network/AppErrorBoundary";

export default function HostingWebLayout() {
  return (
    <RouteGroupErrorBoundary boundary="hosting">
      <HostWebShell>
        <Slot />
      </HostWebShell>
    </RouteGroupErrorBoundary>
  );
}
