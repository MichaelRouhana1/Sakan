import { SearchRecentsProvider } from '@/features/search/SearchRecentsProvider';
import { useScreenTracking } from "@/features/analytics/useScreenTracking";
import { Ionicons } from '@expo/vector-icons';
import { DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold } from '@expo-google-fonts/dm-sans';
import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router/react-navigation";
import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import * as WebBrowser from "expo-web-browser";
import { useEffect } from "react";
import { Platform, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import { ClerkProvider } from "@clerk/expo";
import "react-native-gesture-handler";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "react-native-reanimated";

WebBrowser.maybeCompleteAuthSession();

import { useColorScheme } from "@/components/useColorScheme";
import { AuthSessionProvider } from "@/features/auth/AuthSessionProvider";
import {
  CLERK_PUBLISHABLE_KEY,
  ClerkEnabledProvider,
  isClerkEnabled,
} from "@/lib/clerkEnabled";
import { queryClient } from "@/lib/queryClient";
import { NotificationBootstrap } from "@/features/notifications/NotificationBootstrap";
import { NotificationSoftAskSheet } from "@/components/notifications/NotificationSoftAskSheet";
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

export { RouteErrorBoundary as ErrorBoundary } from "@/components/network/AppErrorBoundary";

export const unstable_settings = {
  anchor: "index",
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

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require("../assets/fonts/SpaceMono-Regular.ttf"),
    DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold, ...Ionicons.font,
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

  const tree = (
    <AppErrorBoundary boundary="root">
      <ClerkEnabledProvider value={isClerkEnabled}>
        <AuthSessionProvider>
          <DevCrashTrigger scope="root" />
          <RootLayoutNav />
        </AuthSessionProvider>
      </ClerkEnabledProvider>
    </AppErrorBoundary>
  );

  if (!isClerkEnabled) {
    return tree;
  }

  return (
    <ClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY} tokenCache={tokenCache}>
      {tree}
    </ClerkProvider>
  );
}

function RootLayoutNav() {
  useScreenTracking();
  const colorScheme = useColorScheme();

  return (
    <QueryClientProvider client={queryClient}>
      <NetworkProvider>
        <ServiceStatusProvider>
          <SearchRecentsProvider>
            <NotificationBootstrap />
            <SaveAuthPrompt />
            <GestureHandlerRootView style={{ flex: 1 }}>
              <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
                <View style={{ flex: 1 }}>
                  <OfflineStatusBar />
                  <ServiceStatusBanner />
                  <View style={{ flex: 1 }}>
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
                      <Stack.Screen
                        name="hosting"
                        options={{
                          animation: "slide_from_right",
                          gestureEnabled: true,
                        }}
                      />
                      <Stack.Screen name="campus" />
                      <Stack.Screen name="admin" />
                    </Stack>
                  </View>
                </View>
              </ThemeProvider>
              <GlobalConnectionToast />
              <GlobalMaintenanceNotice />
              <SavedListingToast />
              <NotificationSoftAskSheet />
            </GestureHandlerRootView>
          </SearchRecentsProvider>
        </ServiceStatusProvider>
      </NetworkProvider>
    </QueryClientProvider>
  );
}
