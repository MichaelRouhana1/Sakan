import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Linking, Platform } from "react-native";
import { api } from "@/lib/api";
import {
  derivePermissionState,
  parseSoftAskRecord,
  recordSoftAskDismissal,
  shouldShowSoftAsk,
  type NotificationPermissionState,
  type SoftAskRecord,
} from "./notificationCooldown";
import {
  hasPromptedSoftAskThisLaunch,
  markPromptedSoftAskThisLaunch,
} from "./notificationPromptStore";

const DEVICE_PUSH_TOKEN_KEY = "studently:push-token:v1";
const softAskKey = (userId: string) => `studently:notif-soft-ask:v1:${userId}`;

export const ANDROID_NOTIFICATION_CHANNELS = [
  {
    id: "saved-listings",
    name: "Saved listing updates",
    description: "Price drops and availability updates for listings you saved.",
    importance: Notifications.AndroidImportance.HIGH,
  },
  {
    id: "campus-digest",
    name: "New listings near your campus",
    description: "Alerts when new listings open near your campus.",
    importance: Notifications.AndroidImportance.DEFAULT,
  },
  {
    id: "area-alerts",
    name: "New listings in your areas",
    description: "Alerts when new listings open in your chosen areas.",
    importance: Notifications.AndroidImportance.DEFAULT,
  },
  {
    id: "listing-expiry",
    name: "Listing expiry reminders",
    description: "Heads-up before your published listing expires or renews.",
    importance: Notifications.AndroidImportance.DEFAULT,
  },
] as const;

let channelsPromise: Promise<void> | null = null;
let categoriesPromise: Promise<void> | null = null;

/**
 * Create all Android notification channels.
 * Must be called BEFORE `requestPermissionsAsync()` on Android 13+ (API 33+),
 * otherwise Android may not show the runtime POST_NOTIFICATIONS dialog.
 */
export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== "android") return;
  if (!channelsPromise) {
    channelsPromise = Promise.all(
      ANDROID_NOTIFICATION_CHANNELS.map((channel) =>
        Notifications.setNotificationChannelAsync(channel.id, {
          name: channel.name,
          description: channel.description,
          importance: channel.importance,
        }),
      ),
    )
      .then(() => undefined)
      .catch((error) => {
        channelsPromise = null;
        throw error;
      });
  }
  await channelsPromise;
}

export async function ensureNotificationCategories(): Promise<void> {
  if (!categoriesPromise) {
    categoriesPromise = Notifications.setNotificationCategoryAsync(
      "listing-availability",
      [
        {
          identifier: "still_available",
          buttonTitle: "Yes, still available",
          options: { opensAppToForeground: true },
        },
        {
          identifier: "rented",
          buttonTitle: "Rented",
          options: { opensAppToForeground: true },
        },
      ],
    )
      .then(() => undefined)
      .catch((error) => {
        categoriesPromise = null;
        throw error;
      });
  }
  await categoriesPromise;
}

export async function getNotificationPermissionState(): Promise<NotificationPermissionState> {
  try {
    const current = await Notifications.getPermissionsAsync();
    return derivePermissionState(current);
  } catch {
    return "off";
  }
}

export async function getStoredDevicePushToken(): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(DEVICE_PUSH_TOKEN_KEY);
    return raw && raw.trim().length > 0 ? raw.trim() : null;
  } catch {
    return null;
  }
}

async function setStoredDevicePushToken(token: string): Promise<void> {
  try {
    await AsyncStorage.setItem(DEVICE_PUSH_TOKEN_KEY, token);
  } catch {
    // Non-fatal storage error
  }
}

async function clearStoredDevicePushToken(): Promise<void> {
  try {
    await AsyncStorage.removeItem(DEVICE_PUSH_TOKEN_KEY);
  } catch {
    // Non-fatal storage error
  }
}

export async function readSoftAskRecord(userId: string): Promise<SoftAskRecord> {
  try {
    const raw = await AsyncStorage.getItem(softAskKey(userId));
    return parseSoftAskRecord(raw);
  } catch {
    return parseSoftAskRecord(null);
  }
}

export async function dismissSoftAskForUser(userId: string): Promise<SoftAskRecord> {
  const current = await readSoftAskRecord(userId);
  const next = recordSoftAskDismissal(current);
  try {
    await AsyncStorage.setItem(softAskKey(userId), JSON.stringify(next));
  } catch {
    // Non-fatal storage error
  }
  return next;
}

