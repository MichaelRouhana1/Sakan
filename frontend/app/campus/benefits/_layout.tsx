import { Stack } from "expo-router";

export const unstable_settings = { anchor: "index" };

// Keep the detail screen in the Benefits history so Back returns to the list.
export default function BenefitsLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, gestureEnabled: true, animation: "slide_from_right" }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="[id]" />
    </Stack>
  );
}
