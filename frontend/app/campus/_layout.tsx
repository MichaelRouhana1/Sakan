import { StatusBar } from "expo-status-bar";
import { Platform, View } from "react-native";
import { Stack } from "expo-router";
import { AndroidCampusGlassBar } from "@/components/navigation/AndroidLiquidGlassTabBar";
import { RouteGroupErrorBoundary } from "@/components/network/AppErrorBoundary";

export { RouteErrorBoundary as ErrorBoundary } from "@/components/network/AppErrorBoundary";

export const unstable_settings = {
  anchor: "calculator",
};

/** Native Campus stack — supports iOS swipe-back & Android hardware back across tools. Web uses `_layout.web.tsx`. */
export default function CampusLayout() {
  return (
    <RouteGroupErrorBoundary boundary="campus">
      <View style={{ flex: 1 }}>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            animation: "slide_from_right",
            gestureEnabled: true,
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="calculator" />
          <Stack.Screen name="calendar" />
          <Stack.Screen
            name="schedule"
            options={{ title: "Weekly class schedule" }}
          />
          <Stack.Screen name="benefits/index" />
          <Stack.Screen name="benefits/[id]" />
        </Stack>
        {Platform.OS === "android" ? <AndroidCampusGlassBar /> : null}
      </View>
    </RouteGroupErrorBoundary>
  );
}
