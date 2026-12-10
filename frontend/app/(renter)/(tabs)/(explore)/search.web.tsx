import { useStableBreakpoint } from "@/lib/breakpoints";
import AppSearchScreen from "@/components/search/AppSearchScreen";
import { FindBrowse } from "@/components/web/FindBrowse";

/**
 * Phone and tablet widths use the app search screen.
 * Desktop (1024px and up) keeps the split list and map.
 */
export default function SearchWebScreen() {
  const bp = useStableBreakpoint();
  if (bp !== "desktop") return <AppSearchScreen />;
  return <FindBrowse />;
}
