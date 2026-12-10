import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  DMSans_700Bold,
} from "@expo-google-fonts/dm-sans";
import { useFonts } from "expo-font";
import { InitialLoadingScreen } from "@/components/common/InitialLoadingScreen";
import AppHomeScreen from "@/components/home/AppHomeScreen";
import { StudentlyHomePage } from "@/components/web/home/StudentlyHomePage";
import { useStableBreakpoint } from "@/lib/breakpoints";

/**
 * Phone and tablet widths use the app home, including the search bar that
 * sticks and fades in as you scroll. Desktop keeps the marketing homepage.
 */
export default function IndexWeb() {
  const [loaded] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
  });
  const bp = useStableBreakpoint();

  if (!loaded) return <InitialLoadingScreen />;
  if (bp !== "desktop") return <AppHomeScreen />;
  return <StudentlyHomePage />;
}
