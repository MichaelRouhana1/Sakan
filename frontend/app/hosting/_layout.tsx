import { Stack } from "expo-router";

/** Native hosting stack (promote / outcome / renew). Web uses `_layout.web.tsx`. */
export default function HostingLayout() {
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
