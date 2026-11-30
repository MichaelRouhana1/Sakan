import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  DMSans_700Bold,
} from "@expo-google-fonts/dm-sans";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { MobileListingTransitionHost } from "@/components/listings/detail/MobileListingTransitionHost";
import { RouteGroupErrorBoundary } from "@/components/network/AppErrorBoundary";
import { Studently } from "@/constants/theme";

export { RouteErrorBoundary as ErrorBoundary } from "@/components/network/AppErrorBoundary";

export default function RenterLayout() {
  const [loaded] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
  });

  if (!loaded) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: Studently.color.bg,
        }}
      >
        <ActivityIndicator color={Studently.color.primary} />
      </View>
    );
  }

  return (
    <RouteGroupErrorBoundary boundary="renter">
      <MobileListingTransitionHost>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="listing/[id]"
            options={{
              headerShown: false,
              animation: "slide_from_right",
              gestureEnabled: true,
            }}
          />
        </Stack>
      </MobileListingTransitionHost>
    </RouteGroupErrorBoundary>
  );
}
