export type NotificationPermissionState =
  | "granted"
  | "off"
  | "blocked"
  | "unsupported";

export type SoftAskTrigger =
  | "saved_listing"
  | "campus_selected"
  | "listing_published";

export type SoftAskRecord = {
  dismissals: number;
  lastDismissedAt: number | null;
};

export const SOFT_ASK_FIRST_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const SOFT_ASK_SECOND_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const SOFT_ASK_MAX_DISMISSALS = 3;

export const EMPTY_SOFT_ASK_RECORD: SoftAskRecord = {
  dismissals: 0,
  lastDismissedAt: null,
};

export function derivePermissionState(input: {
  status?: string | null;
  canAskAgain?: boolean | null;
  granted?: boolean | null;
}): Exclude<NotificationPermissionState, "unsupported"> {
  if (input.granted === true || input.status === "granted") {
    return "granted";
  }
  if (input.status === "denied" && input.canAskAgain === false) {
    return "blocked";
  }
  return "off";
}

export function parseSoftAskRecord(raw: string | null): SoftAskRecord {
  if (!raw) return EMPTY_SOFT_ASK_RECORD;
  try {
    const parsed = JSON.parse(raw) as Partial<SoftAskRecord> | null;
    if (!parsed || typeof parsed !== "object") return EMPTY_SOFT_ASK_RECORD;
    const dismissals =
      typeof parsed.dismissals === "number" &&
      Number.isInteger(parsed.dismissals) &&
      parsed.dismissals >= 0
        ? parsed.dismissals
        : 0;
    const lastDismissedAt =
      typeof parsed.lastDismissedAt === "number" &&
      Number.isFinite(parsed.lastDismissedAt) &&
      parsed.lastDismissedAt > 0
        ? parsed.lastDismissedAt
        : null;
    return { dismissals, lastDismissedAt };
  } catch {
    return EMPTY_SOFT_ASK_RECORD;
  }
}

export function recordSoftAskDismissal(
  record: SoftAskRecord,
  now = Date.now(),
): SoftAskRecord {
  return {
    dismissals: Math.max(0, record.dismissals) + 1,
    lastDismissedAt: now,
  };
}

/**
 * Cooldown policy:
 * - Never auto-ask if permission is already granted, blocked in OS Settings, or unsupported.
 * - Max 1 soft-ask per app launch (`promptedThisLaunch`).
 * - 1st "Not now" -> wait 7 days.
 * - 2nd "Not now" -> wait 30 days.
 * - 3rd "Not now" -> stop auto-asking permanently (user can still enable in Profile -> Notifications).
 */
export function shouldShowSoftAsk(input: {
  permissionState: NotificationPermissionState;
  record: SoftAskRecord;
  promptedThisLaunch: boolean;
  now?: number;
}): boolean {
  if (input.permissionState !== "off") return false;
  if (input.promptedThisLaunch) return false;
  const { dismissals, lastDismissedAt } = input.record;
  if (dismissals >= SOFT_ASK_MAX_DISMISSALS) return false;
  if (dismissals === 0) return true;
  if (lastDismissedAt == null) return false;
  const now = input.now ?? Date.now();
  const elapsed = now - lastDismissedAt;
  if (dismissals === 1) {
    return elapsed >= SOFT_ASK_FIRST_COOLDOWN_MS;
  }
  return elapsed >= SOFT_ASK_SECOND_COOLDOWN_MS;
}
