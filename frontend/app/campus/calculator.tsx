import { StyleSheet, View } from "react-native";
import { CampusTopNav } from "@/components/campus/CampusTopNav";
import { TuitionCalculatorPage } from "@/components/campus/TuitionCalculatorPage";
import { Studently } from "@/constants/theme";
import { useSafeHardwareBack } from "@/lib/safeBack";

export default function CampusCalculator() {
  useSafeHardwareBack("/(renter)" as never);
  return (
    <View style={styles.root}>
      <CampusTopNav />
      <View style={styles.body}>
        <TuitionCalculatorPage />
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
    paddingHorizontal: 20,
    paddingTop: 16,
  },
});
