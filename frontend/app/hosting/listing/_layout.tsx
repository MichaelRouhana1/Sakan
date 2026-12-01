import { Slot, Stack } from "expo-router";
import { Platform } from "react-native";

export const unstable_settings = {
  anchor: "index",
};

export default function HostListingLayout() {
  if (Platform.OS === "web") {
    return <Slot />;
  }
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: "slide_from_right",
        gestureEnabled: true,
      }}
    />
  );
}
