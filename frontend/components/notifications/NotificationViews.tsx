import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Studently } from "@/constants/theme";
import type {
  NotificationPermissionState,
  SoftAskTrigger,
} from "@/features/notifications/notificationCooldown";
import type { NotificationPreferences } from "@/features/notifications/useNotificationPreferences";

const SURFACE = {
  ground: "#FFFFFF",
  subtle: "#F7F6F3",
  pressed: "#F2F0EC",
  divider: "#ECEAE6",
  border: "#DEDAD3",
  ink: "#1A1A1A",
  muted: "#5E5A55",
  faint: "#8A847C",
  warnBg: "#FFFBEB",
  warnBorder: "#F3D38C",
  warnInk: "#92400E",
  warnIcon: "#B45309",
  okBg: "#ECFDF5",
  okBorder: "#BBF7D0",
  okInk: "#166534",
  okIcon: "#15803D",
} as const;

export function softAskCopy(input: {
  trigger: SoftAskTrigger;
  campusName?: string | null;
}): {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
  footnote: string;
} {
  if (input.trigger === "campus_selected") {
    const campusLabel = input.campusName?.trim();
    return {
      icon: "school-outline",
      title: campusLabel
        ? `New rooms near ${campusLabel}`
        : "New rooms near your campus",
      body: "Get one calm daily summary at 6:00 PM when new listings open near your campus. Never spam.",
      footnote: "Change or turn off alerts anytime in Profile → Notifications.",
    };
  }
  if (input.trigger === "listing_published") {
    return {
      icon: "notifications-outline",
      title: "Keep your listing live",
      body: "Get a 3-day heads-up before your listing expires so you can confirm availability or mark it rented in one tap.",
      footnote: "Manage reminders anytime in Profile → Notifications.",
    };
  }
  return {
    icon: "heart-outline",
    title: "Know if this room changes",
    body: "Get a quick alert if the rent drops or if it’s marked rented before you message on WhatsApp.",
    footnote: "Change or turn off alerts anytime in Profile → Notifications.",
  };
}

export function NotificationSoftAskView({
  trigger,
  campusName,
  busy = false,
  onTurnOn,
  onNotNow,
}: {
  trigger: SoftAskTrigger;
  campusName?: string | null;
  busy?: boolean;
  onTurnOn: () => void;
  onNotNow: () => void;
}) {
  const copy = softAskCopy({ trigger, campusName });
  return (
    <View style={styles.softAskCard} testID={`notif-soft-ask-${trigger}`}>
      <View style={styles.softAskHandle} />
      <View style={styles.softAskIconWell}>
        <Ionicons
          name={copy.icon}
          size={26}
          color={Studently.color.primary}
        />
      </View>
      <Text style={styles.softAskTitle} accessibilityRole="header">
        {copy.title}
      </Text>
      <Text style={styles.softAskBody}>{copy.body}</Text>
      <View style={styles.softAskActions}>
        <Pressable
          onPress={onTurnOn}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Turn on notifications"
          testID="notif-soft-ask-turn-on"
          style={({ pressed }) => [
            styles.primaryBtn,
            pressed && !busy && styles.primaryBtnPressed,
            busy && styles.btnDisabled,
          ]}
        >
          {busy ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>Turn on</Text>
          )}
        </Pressable>
        <Pressable
          onPress={onNotNow}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Not now"
          testID="notif-soft-ask-not-now"
          style={({ pressed }) => [
            styles.secondaryBtn,
            pressed && !busy && styles.secondaryBtnPressed,
            busy && styles.btnDisabled,
          ]}
        >
          <Text style={styles.secondaryBtnText}>Not now</Text>
        </Pressable>
      </View>
      <Text style={styles.softAskFootnote}>{copy.footnote}</Text>
    </View>
  );
}

