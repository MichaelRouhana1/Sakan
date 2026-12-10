import { useStableBreakpoint } from "@/lib/breakpoints";
import AppHomeScreen from "@/components/home/AppHomeScreen";
import { StudentlyHomePage } from "@/components/web/home/StudentlyHomePage";

/** Phone and tablet widths use the app home, including the sticky search bar. Desktop keeps the site homepage. */
export default function RenterTabsIndexWeb() {
  const bp = useStableBreakpoint();
  if (bp !== "desktop") return <AppHomeScreen />;
  return <StudentlyHomePage />;
}
