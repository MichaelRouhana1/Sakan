import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

export const FORM_DRAFT_PREFIX = "studently.formDraft.v1:";
const MAX_DRAFT_AGE_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Defensive key blocklist so sensitive fields can never be persisted to device
 * storage even if a caller passes a broader object than intended.
 */
const SENSITIVE_KEY_RE =
  /password|passwd|secret|token|otp|verificationcode|verifycode|cvv|cvc|cardnumber|card_number|pan|authorization|cookie|sessionid|apikey|api_key/i;

export type StoredFormDraft<T> = {
  v: 1;
  savedAt: number;
  data: T;
};

export function formDraftKey(
  userId: string | null | undefined,
  formId: string,
): string {
  const scope = userId && userId.trim().length > 0 ? userId.trim() : "guest";
  return `${FORM_DRAFT_PREFIX}${scope}:${formId}`;
}

export function sanitizeDraftValue<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeDraftValue(item)) as unknown as T;
  }
  const clean: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_RE.test(key)) continue;
    if (typeof entry === "function") continue;
    clean[key] = sanitizeDraftValue(entry);
  }
  return clean as T;
}

function getWebStorage(): Storage | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export async function readFormDraft<T>(
  userId: string | null | undefined,
  formId: string,
): Promise<StoredFormDraft<T> | null> {
  const key = formDraftKey(userId, formId);
  try {
    const raw =
      Platform.OS === "web"
        ? getWebStorage()?.getItem(key) ?? null
        : await AsyncStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredFormDraft<T>> | null;
    if (
      !parsed ||
      parsed.v !== 1 ||
      typeof parsed.savedAt !== "number" ||
      !Number.isFinite(parsed.savedAt) ||
      parsed.data === undefined
    ) {
      await clearFormDraft(userId, formId);
      return null;
    }
    if (Date.now() - parsed.savedAt > MAX_DRAFT_AGE_MS) {
      await clearFormDraft(userId, formId);
      return null;
    }
    return {
      v: 1,
      savedAt: parsed.savedAt,
      data: parsed.data,
    };
  } catch {
    return null;
  }
}

export async function writeFormDraft<T>(
  userId: string | null | undefined,
  formId: string,
  data: T,
  savedAt = Date.now(),
): Promise<number> {
  const key = formDraftKey(userId, formId);
  const envelope: StoredFormDraft<T> = {
    v: 1,
    savedAt,
    data: sanitizeDraftValue(data),
  };
  const serialized = JSON.stringify(envelope);
  try {
    if (Platform.OS === "web") {
      getWebStorage()?.setItem(key, serialized);
    } else {
      await AsyncStorage.setItem(key, serialized);
    }
  } catch {
    // Storage full or restricted private mode — never crash the form.
  }
  return savedAt;
}

/** Synchronous web write used on beforeunload / unmount flush. */
export function writeFormDraftSyncWeb<T>(
  userId: string | null | undefined,
  formId: string,
  data: T,
  savedAt = Date.now(),
): void {
  const storage = getWebStorage();
  if (!storage) return;
  try {
    const envelope: StoredFormDraft<T> = {
      v: 1,
      savedAt,
      data: sanitizeDraftValue(data),
    };
    storage.setItem(formDraftKey(userId, formId), JSON.stringify(envelope));
  } catch {
    // ignore quota / private mode
  }
}

export async function clearFormDraft(
  userId: string | null | undefined,
  formId: string,
): Promise<void> {
  const key = formDraftKey(userId, formId);
  try {
    if (Platform.OS === "web") {
      getWebStorage()?.removeItem(key);
    } else {
      await AsyncStorage.removeItem(key);
    }
  } catch {
    // ignore storage removal errors
  }
}

/**
 * Clears every stored form draft for the signing-out user (and any lingering
 * drafts under the prefix) so nothing leaks across accounts on shared devices.
 */
export async function clearAllFormDraftsOnLogout(
  userId?: string | null,
): Promise<void> {
  const userPrefix = userId ? `${FORM_DRAFT_PREFIX}${userId}:` : null;
  try {
    if (Platform.OS === "web") {
      const storage = getWebStorage();
      if (!storage) return;
      const toRemove: string[] = [];
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (!key) continue;
        if (
          key.startsWith(FORM_DRAFT_PREFIX) &&
          (!userPrefix || key.startsWith(userPrefix) || key.startsWith(`${FORM_DRAFT_PREFIX}guest:`))
        ) {
          toRemove.push(key);
        }
      }
      for (const key of toRemove) {
        storage.removeItem(key);
      }
      return;
    }

    const keys = await AsyncStorage.getAllKeys();
    const toRemove = keys.filter(
      (key) =>
        key.startsWith(FORM_DRAFT_PREFIX) &&
        (!userPrefix || key.startsWith(userPrefix) || key.startsWith(`${FORM_DRAFT_PREFIX}guest:`)),
    );
    if (toRemove.length > 0) {
      await AsyncStorage.multiRemove(toRemove);
    }
  } catch {
    // never block logout on storage cleanup failure
  }
}

export function formatDraftAge(savedAt: number): string {
  const diffMs = Math.max(0, Date.now() - savedAt);
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}
