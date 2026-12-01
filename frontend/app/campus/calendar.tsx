import { Platform, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AcademicCalendarPage } from "@/components/campus/AcademicCalendarPage";
import { CampusTopNav } from "@/components/campus/CampusTopNav";
import { Studently } from "@/constants/theme";
import { useSafeHardwareBack } from "@/lib/safeBack";

const Screen = Platform.OS === "web" ? View : SafeAreaView;

export default function CampusCalendar() {
  useSafeHardwareBack("/campus" as never);
  return (
    <Screen style={styles.root} {...(Platform.OS === "web" ? {} : { edges: ["top", "bottom"] })}>
      <CampusTopNav />
      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
      >
        <AcademicCalendarPage />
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
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  bodyContent: {
    paddingBottom: 32,
  },
});
