import AsyncStorage from "@react-native-async-storage/async-storage";
import { updateAnalyticsOptOut } from "@/features/auth/userApi";

let queue: Promise<unknown> = Promise.resolve();
const keyFor = (userId: string) => `@studently/analytics_pending/${userId}`;

function serialize<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => {});
  return next;
}

export function saveAnalyticsPreference(userId: string, optedOut: boolean) {
  return serialize(async () => {
    const key = keyFor(userId);
    await AsyncStorage.setItem(key, String(optedOut));
    await updateAnalyticsOptOut(optedOut);
    await AsyncStorage.removeItem(key);
  });
}

export function syncAnalyticsPreference(userId: string, serverOptOut: boolean) {
  return serialize(async () => {
    const key = keyFor(userId);
    const pending = await AsyncStorage.getItem(key);
    if (pending === null) return serverOptOut;
    const optedOut = pending === "true";
    try {
      await updateAnalyticsOptOut(optedOut);
      await AsyncStorage.removeItem(key);
      return optedOut;
    } catch {
      // Keep the pending choice for the next sync and fail closed.
      return serverOptOut || optedOut;
    }
  });
}
