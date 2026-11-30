/**
 * Shared offline / connection-recovery timing and copy constants.
 * Single source of truth across every data-fetching screen, modal, and global chrome.
 */

/**
 * Duration (ms) skeletons stay visible when the device is confirmed offline
 * with no cached data before swapping to "Unable to connect" + failure toast.
 * Online slow requests do NOT use this timer — they wait for Axios's 15s timeout.
 */
export const OFFLINE_LOAD_TIMEOUT_MS = 5_000;

/**
 * Debounce (ms) before showing the top offline status bar so transient
 * network blips don't flicker the UI. Going back online clears immediately.
 */
export const OFFLINE_BAR_DEBOUNCE_MS = 1_000;

/** Brief feedback pulse (ms) when tapping Refresh/Retry while still offline. */
export const OFFLINE_MANUAL_RETRY_FEEDBACK_MS = 450;

/**
 * Duration (ms) a non-persistent offline toast stays visible when cached data
 * is already on screen or a single action fails offline.
 */
export const OFFLINE_TOAST_AUTO_HIDE_MS = 5_000;

/** Minimum gap (ms) between automatic 5xx-triggered `/status` probes. */
export const SERVICE_STATUS_PROBE_COOLDOWN_MS = 15_000;

/** Periodic re-check interval (ms) while service status is degraded or maintenance. */
export const SERVICE_STATUS_POLL_MS = 30_000;

/** Auto-hide duration (ms) for calm maintenance-action notices (e.g. heart tap). */
export const MAINTENANCE_NOTICE_AUTO_HIDE_MS = 4_500;

export const NETWORK_COPY = {
  barOffline: "Your device is offline.",
  toastOffline: "You seem to be offline. Check your connection and try again.",
  toastServer: "Something went wrong on our side. Please try again.",
  offlineTitle: "Unable to connect",
  offlineBody: "Please check your network or wifi connection and try again.",
  offlineAction: "Refresh",
  serverTitle: "Something went wrong on our side",
  serverBody: "We couldn't reach Studently right now. Please try again.",
  serverAction: "Retry",
  toastRetry: "Retry",
} as const;

export const SERVICE_STATUS_COPY = {
  degradedBanner: "Studently is having issues, we're on it.",
  maintenanceBanner:
    "Studently is in maintenance right now. Browsing works, but posting and editing are paused.",
  maintenanceFormNote:
    "Posting and editing are paused for maintenance. Anything you typed is saved on this device.",
  maintenanceActionNote:
    "Saving and editing are paused for maintenance. Your saved list is safe.",
  degradedPageNote:
    "Live updates are temporarily paused while we resolve an issue.",
  maintenancePageNote:
    "Browsing cached listings works normally while maintenance is underway.",
} as const;

export const CRASH_COPY = {
  title: "Something broke on this page",
  body: "We hit an unexpected snag. Reload this page or head back home.",
  reloadAction: "Reload",
  homeAction: "Go home",
} as const;