export function LandlordPostPublishPushCardView({
  status = "ask",
  busy = false,
  onTurnOn,
  onNotNow,
}: {
  status?: "ask" | "enabled";
  busy?: boolean;
  onTurnOn: () => void;
  onNotNow: () => void;
}) {
  if (status === "enabled") {
    return (
      <View style={styles.hostConfirmedCard} testID="host-publish-push-enabled">
        <View style={styles.statusIconOk}>
          <Ionicons name="checkmark" size={18} color={SURFACE.okIcon} />
        </View>
        <View style={styles.hostCardCopy}>
          <Text style={styles.hostConfirmedTitle}>Expiry reminders are on</Text>
          <Text style={styles.hostCardBody}>
            We’ll send a heads-up 3 days before your listing closes.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.hostAskCard} testID="host-publish-push-ask">
      <View style={styles.hostAskTop}>
        <View style={styles.hostAskIconWell}>
          <Ionicons
            name="notifications-outline"
            size={20}
            color={Studently.color.primary}
          />
        </View>
        <View style={styles.hostCardCopy}>
          <Text style={styles.hostAskTitle}>Keep your listing live</Text>
          <Text style={styles.hostCardBody}>
            Turn on reminders for a 3-day heads-up before your listing expires
            so you can confirm availability in one tap.
          </Text>
        </View>
      </View>
      <View style={styles.hostAskActions}>
        <Pressable
          onPress={onTurnOn}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Turn on expiry reminders"
          testID="host-publish-push-turn-on"
          style={({ pressed }) => [
            styles.hostPrimaryBtn,
            pressed && !busy && styles.primaryBtnPressed,
            busy && styles.btnDisabled,
          ]}
        >
          {busy ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.hostPrimaryBtnText}>Turn on</Text>
          )}
        </Pressable>
        <Pressable
          onPress={onNotNow}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Not now"
          testID="host-publish-push-not-now"
          style={({ pressed }) => [
            styles.hostSecondaryBtn,
            pressed && !busy && styles.secondaryBtnPressed,
            busy && styles.btnDisabled,
          ]}
        >
          <Text style={styles.hostSecondaryBtnText}>Not now</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function HostPushBlockedNoticeView({
  onOpenSettings,
}: {
  onOpenSettings: () => void;
}) {
  return (
    <View
      style={styles.hostBlockedBanner}
      accessibilityRole="alert"
      testID="host-reminders-blocked-notice"
    >
      <View style={styles.hostBlockedRow}>
        <View style={styles.hostBlockedIconWell}>
          <Ionicons
            name="notifications-off-outline"
            size={18}
            color={SURFACE.warnIcon}
          />
        </View>
        <View style={styles.hostBlockedCopy}>
          <Text style={styles.hostBlockedTitle}>
            Notifications are blocked on this phone
          </Text>
          <Text style={styles.hostBlockedBody}>
            Turn them back on in device settings so expiry reminders can reach
            you.
          </Text>
        </View>
      </View>
      <Pressable
        onPress={onOpenSettings}
        accessibilityRole="button"
        accessibilityLabel="Open device notification settings"
        testID="host-reminders-open-settings"
        style={({ pressed }) => [
          styles.settingsBtnDark,
          pressed && styles.settingsBtnDarkPressed,
        ]}
      >
        <Ionicons name="settings-outline" size={16} color="#FFFFFF" />
        <Text style={styles.settingsBtnDarkText}>Open Settings</Text>
      </Pressable>
    </View>
  );
}

