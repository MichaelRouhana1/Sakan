import { Stack } from "expo-router";
import { RouteGroupErrorBoundary } from "@/components/network/AppErrorBoundary";
import { AdminAccessGuard } from "@/components/admin-neu/AdminAccessGuard";

export { RouteErrorBoundary as ErrorBoundary } from "@/components/network/AppErrorBoundary";

export default function AdminNativeLayout() {
  return (
    <RouteGroupErrorBoundary boundary="admin">
      <AdminAccessGuard>
        <Stack screenOptions={{ headerShown: false }} />
      </AdminAccessGuard>
    </RouteGroupErrorBoundary>
  );
}
