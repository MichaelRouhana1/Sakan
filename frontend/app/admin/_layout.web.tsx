import { Slot } from "expo-router";
import { RouteGroupErrorBoundary } from "@/components/network/AppErrorBoundary";
import { AdminNeuShell } from "@/components/admin-neu/AdminNeuShell";

export { RouteErrorBoundary as ErrorBoundary } from "@/components/network/AppErrorBoundary";

export default function AdminWebLayout() {
  return (
    <RouteGroupErrorBoundary boundary="admin">
      <AdminNeuShell>
        <Slot />
      </AdminNeuShell>
    </RouteGroupErrorBoundary>
  );
}
