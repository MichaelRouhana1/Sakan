import { Platform } from "react-native";
import { Tabs } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { AndroidLiquidGlassTabBar } from "@/components/navigation/AndroidLiquidGlassTabBar";
import { HOST_MOBILE_TABS } from "@/constants/mobileNavConfig";
import { Lister } from "@/constants/listerTheme";

/**
 * SDK 55+ uses NativeTabs.Trigger.Label / .Icon (standalone Label/Icon
 * imports are ignored, which showed raw route names like "index").
 * Glyphs match the desktop host side nav: house, chart, wallet.
 */
export default function PosterTabsLayout() {
  if (Platform.OS === "android") {
    return (
      <Tabs
        backBehavior="initialRoute"
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: Lister.color.bg },
        }}
        tabBar={(props) => (
          <AndroidLiquidGlassTabBar
            {...props}
            tabs={HOST_MOBILE_TABS}
            accentColor={Lister.color.primary}
          />
        )}
      >
        <Tabs.Screen name="index" options={{ title: "Listings" }} />
        <Tabs.Screen name="analytics" options={{ title: "Analytics" }} />
        <Tabs.Screen name="credits" options={{ title: "Credits" }} />
        <Tabs.Screen name="host-profile" options={{ title: "Profile" }} />
      </Tabs>
    );
  }

  return (
    <NativeTabs
      tintColor={Lister.color.primary}
      labelStyle={{ color: Lister.color.inkMuted }}
      minimizeBehavior="onScrollDown"
      disableTransparentOnScrollEdge
      backBehavior="initialRoute"
      unstable_nativeProps={{ colorScheme: "light" }}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Listings</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "house", selected: "house.fill" }}
          md="home"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="analytics">
        <NativeTabs.Trigger.Label>Analytics</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "chart.bar", selected: "chart.bar.fill" }}
          md="bar_chart"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="credits">
        <NativeTabs.Trigger.Label>Credits</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "wallet.pass", selected: "wallet.pass.fill" }}
          md="account_balance_wallet"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="host-profile">
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "person", selected: "person.fill" }}
          md="person"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
