import { Slot } from "expo-router";
import { useWindowDimensions } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { MobileListingTransitionHost } from "@/components/listings/detail/MobileListingTransitionHost";
import { RouteGroupErrorBoundary } from "@/components/network/AppErrorBoundary";
import { isMobileListingTransitionViewport } from "@/features/listings/mobileListingTransitionStore";

export { RouteErrorBoundary as ErrorBoundary } from "@/components/network/AppErrorBoundary";

/**
 * Web-only layout for `(renter)` group.
 * Desktop (>= 900px) passes through untouched; mobile web wraps in the
 * shared-card open & swipe-dismiss transition host.
 */
export default function RenterWebLayout() {
  const { width } = useWindowDimensions();
  const isMobileWeb = isMobileListingTransitionViewport(width);

  if (!isMobileWeb) {
    return (
      <RouteGroupErrorBoundary boundary="renter">
        <Slot />
      </RouteGroupErrorBoundary>
    );
  }

  return (
    <RouteGroupErrorBoundary boundary="renter">
      <GestureHandlerRootView style={{ flex: 1, minHeight: "100dvh" as unknown as number }}>
        <MobileListingTransitionHost>
          <Slot />
        </MobileListingTransitionHost>
      </GestureHandlerRootView>
    </RouteGroupErrorBoundary>
  );
}
