import {
  EMPTY_SOFT_ASK_RECORD,
  type NotificationPermissionState,
  type SoftAskRecord,
} from "./notificationCooldown";

export const ANDROID_NOTIFICATION_CHANNELS = [] as const;

export async function ensureAndroidNotificationChannels(): Promise<void> {}

export async function ensureNotificationCategories(): Promise<void> {}

export async function getNotificationPermissionState(): Promise<NotificationPermissionState> {
  return "unsupported";
}

export async function getStoredDevicePushToken(): Promise<string | null> {
  return null;
}

export async function readSoftAskRecord(_userId: string): Promise<SoftAskRecord> {
  return EMPTY_SOFT_ASK_RECORD;
}

export async function dismissSoftAskForUser(
  _userId: string,
): Promise<SoftAskRecord> {
  return EMPTY_SOFT_ASK_RECORD;
}

export async function canShowSoftAskForUser(_userId: string): Promise<boolean> {
  return false;
}

export function markSoftAskShown(): void {}

export async function deactivateCurrentDevicePushToken(_options?: {
  timeoutMs?: number;
}): Promise<boolean> {
  return false;
}

export async function syncPushTokenIfGranted(): Promise<{
  state: NotificationPermissionState;
  tokenRegistered: boolean;
}> {
  return { state: "unsupported", tokenRegistered: false };
}

export async function requestNotificationPermissionAndRegister(): Promise<{
  state: NotificationPermissionState;
  tokenRegistered: boolean;
}> {
  return { state: "unsupported", tokenRegistered: false };
}

export async function openDeviceNotificationSettings(): Promise<void> {}
