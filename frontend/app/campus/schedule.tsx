import { Platform, ScrollView, StyleSheet, View } from "react-native";
import { CampusTopNav } from "@/components/campus/CampusTopNav";
import { SchedulePage } from "@/components/campus/schedule/SchedulePage";
import {
  CAMPUS_MOBILE_DEFAULT_HREF,
  MOBILE_FOOTER_CLEARANCE,
} from "@/constants/mobileNavConfig";
import { Studently } from "@/constants/theme";
import { useSafeHardwareBack } from "@/lib/safeBack";

export default function CampusSchedule() {
  useSafeHardwareBack(CAMPUS_MOBILE_DEFAULT_HREF as never);
  return (
    <View style={styles.root}>
      <CampusTopNav />
      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
      >
        <SchedulePage />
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
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  bodyContent: {
    paddingBottom: Platform.OS === "android" ? MOBILE_FOOTER_CLEARANCE : 32,
  },
});