export async function canShowSoftAskForUser(userId: string): Promise<boolean> {
  if (!userId) return false;
  const [permissionState, record] = await Promise.all([
    getNotificationPermissionState(),
    readSoftAskRecord(userId),
  ]);
  return shouldShowSoftAsk({
    permissionState,
    record,
    promptedThisLaunch: hasPromptedSoftAskThisLaunch(),
  });
}

export function markSoftAskShown(): void {
  markPromptedSoftAskThisLaunch();
}

function resolveEasProjectId(): string | null {
  const fromExpo = Constants.expoConfig?.extra?.eas?.projectId;
  if (typeof fromExpo === "string" && fromExpo.trim().length > 0) {
    return fromExpo.trim();
  }
  const fromEas = Constants.easConfig?.projectId;
  if (typeof fromEas === "string" && fromEas.trim().length > 0) {
    return fromEas.trim();
  }
  return null;
}

async function fetchCurrentExpoPushToken(): Promise<string | null> {
  if (!Device.isDevice) return null;
  const projectId = resolveEasProjectId();
  if (!projectId) return null;
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  return token && token.trim().length > 0 ? token.trim() : null;
}

/**
 * Deactivates ONLY this device's push token on the server (never `{ all: true }`),
 * so other phones/tablets signed into the same account stay unaffected.
 */
export async function deactivateCurrentDevicePushToken(options?: {
  timeoutMs?: number;
}): Promise<boolean> {
  const timeoutMs = options?.timeoutMs ?? 2500;
  const run = async (): Promise<boolean> => {
    const token = await getStoredDevicePushToken();
    if (!token) return false;
    try {
      await api.delete("/api/users/me/push-tokens", {
        data: { token },
        timeout: timeoutMs,
      });
      await clearStoredDevicePushToken();
      return true;
    } catch {
      return false;
    }
  };
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      run(),
      new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(false), timeoutMs + 250);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Registers this device's Expo push token if and only if OS permission is already granted.
 * NEVER triggers the system permission prompt.
 * If OS permission is no longer granted, deactivates ONLY this device's stored token.
 */
export async function syncPushTokenIfGranted(): Promise<{
  state: NotificationPermissionState;
  tokenRegistered: boolean;
}> {
  await ensureAndroidNotificationChannels();
  await ensureNotificationCategories();

  const state = await getNotificationPermissionState();
  if (state !== "granted") {
    const stored = await getStoredDevicePushToken();
    if (stored) {
      await api.delete("/api/users/me/push-tokens", { data: { token: stored } });
      await clearStoredDevicePushToken();
    }
    return { state, tokenRegistered: false };
  }

  const token = await fetchCurrentExpoPushToken();
  if (!token) {
    return { state, tokenRegistered: false };
  }
  const platform = Platform.OS === "ios" ? "ios" : "android";
  await api.post("/api/users/me/push-tokens", { token, platform });
  await setStoredDevicePushToken(token);
  return { state, tokenRegistered: true };
}

/**
 * Invoked ONLY after the user taps "Turn on" inside our soft-ask or Profile -> Notifications.
 * Creates Android channels BEFORE requesting permission (Android 13+ requirement).
 */
export async function requestNotificationPermissionAndRegister(): Promise<{
  state: NotificationPermissionState;
  tokenRegistered: boolean;
}> {
  await ensureAndroidNotificationChannels();
  await ensureNotificationCategories();

  const current = await Notifications.getPermissionsAsync();
  const currentState = derivePermissionState(current);
  if (currentState === "blocked") {
    await deactivateCurrentDevicePushToken();
    return { state: "blocked", tokenRegistered: false };
  }

  const result =
    currentState === "granted"
      ? current
      : await Notifications.requestPermissionsAsync();
  const nextState = derivePermissionState(result);

  if (nextState !== "granted") {
    await deactivateCurrentDevicePushToken();
    return { state: nextState, tokenRegistered: false };
  }

  try {
    const token = await fetchCurrentExpoPushToken();
    if (!token) {
      return { state: "granted", tokenRegistered: false };
    }
    const platform = Platform.OS === "ios" ? "ios" : "android";
    await api.post("/api/users/me/push-tokens", { token, platform });
    await setStoredDevicePushToken(token);
    return { state: "granted", tokenRegistered: true };
  } catch (error) {
    console.warn("Push token registration failed after permission grant", error);
    return { state: "granted", tokenRegistered: false };
  }
}

export async function openDeviceNotificationSettings(): Promise<void> {
  try {
    await Linking.openSettings();
  } catch {
    // Ignore on platforms where settings cannot open
  }
}
