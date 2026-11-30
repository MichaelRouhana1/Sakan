import { useCallback, useEffect, useRef, useState } from "react";
import type { FetchStatus } from "@tanstack/react-query";
import { useIsFocused } from "expo-router/react-navigation";
import {
  OFFLINE_LOAD_TIMEOUT_MS,
  OFFLINE_MANUAL_RETRY_FEEDBACK_MS,
} from "@/features/network/networkConfig";
import { useNetwork } from "@/features/network/NetworkProvider";
import { classifyRequestError } from "@/lib/networkError";

export type ConnectionLoadPhase =
  | "ready"
  | "skeleton"
  | "offline_error"
  | "server_error"
  | "client_error";

type Params = {
  /** True while the query is pending its first response (including React Query paused state). */
  isLoading: boolean;
  /** True when the query has errored. */
  isError: boolean;
  /** Error object from the query, if any. */
  error: unknown;
  /** TanStack Query fetchStatus ("fetching" | "paused" | "idle"). */
  fetchStatus: FetchStatus;
  /** True once usable data has arrived for this query. */
  hasData: boolean;
  /** Screen-scoped refetch callback executed by Refresh / Retry. */
  onRetry: () => void | Promise<unknown>;
  /**
   * When false (e.g. signed-out view where no fetch runs), the hook stays in
   * "ready" and neither shows skeletons nor claims the offline toast.
   */
  enabled?: boolean;
  /**
   * Whether entering "offline_error" claims the persistent bottom toast.
   * Keep true (default) for full screens; set false for embedded sub-sections
   * inside a parent screen that already shows cached data.
   */
  claimPersistentToast?: boolean;
};

/** Combine TanStack Query fetchStatus values across multiple primary queries on one screen. */
export function combineFetchStatus(...statuses: FetchStatus[]): FetchStatus {
  if (statuses.includes("paused")) return "paused";
  if (statuses.includes("fetching")) return "fetching";
  return "idle";
}

/**
 * Coordinates skeletons, TanStack Query paused-while-offline queries, the
 * shared 5s offline timeout swap to "Unable to connect", 15s slow-online
 * Axios server-error handling, cached-data auto-hiding toast, and
 * auto-recovery on reconnect.
 *
 * Rules enforced consistently across every data screen:
 * 1. Cached data (`hasData === true`): always render `"ready"` with the offline
 *    bar and a single 5s auto-hiding toast (never the full error state).
 * 2. No data + confirmed offline / paused: show skeletons for the shared
 *    `OFFLINE_LOAD_TIMEOUT_MS` (5s), then swap to `"offline_error"` + Refresh
 *    and claim the persistent bottom toast while focused.
 * 3. No data + online + slow request: keep showing skeletons until Axios's
 *    normal 15s timeout rejects, then swap to `"server_error"` + Retry.
 */
