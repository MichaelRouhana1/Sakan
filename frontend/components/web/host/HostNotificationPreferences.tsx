import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { SquishSwitch } from "@/components/ui/SquishSwitch";
import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import { ConnectionErrorState } from "@/components/network/ConnectionErrorState";
import { ListRowsSkeleton } from "@/components/network/SkeletonPulse";
import {
  HostPushStatusBanner,
  useHostNativePushPermission,
} from "@/components/notifications/HostPushStatusBanner";
import { Studently } from "@/constants/theme";
import { useConnectionLoadState } from "@/features/network/useConnectionLoadState";
import {
  useNotificationPreferences,
  useUpdateNotificationPreferences,
} from "@/features/notifications/useNotificationPreferences";

export function HostNotificationPreferences({ compact = false }: { compact?: boolean }) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const query = useNotificationPreferences();
  const update = useUpdateNotificationPreferences();
  const nativePush = useHostNativePushPermission();
  const connection = useConnectionLoadState({
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    fetchStatus: query.fetchStatus,
    hasData: Boolean(query.data),
    onRetry: () => query.refetch(),
    claimPersistentToast: false,
  });
  if (connection.phase === "skeleton") {
    return <ListRowsSkeleton rows={2} />;
  }
  if (
    connection.phase === "offline_error" ||
    connection.phase === "server_error" ||
    connection.phase === "client_error"
  ) {
    return (
      <ConnectionErrorState
        compact
        variant={
          connection.phase === "offline_error" ? "offline" : "server_error"
        }
        onAction={() => void connection.handleRetry()}
      />
    );
  }
  if (!query.data) return null;
  return (
    <View>
      <HostPushStatusBanner permissionState={nativePush.state} />
      <View style={[styles.card, compact && styles.cardCompact]}>
        <View style={styles.heading}>
          <View style={styles.icon}>
            <Ionicons name="notifications-outline" size={designSize(18)} color={Studently.color.primary} />
          </View>
          <View style={styles.copy}>
            <Text style={styles.title}>Expiry reminders</Text>
            <Text style={styles.body}>Choose how Studently reminds you before a listing closes.</Text>
          </View>
        </View>
        <View style={styles.controls}>
          <PreferenceSwitch
            label="Push"
            value={query.data.expiryPushEnabled}
            disabled={update.isPending}
            onValueChange={(expiryPushEnabled) => {
              update.mutate({ expiryPushEnabled });
              if (expiryPushEnabled && nativePush.state === "off") {
                void nativePush.ensurePermission();
              }
            }}
          />
          <PreferenceSwitch
            label="Email"
            value={query.data.expiryEmailEnabled}
            disabled={update.isPending}
            onValueChange={(expiryEmailEnabled) => update.mutate({ expiryEmailEnabled })}
          />
        </View>
      </View>
    </View>
  );
}

const HOST_PREF_SWITCH_COLORS = {
  track: Studently.color.border,
  trackOn: Studently.color.primarySoft,
  thumb: "#FFFFFF",
  thumbOn: Studently.color.primary,
};

function PreferenceSwitch(props: {
  label: string;
  value: boolean;
  disabled: boolean;
  onValueChange: (value: boolean) => void;
}) {
  const { styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);

  return (
    <View style={styles.switchRow}>
      <Text style={styles.switchLabel}>{props.label}</Text>
      <SquishSwitch
        accessibilityLabel={`${props.label} expiry reminders`}
        value={props.value}
        disabled={props.disabled}
        onValueChange={props.onValueChange}
        colors={HOST_PREF_SWITCH_COLORS}
      />
    </View>
  );
}

const baseStyles = StyleSheet.create({
  card: {
    marginBottom: 24,
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: Studently.color.surface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
  },
  cardCompact: { flexDirection: "column", alignItems: "stretch" },
  heading: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  icon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Studently.color.primaryMist,
  },
  copy: { flex: 1, gap: 2 },
  title: { fontFamily: Studently.type.bodySemi, fontSize: 15, color: Studently.color.ink },
  body: { fontFamily: Studently.type.body, fontSize: 13, lineHeight: 18, color: Studently.color.inkMuted },
  controls: { flexDirection: "row", gap: 16, alignItems: "center" },
  switchRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  switchLabel: { fontFamily: Studently.type.bodyMedium, fontSize: 13, color: Studently.color.ink },
});
