import { useLocalSearchParams } from "expo-router";
import { Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { HostExpiryDecisionPage } from "@/components/web/host/HostExpiryDecisionPage";
import { Studently } from "@/constants/theme";
import { useSafeHardwareBack } from "@/lib/safeBack";

export default function HostListingOutcomeRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  useSafeHardwareBack("/(poster)/(tabs)" as never);

  if (Platform.OS === "web") {
    return <HostExpiryDecisionPage listingId={id ?? ""} />;
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: Studently.color.bg }}
      edges={["top", "bottom"]}
    >
      <HostExpiryDecisionPage listingId={id ?? ""} />
    </SafeAreaView>
  );
}
