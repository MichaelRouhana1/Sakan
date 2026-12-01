import { useLocalSearchParams } from "expo-router";
import { Platform, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BenefitDetailPage } from "@/components/campus/BenefitDetailPage";
import { CampusTopNav } from "@/components/campus/CampusTopNav";
import { Studently } from "@/constants/theme";
import { useSafeHardwareBack } from "@/lib/safeBack";

const Screen = Platform.OS === "web" ? View : SafeAreaView;

export default function CampusBenefitDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  useSafeHardwareBack("/campus/benefits" as never);

  return (
    <Screen
      style={styles.root}
      {...(Platform.OS === "web" ? {} : { edges: ["top", "bottom"] })}
    >
      <CampusTopNav />
      <View style={styles.body}>
        <BenefitDetailPage id={Array.isArray(id) ? (id[0] ?? "") : (id ?? "")} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Studently.color.bg,
  },
  body: {
    flex: 1,
    paddingHorizontal: 8,
    paddingTop: 16,
  },
});
