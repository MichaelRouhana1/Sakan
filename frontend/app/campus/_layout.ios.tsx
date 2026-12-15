import { usePathname } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { StatusBar } from "expo-status-bar";
import { RouteGroupErrorBoundary } from "@/components/network/AppErrorBoundary";
import { CAMPUS_MOBILE_TABS, resolveMobileNavTarget } from "@/constants/mobileNavConfig";
import { Studently } from "@/constants/theme";

export { RouteErrorBoundary as ErrorBoundary } from "@/components/network/AppErrorBoundary";

// The /campus alias resolves to the initial tab without adding a Home item.
export const unstable_settings = { anchor: "calculator" };

const symbols = {
  calculator: { default: "plus.forwardslash.minus", selected: "plus.forwardslash.minus" },
  calendar: { default: "calendar", selected: "calendar" },
  schedule: { default: "clock", selected: "clock.fill" },
  benefits: { default: "gift", selected: "gift.fill" },
} as const;

export default function CampusLayout() {
  const target = resolveMobileNavTarget(usePathname());
  return (
    <RouteGroupErrorBoundary boundary="campus">
      <StatusBar style="dark" />
      <NativeTabs
        hidden={target?.section !== "campus"}
        tintColor={Studently.color.primary}
        labelStyle={{ color: Studently.color.inkMuted }}
        disableTransparentOnScrollEdge
        backBehavior="initialRoute"
        unstable_nativeProps={{ colorScheme: "light" }}
      >
        {CAMPUS_MOBILE_TABS.map((tab) => (
          <NativeTabs.Trigger key={tab.value} name={tab.nativeRouteName}>
            <NativeTabs.Trigger.Label>{tab.label}</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon sf={symbols[tab.value]} />
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
    </RouteGroupErrorBoundary>
  );
}
