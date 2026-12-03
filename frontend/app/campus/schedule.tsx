import { Platform, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CampusTopNav } from "@/components/campus/CampusTopNav";
import { SchedulePage } from "@/components/campus/schedule/SchedulePage";
import { Studently } from "@/constants/theme";
import { useSafeHardwareBack } from "@/lib/safeBack";

const Screen = Platform.OS === "web" ? View : SafeAreaView;

export default function CampusSchedule() {
  useSafeHardwareBack("/campus" as never);
  return (
    <Screen
      style={styles.root}
      {...(Platform.OS === "web" ? {} : { edges: ["top", "bottom"] })}
    >
      <CampusTopNav />
      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
      >
        <SchedulePage />
      </ScrollView>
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
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  bodyContent: {
    paddingBottom: 32,
  },
});
