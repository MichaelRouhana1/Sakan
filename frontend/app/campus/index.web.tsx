import { useEffect } from "react";
import { useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  DMSans_700Bold,
} from "@expo-google-fonts/dm-sans";
import { useFonts } from "expo-font";
import { CampusHomePage } from "@/components/campus/CampusHomePage";
import {
  CAMPUS_MOBILE_DEFAULT_HREF,
  MOBILE_FOOTER_MAX_WIDTH,
} from "@/constants/mobileNavConfig";

export default function CampusIndexWeb() {
  useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
  });

  const router = useRouter();
  const { width } = useWindowDimensions();
  const isMobileWeb = width > 0 && width <= MOBILE_FOOTER_MAX_WIDTH;

  useEffect(() => {
    if (isMobileWeb) {
      router.replace(CAMPUS_MOBILE_DEFAULT_HREF as never);
    }
  }, [isMobileWeb, router]);

  if (isMobileWeb) return null;

  return <CampusHomePage />;
}
