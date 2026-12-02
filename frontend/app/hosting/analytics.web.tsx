import { HostAnalyticsPage } from "@/components/web/host/HostAnalyticsPage";
import { HostAnalyticsWebLayout } from "@/components/web/host/analytics/HostAnalyticsWebLayout.web";

export default function HostAnalyticsWebRoute() {
  return <HostAnalyticsPage WebLayout={HostAnalyticsWebLayout} />;
}
