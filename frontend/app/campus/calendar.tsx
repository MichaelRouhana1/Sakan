import { Platform, ScrollView, StyleSheet, View } from "react-native";
import { AcademicCalendarPage } from "@/components/campus/AcademicCalendarPage";
import { CampusTopNav } from "@/components/campus/CampusTopNav";
import {
  CAMPUS_MOBILE_DEFAULT_HREF,
  MOBILE_FOOTER_CLEARANCE,
} from "@/constants/mobileNavConfig";
import { Studently } from "@/constants/theme";
import { useSafeHardwareBack } from "@/lib/safeBack";

export default function CampusCalendar() {
  useSafeHardwareBack(CAMPUS_MOBILE_DEFAULT_HREF as never);
  return (
    <View style={styles.root}>
      <CampusTopNav />
      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
      >
        <AcademicCalendarPage />
      </ScrollView>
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
  bodyContent: {
    paddingBottom: Platform.OS === "android" ? MOBILE_FOOTER_CLEARANCE : 32,
  },
});
