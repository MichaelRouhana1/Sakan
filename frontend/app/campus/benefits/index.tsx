import { StyleSheet, View } from "react-native";
import { CampusTopNav } from "@/components/campus/CampusTopNav";
import { StudentBenefitsPage } from "@/components/campus/StudentBenefitsPage";
import { CAMPUS_MOBILE_DEFAULT_HREF } from "@/constants/mobileNavConfig";
import { Studently } from "@/constants/theme";
import { useSafeHardwareBack } from "@/lib/safeBack";

export default function CampusBenefits() {
  useSafeHardwareBack(CAMPUS_MOBILE_DEFAULT_HREF as never);
  return (
    <View style={styles.root}>
      <CampusTopNav />
      <View style={styles.body}>
        <StudentBenefitsPage />
      </View>
    </View>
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
