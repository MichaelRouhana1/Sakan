import { useSyncExternalStore, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SquishSwitch } from "@/components/ui/SquishSwitch";
import { isAnalyticsOptedOut, setAnalyticsOptOut, subscribeAnalytics } from "@/features/analytics/analytics";
import { saveAnalyticsPreference } from "@/features/analytics/preferenceSync";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";

export function AnalyticsPreference() {
  const optedOut = useSyncExternalStore(subscribeAnalytics, isAnalyticsOptedOut, () => true);
  const { isSignedIn, user } = useAuthSession();
  const [error, setError] = useState(false);
  const change = (enabled: boolean) => {
    setError(false);
    void setAnalyticsOptOut(!enabled);
    if (isSignedIn && user) void saveAnalyticsPreference(user.id, !enabled).catch(() => setError(true));
  };
  return <View style={styles.row}>
    <View style={styles.copy}>
      <Text style={styles.title}>Share usage analytics</Text>
      <Text style={styles.body}>Helps us fix confusing steps and improve search. Never includes your messages, phone, or email.</Text>
      {error ? <Text style={styles.body}>Saved on this device. Account sync will retry when you sign in.</Text> : null}
    </View>
    <SquishSwitch accessibilityLabel="Share usage analytics" value={!optedOut} onValueChange={change} />
  </View>;
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 14 },
  copy: { flex: 1 }, title: { fontSize: 15, fontWeight: "600", color: "#1A1A1A" },
  body: { fontSize: 13, lineHeight: 19, color: "#5E5A55", marginTop: 4 },
});