export function useConnectionLoadState({
  isLoading,
  isError,
  error,
  fetchStatus,
  hasData,
  onRetry,
  enabled = true,
  claimPersistentToast = true,
}: Params) {
  const {
    isOnline,
    isOffline,
    showOfflineBar,
    reportOfflineFailure,
    acquirePersistentOfflineToast,
    refreshConnectivity,
  } = useNetwork();
  const isFocused = useIsFocused();

  const [timedOut, setTimedOut] = useState(false);
  const [manualRetrying, setManualRetrying] = useState(false);
  const [failedWhileOffline, setFailedWhileOffline] = useState(false);
  const forceToastRef = useRef(false);
  const onRetryRef = useRef(onRetry);
  onRetryRef.current = onRetry;

  const isPaused = fetchStatus === "paused";
  const confirmedOffline = isOffline || isPaused;
  const offlinePendingWithoutData =
    enabled && !hasData && confirmedOffline && !isError;
  const onlinePendingWithoutData =
    enabled &&
    !hasData &&
    !confirmedOffline &&
    (isLoading || fetchStatus === "fetching");

  const handleRetry = useCallback(async () => {
    const onlineNow = await refreshConnectivity();
    if (!onlineNow) {
      // Brief visual pulse so tapping Refresh/Retry while offline acknowledges
      // the tap without hanging another full timeout.
      setManualRetrying(true);
      setTimedOut(false);
      setTimeout(() => {
        forceToastRef.current = true;
        setManualRetrying(false);
        setTimedOut(true);
        setFailedWhileOffline(true);
      }, OFFLINE_MANUAL_RETRY_FEEDBACK_MS);
      return;
    }

    setManualRetrying(false);
    setTimedOut(false);
    setFailedWhileOffline(false);
    await onRetryRef.current();
  }, [refreshConnectivity]);

  // Reset timeout state automatically when data arrives, screen disables, or connection returns.
  useEffect(() => {
    if (hasData || !enabled) {
      setTimedOut(false);
      setManualRetrying(false);
      setFailedWhileOffline(false);
    }
  }, [hasData, enabled]);

  useEffect(() => {
    if (isOnline) {
      setTimedOut(false);
      setManualRetrying(false);
      setFailedWhileOffline(false);
    }
  }, [isOnline]);

  // Drive skeleton -> "Unable to connect" after the shared 5s constant ONLY
  // when the device is confirmed offline (or the query is paused by onlineManager).
  // Slow requests while online stay in "skeleton" until Axios's 15s timeout errors.
  useEffect(() => {
    if (!offlinePendingWithoutData || timedOut || manualRetrying) return;
    const timer = setTimeout(() => {
      setTimedOut(true);
      setFailedWhileOffline(true);
    }, OFFLINE_LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [offlinePendingWithoutData, timedOut, manualRetrying]);

  // Determine the single unambiguous UI phase.
  let phase: ConnectionLoadPhase = "ready";

  if (!enabled || hasData) {
    phase = "ready";
  } else if (manualRetrying) {
    phase = "skeleton";
  } else if (onlinePendingWithoutData) {
    // Active online request (initial load or retry): wait for real response or
    // Axios's 15s timeout rather than flashing an early offline error.
    phase = "skeleton";
  } else if (isError) {
    const kind = classifyRequestError(error, isOnline);
    if (kind === "client_error") {
      phase = "client_error";
    } else if (kind === "offline") {
      phase = "offline_error";
    } else {
      // Online + 5xx or online + Axios 15s timeout / no response -> server error.
      phase = "server_error";
    }
  } else if (timedOut && (confirmedOffline || failedWhileOffline)) {
    phase = "offline_error";
  } else if (offlinePendingWithoutData) {
    phase = "skeleton";
  }

  // Rule: when a focused screen already has cached data and the device is
  // confirmed offline (past the 1s bar debounce), show the offline toast once
  // and auto-hide it after 5s — never show the full error state.
  useEffect(() => {
    if (!enabled || !hasData || !isOffline || !showOfflineBar || !isFocused) {
      return;
    }
    reportOfflineFailure({
      force: false,
      persistent: false,
      onRetry: () => {
        void handleRetry();
      },
    });
  }, [
    enabled,
    hasData,
    isOffline,
    showOfflineBar,
    isFocused,
    reportOfflineFailure,
    handleRetry,
  ]);

  // Keep the failure toast persistent ONLY while a focused full screen is
  // displaying the "Unable to connect" empty state (no cached data). Switching
  // tabs or recovering releases the claim immediately so cached tabs stay clear.
  useEffect(() => {
    if (phase !== "offline_error" || !isFocused) return;
    const force = forceToastRef.current;
    forceToastRef.current = false;
    if (!claimPersistentToast) {
      reportOfflineFailure({
        force,
        persistent: false,
        onRetry: () => {
          void handleRetry();
        },
      });
      return;
    }
    return acquirePersistentOfflineToast({
      force,
      onRetry: () => {
        void handleRetry();
      },
    });
  }, [
    phase,
    isFocused,
    claimPersistentToast,
    acquirePersistentOfflineToast,
    reportOfflineFailure,
    handleRetry,
  ]);

  return {
    phase,
    isOnline,
    isOffline,
    isPaused,
    timedOut,
    handleRetry,
  };
}
