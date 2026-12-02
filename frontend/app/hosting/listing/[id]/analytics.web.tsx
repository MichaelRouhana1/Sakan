import {
  useGlobalSearchParams,
  useLocalSearchParams,
  usePathname,
} from "expo-router";
import { HostListingAnalyticsPage } from "@/components/web/host/HostListingAnalyticsPage";
import { HostListingAnalyticsWebLayout } from "@/components/web/host/analytics/HostListingAnalyticsWebLayout.web";

function firstParam(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  return value?.[0] ?? "";
}

function listingIdFromPath(pathname: string): string {
  const match = pathname.match(/\/listing\/([^/]+)\/analytics\/?$/);
  return match?.[1] ?? "";
}

export default function HostListingAnalyticsWebRoute() {
  const pathname = usePathname();
  const local = useLocalSearchParams<{ id: string }>();
  const global = useGlobalSearchParams<{ id: string }>();
  const listingId =
    firstParam(local.id) ||
    firstParam(global.id) ||
    listingIdFromPath(pathname);

  return (
    <HostListingAnalyticsPage
      listingId={listingId}
      WebLayout={HostListingAnalyticsWebLayout}
    />
  );
}
