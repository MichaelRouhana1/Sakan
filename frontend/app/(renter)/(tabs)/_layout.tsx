import { useCallback } from "react";
import { Platform } from "react-native";
import { router, Tabs, useSegments } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { AndroidLiquidGlassTabBar } from "@/components/navigation/AndroidLiquidGlassTabBar";
import { RENTER_MOBILE_TABS } from "@/constants/mobileNavConfig";
import { Studently } from "@/constants/theme";
import { useMigrateLocalSaved } from "@/features/saved/useSavedListings";

/**
 * SDK 55+ uses NativeTabs.Trigger.Label / .Icon (standalone Label/Icon
 * imports are ignored, which showed raw route names like "(explore)").
 */
const SEARCH_PATH = "/(renter)/(tabs)/(explore)/search" as const;
const FIND_BOT_ICON = require("../../../assets/lottie/find-place-bot-icon.png");

export default function RenterTabsLayout() {
  useMigrateLocalSaved();
  const segments = useSegments();
  const openFindMyPlace = useCallback(() => {
    if ((segments as readonly string[]).includes("search")) {
      router.setParams({ guide: "1" });
      return;
    }
    router.navigate({
      pathname: SEARCH_PATH,
      params: { guide: "1" },
    } as never);
  }, [segments]);

  if (Platform.OS === "android") {
    return (
      <Tabs
        backBehavior="initialRoute"
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: Studently.color.bg },
        }}
        tabBar={(props) => (
          <AndroidLiquidGlassTabBar
            {...props}
            tabs={RENTER_MOBILE_TABS}
            accentColor={Studently.color.primary}
            detachedAction={{
              iconSource: FIND_BOT_ICON,
              accessibilityLabel: "Find my place",
              onPress: openFindMyPlace,
            }}
          />
        )}
      >
        <Tabs.Screen name="(explore)" options={{ title: "Search" }} />
        <Tabs.Screen name="saved" options={{ title: "Saved" }} />
        <Tabs.Screen name="profile" options={{ title: "Profile" }} />
        <Tabs.Screen name="find" options={{ href: null }} />
      </Tabs>
    );
  }

  return (
    <NativeTabs
      tintColor={Studently.color.primary}
      labelStyle={{ color: Studently.color.inkMuted }}
      minimizeBehavior="onScrollDown"
      disableTransparentOnScrollEdge
      backBehavior="initialRoute"
      unstable_nativeProps={{ colorScheme: "light" }}
    >
      <NativeTabs.Trigger name="(explore)">
        <NativeTabs.Trigger.Label>Search</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "magnifyingglass", selected: "magnifyingglass" }}
          md="search"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="saved">
        <NativeTabs.Trigger.Label>Saved</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "heart", selected: "heart.fill" }}
          md="favorite"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "person", selected: "person.fill" }}
          md="person"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger
        name="find"
        hidden={Platform.OS !== "ios"}
        role={Platform.OS === "ios" ? "search" : undefined}
        disabled={Platform.OS === "ios"}
        accessibilityLabel="Find my place"
        listeners={{ tabPress: openFindMyPlace }}
      >
        <NativeTabs.Trigger.Label hidden>Find my place</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          src={FIND_BOT_ICON}
          renderingMode="original"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
