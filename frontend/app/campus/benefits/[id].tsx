import { useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { BenefitDetailPage } from "@/components/campus/BenefitDetailPage";
import { CampusTopNav } from "@/components/campus/CampusTopNav";
import { Studently } from "@/constants/theme";
import { useSafeHardwareBack } from "@/lib/safeBack";

export default function CampusBenefitDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  useSafeHardwareBack("/campus/benefits" as never);

  return (
    <View style={styles.root}>
      <CampusTopNav />
      <View style={styles.body}>
        <BenefitDetailPage id={Array.isArray(id) ? (id[0] ?? "") : (id ?? "")} />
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
