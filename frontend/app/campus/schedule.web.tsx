import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  DMSans_700Bold,
} from "@expo-google-fonts/dm-sans";
import { useFonts } from "expo-font";
import { useEffect } from "react";
import { SchedulePage } from "@/components/campus/schedule/SchedulePage";

export default function CampusScheduleWeb() {
  useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
  });

  useEffect(() => {
    if (typeof document === "undefined") return;
    const prev = document.title;
    document.title = "Weekly class schedule · Studently";
    return () => {
      document.title = prev;
    };
  }, []);

  return <SchedulePage />;
}
