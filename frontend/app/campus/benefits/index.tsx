import { Platform, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CampusTopNav } from "@/components/campus/CampusTopNav";
import { StudentBenefitsPage } from "@/components/campus/StudentBenefitsPage";
import { Studently } from "@/constants/theme";
import { useSafeHardwareBack } from "@/lib/safeBack";

const Screen = Platform.OS === "web" ? View : SafeAreaView;

export default function CampusBenefits() {
  useSafeHardwareBack("/campus" as never);
  return (
    <Screen
      style={styles.root}
      {...(Platform.OS === "web" ? {} : { edges: ["top", "bottom"] })}
    >
      <CampusTopNav />
      <View style={styles.body}>
        <StudentBenefitsPage />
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
