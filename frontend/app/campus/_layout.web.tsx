import { Slot } from "expo-router";
import { RouteGroupErrorBoundary } from "@/components/network/AppErrorBoundary";
import { CampusShell } from "@/components/campus/CampusShell";

export { RouteErrorBoundary as ErrorBoundary } from "@/components/network/AppErrorBoundary";

export default function CampusWebLayout() {
  return (
    <RouteGroupErrorBoundary boundary="campus">
      <CampusShell>
        <Slot />
      </CampusShell>
    </RouteGroupErrorBoundary>
  );
}
