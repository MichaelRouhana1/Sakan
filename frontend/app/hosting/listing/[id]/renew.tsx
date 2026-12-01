import { useLocalSearchParams } from "expo-router";
import { Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { RenewUnitConfirmation } from "@/components/web/host/UnitRenewalControls";
import { HOST_LISTINGS_PATH } from "@/constants/hostRoutes";
import { Studently } from "@/constants/theme";
import { safeBack, useSafeHardwareBack } from "@/lib/safeBack";

export default function RenewUnitRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const hostHome = (Platform.OS === "web" ? HOST_LISTINGS_PATH : "/(poster)/(tabs)") as never;
  useSafeHardwareBack("/(poster)/(tabs)" as never);

  if (Platform.OS === "web") {
    return (
      <View style={{ flex: 1, alignItems: "center", padding: 28 }}>
        <RenewUnitConfirmation listingId={id} onClose={() => safeBack(hostHome)} />
      </View>
    );
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: Studently.color.bg }}
      edges={["top", "bottom"]}
    >
      <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: "center", padding: 20 }}>
        <RenewUnitConfirmation listingId={id} onClose={() => safeBack(hostHome)} />
      </ScrollView>
    </SafeAreaView>
  );
}