export function NotificationSettingsView({
  permissionState,
  preferences,
  isPoster,
  campusName,
  requestingPermission = false,
  updating = false,
  disabled = false,
  statusHint,
  onTurnOn,
  onOpenSettings,
  onToggle,
}: {
  permissionState: NotificationPermissionState;
  preferences: NotificationPreferences;
  isPoster: boolean;
  campusName?: string | null;
  requestingPermission?: boolean;
  updating?: boolean;
  disabled?: boolean;
  statusHint?: string | null;
  onTurnOn: () => void;
  onOpenSettings: () => void;
  onToggle: (patch: Partial<NotificationPreferences>) => void;
}) {
  const baseDisabled = disabled || updating;
  const pushPermissionGranted = permissionState === "granted";
  const pushSwitchesDisabled = baseDisabled || !pushPermissionGranted;
  const pushRowsDimmed = !pushPermissionGranted;

  return (
    <View style={styles.settingsWrap}>
      {/* Device OS permission status */}
      {permissionState === "blocked" ? (
        <View
          style={[styles.statusBanner, styles.statusBannerWarn]}
          testID="notif-status-blocked"
        >
          <View style={styles.statusTopRow}>
            <View style={styles.statusIconWarn}>
              <Ionicons
                name="notifications-off-outline"
                size={20}
                color={SURFACE.warnIcon}
              />
            </View>
            <View style={styles.statusCopy}>
              <Text style={styles.statusTitleWarn}>
                Notifications are blocked
              </Text>
              <Text style={styles.statusBodyWarn}>
                Studently can’t send alerts until you allow notifications in
                your phone’s settings.
              </Text>
            </View>
          </View>
          <Pressable
            onPress={onOpenSettings}
            accessibilityRole="button"
            accessibilityLabel="Open Settings"
            testID="notif-open-settings"
            style={({ pressed }) => [
              styles.settingsBtnDark,
              pressed && styles.settingsBtnDarkPressed,
            ]}
          >
            <Ionicons name="settings-outline" size={16} color="#FFFFFF" />
            <Text style={styles.settingsBtnDarkText}>Open Settings</Text>
          </Pressable>
        </View>
      ) : permissionState === "granted" ? (
        <View
          style={[styles.statusBanner, styles.statusBannerOk]}
          testID="notif-status-on"
        >
          <View style={styles.statusTopRow}>
            <View style={styles.statusIconOk}>
              <Ionicons name="checkmark" size={18} color={SURFACE.okIcon} />
            </View>
            <View style={styles.statusCopy}>
              <Text style={styles.statusTitleOk}>
                Notifications are on for this phone
              </Text>
              <Text style={styles.statusBodyOk}>
                Choose which alerts you want below.
              </Text>
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.statusBanner} testID="notif-status-off">
          <View style={styles.statusTopRow}>
            <View style={styles.statusIconNeutral}>
              <Ionicons
                name="notifications-outline"
                size={20}
                color={Studently.color.primary}
              />
            </View>
            <View style={styles.statusCopy}>
              <Text style={styles.statusTitle}>
                Notifications are off on this phone
              </Text>
              <Text style={styles.statusBody}>
                Turn them on to receive alerts for saved rooms and campus
                updates.
              </Text>
            </View>
          </View>
          <Pressable
            onPress={onTurnOn}
            disabled={requestingPermission || disabled}
            accessibilityRole="button"
            accessibilityLabel="Turn on notifications"
            testID="notif-settings-turn-on"
            style={({ pressed }) => [
              styles.statusTurnOnBtn,
              pressed &&
                !requestingPermission &&
                !disabled &&
                styles.primaryBtnPressed,
              (requestingPermission || disabled) && styles.btnDisabled,
            ]}
          >
            {requestingPermission ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.statusTurnOnBtnText}>Turn on</Text>
            )}
          </Pressable>
        </View>
      )}

      {statusHint ? (
        <Text style={styles.statusHintText} accessibilityRole="text">
          {statusHint}
        </Text>
      ) : null}

      {/* Student alerts */}
      <Text style={styles.groupHeading}>Housing alerts</Text>
      <View style={styles.toggleList}>
        <NotificationToggleRow
          label="Saved listing price drops"
          subtitle="Alert me when rent drops on a room I saved."
          value={preferences.savedPriceDropPushEnabled}
          disabled={pushSwitchesDisabled}
          dimmed={pushRowsDimmed}
          testID="notif-toggle-price-drop"
          onValueChange={(savedPriceDropPushEnabled) =>
            onToggle({ savedPriceDropPushEnabled })
          }
        />
        <NotificationToggleRow
          label="Saved listing availability"
          subtitle="Alert me if a saved room is rented, under offer, or opens back up."
          value={preferences.savedAvailabilityPushEnabled}
          disabled={pushSwitchesDisabled}
          dimmed={pushRowsDimmed}
          testID="notif-toggle-availability"
          onValueChange={(savedAvailabilityPushEnabled) =>
            onToggle({ savedAvailabilityPushEnabled })
          }
        />
        <NotificationToggleRow
          label="New rooms near my campus"
          subtitle={
            campusName?.trim()
              ? `At most once daily at 6:00 PM near ${campusName.trim()}.`
              : "Daily 6:00 PM summary once you pick My campus in Profile."
          }
          value={preferences.campusDigestPushEnabled}
          disabled={pushSwitchesDisabled}
          dimmed={pushRowsDimmed}
          testID="notif-toggle-campus-digest"
          onValueChange={(campusDigestPushEnabled) =>
            onToggle({ campusDigestPushEnabled })
          }
          last
        />
      </View>

      {/* Host alerts */}
      {isPoster ? (
        <>
          <Text style={[styles.groupHeading, styles.groupHeadingSpaced]}>
            Hosting reminders
          </Text>
          <View style={styles.toggleList}>
            <NotificationToggleRow
              label="Expiry reminders (Push)"
              subtitle="3-day heads-up and renewal checks on this phone."
              value={preferences.expiryPushEnabled}
              disabled={pushSwitchesDisabled}
              dimmed={pushRowsDimmed}
              testID="notif-toggle-expiry-push"
              onValueChange={(expiryPushEnabled) =>
                onToggle({ expiryPushEnabled })
              }
            />
            <NotificationToggleRow
              label="Expiry reminders (Email)"
              subtitle="Same expiry and renewal updates sent to your email."
              value={preferences.expiryEmailEnabled}
              disabled={baseDisabled}
              dimmed={false}
              testID="notif-toggle-expiry-email"
              onValueChange={(expiryEmailEnabled) =>
                onToggle({ expiryEmailEnabled })
              }
              last
            />
          </View>
        </>
      ) : null}
    </View>
  );
}

