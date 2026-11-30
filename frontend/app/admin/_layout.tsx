import { Stack } from "expo-router";
import { RouteGroupErrorBoundary } from "@/components/network/AppErrorBoundary";

export { RouteErrorBoundary as ErrorBoundary } from "@/components/network/AppErrorBoundary";

export default function AdminNativeLayout() {
  return (
    <RouteGroupErrorBoundary boundary="admin">
      <Stack screenOptions={{ headerShown: false }} />
    </RouteGroupErrorBoundary>
  );
}
