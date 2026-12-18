import { SearchRecentsProvider } from '@/features/search/SearchRecentsProvider';
import { useScreenTracking } from "@/features/analytics/useScreenTracking";
import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router/react-navigation";
import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import * as WebBrowser from "expo-web-browser";
import { useEffect } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as SecureStore from "expo-secure-store";
import { Ionicons } from "@expo/vector-icons";
import { DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold } from "@expo-google-fonts/dm-sans";
import "react-native-reanimated";

WebBrowser.maybeCompleteAuthSession();

import { installBrandPalette } from "@/constants/installBrandPalette";
import { useColorScheme } from "@/components/useColorScheme";
import { AuthSessionProvider } from "@/features/auth/AuthSessionProvider";
import { ResilientClerkProvider } from "@/features/auth/ResilientClerkProvider";
import { installClerkOfflineWebGuard } from "@/lib/clerkOfflineRecovery";
import { queryClient } from "@/lib/queryClient";
import { NotificationBootstrap } from "@/features/notifications/NotificationBootstrap";
import { SaveAuthPrompt } from "@/features/saved/saveAuthPrompt";
import { SavedListingToast } from "@/features/saved/SavedListingToast";
import { InitialLoadingScreen } from "@/components/common/InitialLoadingScreen";
import { NetworkProvider } from "@/features/network/NetworkProvider";
import { ServiceStatusProvider } from "@/features/network/ServiceStatusProvider";
import { OfflineStatusBar } from "@/components/network/OfflineStatusBar";
import {
  GlobalMaintenanceNotice,
  ServiceStatusBanner,
} from "@/components/network/ServiceStatusBanner";
import { GlobalConnectionToast } from "@/components/network/ConnectionToast";
import {
  AppErrorBoundary,
  DevCrashTrigger,
} from "@/components/network/AppErrorBoundary";
import { MobileListingTransitionHost } from "@/components/listings/detail/MobileListingTransitionHost";
import { MobileGlassTabBar } from "@/components/navigation/MobileGlassTabBar";
import { isMobileListingTransitionViewport } from "@/features/listings/mobileListingTransitionStore";

export { RouteErrorBoundary as ErrorBoundary } from "@/components/network/AppErrorBoundary";

export const unstable_settings = {
  // Browser history owns web back navigation. Prepending the home route also
  // renders an unrelated page beneath direct links before its async chunk loads.
  anchor: Platform.OS === "web" ? undefined : "index",
};

const tokenCache = {
  async getToken(key: string) {
    try {
      if (Platform.OS === "web") {
        return typeof window !== "undefined" ? localStorage.getItem(key) : null;
      }
      return SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  async saveToken(key: string, value: string) {
    try {
      if (Platform.OS === "web") {
        if (typeof window !== "undefined") {
          localStorage.setItem(key, value);
        }
        return;
      }
      return SecureStore.setItemAsync(key, value);
    } catch {
      return;
    }
  },
};

SplashScreen.preventAutoHideAsync();
installBrandPalette();
installClerkOfflineWebGuard();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require("../assets/fonts/SpaceMono-Regular.ttf"),
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
    ...Ionicons.font,
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return <InitialLoadingScreen />;
  }

  return (
    <AppErrorBoundary boundary="root">
      <QueryClientProvider client={queryClient}>
        <NetworkProvider>
          <ServiceStatusProvider>
            <ResilientClerkProvider tokenCache={tokenCache}>
              <AuthSessionProvider>
                <DevCrashTrigger scope="root" />
                <RootLayoutNav />
              </AuthSessionProvider>
            </ResilientClerkProvider>
          </ServiceStatusProvider>
        </NetworkProvider>
      </QueryClientProvider>
    </AppErrorBoundary>
  );
}

function RootLayoutNav() {
  useScreenTracking();
  const colorScheme = useColorScheme();
  const { width } = useWindowDimensions();
  const isMobileWeb =
    Platform.OS === "web" && isMobileListingTransitionViewport(width);
  const rootShellStyle =
    Platform.OS === "web"
      ? ({
          flex: 1,
          height: "100dvh",
          maxHeight: "100dvh",
          overflow: "hidden",
        } as object)
      : { flex: 1 };

  const stackContent = (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: "fade",
        gestureEnabled: false,
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="(renter)" />
      <Stack.Screen name="(poster)" />
      <Stack.Screen name="hosting" />
      <Stack.Screen name="campus" />
      <Stack.Screen name="admin" />
    </Stack>
  );

  return (
    <SearchRecentsProvider>
      <NotificationBootstrap />
      <SaveAuthPrompt />
      <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
        <View style={rootShellStyle}>
          <OfflineStatusBar />
          <ServiceStatusBanner />
          <View style={{ flex: 1, minHeight: 0 }}>
            {isMobileWeb ? (
              <GestureHandlerRootView style={{ flex: 1, minHeight: 0 }}>
                <MobileListingTransitionHost>
                  {stackContent}
                </MobileListingTransitionHost>
              </GestureHandlerRootView>
            ) : (
              stackContent
            )}
          </View>
        </View>
      </ThemeProvider>
      <GlobalConnectionToast />
      <GlobalMaintenanceNotice />
      <SavedListingToast />
      <MobileGlassTabBar />
    </SearchRecentsProvider>
  );
}