function NotificationToggleRow({
  label,
  subtitle,
  value,
  disabled,
  dimmed = false,
  testID,
  onValueChange,
  last = false,
}: {
  label: string;
  subtitle: string;
  value: boolean;
  disabled: boolean;
  dimmed?: boolean;
  testID?: string;
  onValueChange: (next: boolean) => void;
  last?: boolean;
}) {
  return (
    <View
      style={[
        styles.toggleRow,
        !last && styles.toggleRowBorder,
        dimmed && styles.toggleRowDimmed,
      ]}
      pointerEvents={disabled ? "none" : "auto"}
    >
      <View style={styles.toggleCopy}>
        <Text style={styles.toggleLabel}>{label}</Text>
        <Text style={styles.toggleSubtitle}>{subtitle}</Text>
      </View>
      <Switch
        testID={testID}
        accessibilityLabel={label}
        accessibilityState={{ disabled, checked: value }}
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        ios_backgroundColor={SURFACE.border}
        trackColor={{
          false: SURFACE.border,
          true: Studently.color.primary,
        }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Soft-ask bottom sheet card
  softAskCard: {
    backgroundColor: SURFACE.ground,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 28,
    alignItems: "center",
    borderTopWidth: 1,
    borderColor: SURFACE.divider,
  },
  softAskHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: SURFACE.border,
    marginBottom: 20,
  },
  softAskIconWell: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Studently.color.primaryMist,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  softAskTitle: {
    fontFamily: Studently.type.display,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.4,
    color: SURFACE.ink,
    textAlign: "center",
    marginBottom: 8,
  },
  softAskBody: {
    fontFamily: Studently.type.body,
    fontSize: 15,
    lineHeight: 22,
    color: SURFACE.muted,
    textAlign: "center",
    maxWidth: 320,
    marginBottom: 22,
  },
  softAskActions: {
    width: "100%",
    gap: 10,
  },
  primaryBtn: {
    width: "100%",
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: Studently.color.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  primaryBtnPressed: {
    backgroundColor: Studently.color.primaryPressed,
  },
  primaryBtnText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    color: "#FFFFFF",
  },
  secondaryBtn: {
    width: "100%",
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: SURFACE.subtle,
    borderWidth: 1,
    borderColor: SURFACE.border,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  secondaryBtnPressed: {
    backgroundColor: SURFACE.pressed,
  },
  secondaryBtnText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    color: SURFACE.ink,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  softAskFootnote: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    lineHeight: 17,
    color: SURFACE.faint,
    textAlign: "center",
    marginTop: 14,
  },

  // Landlord post-publish inline card
  hostAskCard: {
    marginTop: 16,
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: SURFACE.border,
    backgroundColor: SURFACE.ground,
    gap: 14,
  },
  hostAskTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  hostAskIconWell: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Studently.color.primaryMist,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  hostCardCopy: {
    flex: 1,
    gap: 4,
  },
  hostAskTitle: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 16,
    lineHeight: 21,
    color: SURFACE.ink,
  },
  hostCardBody: {
    fontFamily: Studently.type.body,
    fontSize: 14,
    lineHeight: 20,
    color: SURFACE.muted,
  },
  hostAskActions: {
    flexDirection: "row",
    gap: 10,
  },
  hostPrimaryBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: Studently.color.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  hostPrimaryBtnText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: "#FFFFFF",
  },
  hostSecondaryBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: SURFACE.subtle,
    borderWidth: 1,
    borderColor: SURFACE.border,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  hostSecondaryBtnText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: SURFACE.ink,
  },
  hostConfirmedCard: {
    marginTop: 16,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: SURFACE.okBorder,
    backgroundColor: SURFACE.okBg,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  hostConfirmedTitle: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    lineHeight: 20,
    color: SURFACE.okInk,
  },

  // Host reminders sheet blocked notice
  hostBlockedBanner: {
    marginBottom: 14,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: SURFACE.warnBorder,
    backgroundColor: SURFACE.warnBg,
    gap: 12,
  },
  hostBlockedRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  hostBlockedIconWell: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#FEF3C7",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  hostBlockedCopy: {
    flex: 1,
    gap: 2,
  },
  hostBlockedTitle: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    lineHeight: 19,
    color: SURFACE.warnInk,
  },
  hostBlockedBody: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    lineHeight: 18,
    color: SURFACE.warnInk,
  },

  // Profile -> Notifications sheet content
  settingsWrap: {
    width: "100%",
  },
  statusBanner: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: SURFACE.border,
    backgroundColor: SURFACE.subtle,
    gap: 14,
    marginBottom: 24,
  },
  statusBannerWarn: {
    borderColor: SURFACE.warnBorder,
    backgroundColor: SURFACE.warnBg,
  },
  statusBannerOk: {
    borderColor: SURFACE.okBorder,
    backgroundColor: SURFACE.okBg,
  },
  statusTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  statusIconNeutral: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Studently.color.primaryMist,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  statusIconWarn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FEF3C7",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  statusIconOk: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#D1FAE5",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  statusCopy: {
    flex: 1,
    gap: 3,
  },
  statusTitle: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    lineHeight: 20,
    color: SURFACE.ink,
  },
  statusBody: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    lineHeight: 19,
    color: SURFACE.muted,
  },
  statusTitleWarn: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    lineHeight: 20,
    color: SURFACE.warnInk,
  },
  statusBodyWarn: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    lineHeight: 19,
    color: SURFACE.warnInk,
  },
  statusTitleOk: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    lineHeight: 20,
    color: SURFACE.okInk,
  },
  statusBodyOk: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    lineHeight: 19,
    color: SURFACE.okInk,
  },
  statusTurnOnBtn: {
    alignSelf: "flex-start",
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: Studently.color.primary,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  statusTurnOnBtnText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: "#FFFFFF",
  },
  settingsBtnDark: {
    alignSelf: "flex-start",
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: SURFACE.ink,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  settingsBtnDarkPressed: {
    backgroundColor: "#333333",
  },
  settingsBtnDarkText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: "#FFFFFF",
  },
  statusHintText: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    lineHeight: 18,
    color: SURFACE.muted,
    marginTop: -14,
    marginBottom: 18,
  },
  groupHeading: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 16,
    lineHeight: 22,
    color: SURFACE.ink,
    marginBottom: 8,
  },
  groupHeadingSpaced: {
    marginTop: 26,
  },
  toggleList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: SURFACE.divider,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    paddingVertical: 14,
    minHeight: 62,
  },
  toggleRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: SURFACE.divider,
  },
  toggleRowDimmed: {
    opacity: 0.45,
  },
  toggleCopy: {
    flex: 1,
    gap: 3,
  },
  toggleLabel: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    lineHeight: 20,
    color: SURFACE.ink,
  },
  toggleSubtitle: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    lineHeight: 18,
    color: SURFACE.muted,
  },
});
