import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Platform } from "react-native";
import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import { onlineManager } from "@tanstack/react-query";
import {
  NETWORK_COPY,
  OFFLINE_BAR_DEBOUNCE_MS,
  OFFLINE_TOAST_AUTO_HIDE_MS,
} from "@/features/network/networkConfig";
import {
  queryClient,
  subscribeGlobalRequestFailures,
} from "@/lib/queryClient";

export type ConnectionToastState = {
  visible: boolean;
  message: string;
  onRetry?: () => void;
  /** True only while a focused "Unable to connect" empty screen holds the toast. */
  persistent: boolean;
};

type ReconnectListener = () => void;

type PersistentToastEntry = {
  onRetry?: () => void;
  message: string;
};

type NetworkContextValue = {
  /** Live connectivity state (true = online or unknown; false = confirmed offline). */
  isOnline: boolean;
  /** Convenience inverse of isOnline. */
  isOffline: boolean;
  /**
   * Debounced (~1s) flag driving the global top offline status bar so brief
   * connectivity blips never flicker the banner. Clears immediately on reconnect.
   */
  showOfflineBar: boolean;
  /** Height (px) reserved when the offline bar is visible on web/native layouts. */
  offlineBarActive: boolean;
  /** Current single global failure toast state. */
  toast: ConnectionToastState;
  /** True when a modal (e.g. sign-in modal) is hosting its own compact toast. */
  hasModalToastHost: boolean;
  /**
   * Show the single offline failure toast (never stacks).
   * Non-persistent toasts auto-hide after ~5s and show at most once per outage
   * unless `force: true` is passed (for example, a new failed user action).
   */
  reportOfflineFailure: (options?: {
    onRetry?: () => void;
    force?: boolean;
    message?: string;
    persistent?: boolean;
  }) => void;
  /**
   * Claim the persistent toast while a focused screen displays the full-page
   * "Unable to connect" state (no cached data). Call the returned release
   * function when the screen blurs, unmounts, or recovers.
   */
  acquirePersistentOfflineToast: (options?: {
    onRetry?: () => void;
    message?: string;
    force?: boolean;
  }) => () => void;
  /** Dismiss the active failure toast. */
  dismissToast: () => void;
  /** Re-probe device connectivity on demand (used by Refresh / Retry buttons). */
  refreshConnectivity: () => Promise<boolean>;
  /** Subscribe to offline -> online recovery transitions. */
  subscribeReconnect: (listener: ReconnectListener) => () => void;
  /** Register a modal toast host so the root toast yields while the modal is open. */
  registerModalToastHost: () => () => void;
};

const NetworkContext = createContext<NetworkContextValue | null>(null);

/**
 * NetInfo returns `isInternetReachable: null` on cold launch while probing.
 * Treat `null` / `undefined` as "unknown" (optimistically online) so the
 * offline bar never flashes on app start.
 */
export function isNetInfoConfirmedOffline(state: NetInfoState): boolean {
  if (state.isConnected === false) return true;
  if (state.isInternetReachable === false) return true;
  return false;
}

function readInitialWebOnline(): boolean {
  if (Platform.OS !== "web" || typeof navigator === "undefined") return true;
  if (typeof navigator.onLine === "boolean") return navigator.onLine;
  return true;
}

// Sync TanStack Query's onlineManager synchronously on web startup so
// cold-offline queries start cleanly paused (showing skeletons for 5s) instead
// of firing a doomed first Axios request before NetworkProvider's effect runs.
if (Platform.OS === "web") {
  onlineManager.setOnline(readInitialWebOnline());
}

export function NetworkProvider({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState<boolean>(readInitialWebOnline);
  const [showOfflineBar, setShowOfflineBar] = useState<boolean>(false);
  const [modalHostCount, setModalHostCount] = useState<number>(0);
  const [toast, setToast] = useState<ConnectionToastState>({
    visible: false,
    message: NETWORK_COPY.toastOffline,
    persistent: false,
  });

  const isOnlineRef = useRef<boolean>(isOnline);
  const barTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissedForOutageRef = useRef<boolean>(false);
  const dismissedPersistentRef = useRef<boolean>(false);
  const transientShownForOutageRef = useRef<boolean>(false);
  const persistentHoldersRef = useRef<Map<symbol, PersistentToastEntry>>(
    new Map(),
  );
  const reconnectListenersRef = useRef<Set<ReconnectListener>>(new Set());

  const clearBarTimer = useCallback(() => {
    if (barTimerRef.current != null) {
      clearTimeout(barTimerRef.current);
      barTimerRef.current = null;
    }
  }, []);

  const clearAutoHideTimer = useCallback(() => {
    if (autoHideTimerRef.current != null) {
      clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = null;
    }
  }, []);

  const applyOnlineState = useCallback(
    (nextOnline: boolean) => {
      const prevOnline = isOnlineRef.current;
      isOnlineRef.current = nextOnline;
      setIsOnline(nextOnline);

      // Keep TanStack Query's onlineManager strictly in sync.
      // Setting online=true resumes paused queries and triggers refetchOnReconnect.
      onlineManager.setOnline(nextOnline);

      if (!nextOnline) {
        // Debounce showing the offline bar by ~1s to prevent flicker on brief blips.
        if (barTimerRef.current == null) {
          barTimerRef.current = setTimeout(() => {
            barTimerRef.current = null;
            if (!isOnlineRef.current) {
              setShowOfflineBar(true);
            }
          }, OFFLINE_BAR_DEBOUNCE_MS);
        }
        return;
      }

      // Back online: immediately hide bar + toast and auto-recover.
      clearBarTimer();
      clearAutoHideTimer();
      setShowOfflineBar(false);
      dismissedForOutageRef.current = false;
      dismissedPersistentRef.current = false;
      transientShownForOutageRef.current = false;
      setToast((cur) =>
        cur.visible || cur.persistent
          ? { ...cur, visible: false, persistent: false }
          : cur,
      );

      if (!prevOnline && nextOnline) {
        // onlineManager.setOnline(true) resumes paused queries & runs
        // refetchOnReconnect on stale/errored active queries. Ensure any active
        // errored query that isn't already fetching also recovers cleanly.
        void queryClient.refetchQueries({
          type: "active",
          predicate: (q) =>
            (q.state.status === "error" ||
              (q.state.status === "pending" && q.state.data === undefined)) &&
            q.state.fetchStatus !== "fetching",
        });

        for (const listener of reconnectListenersRef.current) {
          try {
            listener();
          } catch {
            // isolate listener errors
          }
        }
      }
    },
    [clearBarTimer, clearAutoHideTimer],
  );

  // Wire single global connectivity listener (Web events or native NetInfo)
  // AND TanStack Query's onlineManager event bridge.
  useEffect(() => {
    if (Platform.OS === "web") {
      if (typeof window === "undefined") return;

      const handleOnline = () => applyOnlineState(true);
      const handleOffline = () => applyOnlineState(false);

      // Sync initial browser state (if already offline at mount, start 1s debounce).
      applyOnlineState(readInitialWebOnline());

      window.addEventListener("online", handleOnline);
      window.addEventListener("offline", handleOffline);
      return () => {
        window.removeEventListener("online", handleOnline);
        window.removeEventListener("offline", handleOffline);
        clearBarTimer();
        clearAutoHideTimer();
      };
    }

    // Native (iOS / Android): @react-native-community/netinfo
    const unsubscribe = NetInfo.addEventListener((state) => {
      applyOnlineState(!isNetInfoConfirmedOffline(state));
    });

    void NetInfo.fetch()
      .then((state) => {
        applyOnlineState(!isNetInfoConfirmedOffline(state));
      })
      .catch(() => {
        // Unknown stays optimistically online
      });

    return () => {
      unsubscribe();
      clearBarTimer();
      clearAutoHideTimer();
    };
  }, [applyOnlineState, clearBarTimer, clearAutoHideTimer]);

  const scheduleAutoHide = useCallback(() => {
    clearAutoHideTimer();
    autoHideTimerRef.current = setTimeout(() => {
      autoHideTimerRef.current = null;
      if (persistentHoldersRef.current.size > 0) return;
      setToast((cur) => (cur.visible && !cur.persistent ? { ...cur, visible: false } : cur));
    }, OFFLINE_TOAST_AUTO_HIDE_MS);
  }, [clearAutoHideTimer]);

  const reportOfflineFailure = useCallback(
    (options?: {
      onRetry?: () => void;
      force?: boolean;
      message?: string;
      persistent?: boolean;
    }) => {
      const force = Boolean(options?.force);
      const hasPersistentHolder = persistentHoldersRef.current.size > 0;
      const shouldPersist = Boolean(options?.persistent) || hasPersistentHolder;

      if (shouldPersist) {
        if (dismissedPersistentRef.current && !force) return;
        if (force) {
          dismissedPersistentRef.current = false;
          dismissedForOutageRef.current = false;
        }
        clearAutoHideTimer();
        setToast((prev) => ({
          visible: true,
          message: options?.message ?? NETWORK_COPY.toastOffline,
          onRetry: options?.onRetry ?? prev.onRetry,
          persistent: true,
        }));
        return;
      }

      // Transient (cached-data screen or failed user action): show once per
      // outage for ~5s, unless a new user action passes `force: true`.
      if (!force && (transientShownForOutageRef.current || dismissedForOutageRef.current)) {
        return;
      }
      transientShownForOutageRef.current = true;
      if (force) dismissedForOutageRef.current = false;

      setToast((prev) => ({
        visible: true,
        message: options?.message ?? NETWORK_COPY.toastOffline,
        onRetry: options?.onRetry ?? prev.onRetry,
        persistent: false,
      }));
      scheduleAutoHide();
    },
    [clearAutoHideTimer, scheduleAutoHide],
  );

  const acquirePersistentOfflineToast = useCallback(
    (options?: { onRetry?: () => void; message?: string; force?: boolean }) => {
      const token = Symbol("persistent-offline-toast");
      const entry: PersistentToastEntry = {
        onRetry: options?.onRetry,
        message: options?.message ?? NETWORK_COPY.toastOffline,
      };
      persistentHoldersRef.current.set(token, entry);

      if (options?.force) {
        dismissedPersistentRef.current = false;
      }

      if (!dismissedPersistentRef.current) {
        clearAutoHideTimer();
        setToast({
          visible: true,
          message: entry.message,
          onRetry: entry.onRetry,
          persistent: true,
        });
      }

      return () => {
        persistentHoldersRef.current.delete(token);
        const remaining = Array.from(persistentHoldersRef.current.values());
        if (remaining.length > 0) {
          const latest = remaining[remaining.length - 1]!;
          if (!dismissedPersistentRef.current) {
            setToast({
              visible: true,
              message: latest.message,
              onRetry: latest.onRetry,
              persistent: true,
            });
          }
          return;
        }

        // No focused "Unable to connect" screen remains: immediately hide a
        // persistent toast so cached screens (Home, Saved, Profile) stay clean.
        setToast((cur) => {
          if (!cur.persistent) return cur;
          return { ...cur, visible: false, persistent: false };
        });
      };
    },
    [clearAutoHideTimer],
  );

  const dismissToast = useCallback(() => {
    clearAutoHideTimer();
    dismissedForOutageRef.current = true;
    transientShownForOutageRef.current = true;
    if (persistentHoldersRef.current.size > 0) {
      dismissedPersistentRef.current = true;
    }
    setToast((cur) => (cur.visible ? { ...cur, visible: false } : cur));
  }, [clearAutoHideTimer]);

  // Subscribe to global React Query cache offline errors:
  // - Failed mutations always surface a 5s offline toast (force: true).
  // - Background/cached query failures surface at most once per outage for 5s,
  //   unless a focused "Unable to connect" screen claims the persistent toast.
  useEffect(() => {
    return subscribeGlobalRequestFailures((event) => {
      if (event.kind === "offline") {
        reportOfflineFailure({
          force: event.source === "mutation",
          persistent: false,
          onRetry: () => {
            void queryClient.refetchQueries({
              type: "active",
              predicate: (q) =>
                q.state.status === "error" || q.state.fetchStatus === "paused",
            });
          },
        });
      }
    });
  }, [reportOfflineFailure]);

  const refreshConnectivity = useCallback(async (): Promise<boolean> => {
    if (Platform.OS === "web") {
      const next = readInitialWebOnline();
      applyOnlineState(next);
      return next;
    }
    try {
      const state = await NetInfo.fetch();
      const next = !isNetInfoConfirmedOffline(state);
      applyOnlineState(next);
      return next;
    } catch {
      return isOnlineRef.current;
    }
  }, [applyOnlineState]);

  const subscribeReconnect = useCallback((listener: ReconnectListener) => {
    reconnectListenersRef.current.add(listener);
    return () => {
      reconnectListenersRef.current.delete(listener);
    };
  }, []);

  const registerModalToastHost = useCallback(() => {
    setModalHostCount((n) => n + 1);
    return () => {
      setModalHostCount((n) => Math.max(0, n - 1));
    };
  }, []);

  const value = useMemo<NetworkContextValue>(
    () => ({
      isOnline,
      isOffline: !isOnline,
      showOfflineBar,
      offlineBarActive: showOfflineBar,
      toast,
      hasModalToastHost: modalHostCount > 0,
      reportOfflineFailure,
      acquirePersistentOfflineToast,
      dismissToast,
      refreshConnectivity,
      subscribeReconnect,
      registerModalToastHost,
    }),
    [
      isOnline,
      showOfflineBar,
      toast,
      modalHostCount,
      reportOfflineFailure,
      acquirePersistentOfflineToast,
      dismissToast,
      refreshConnectivity,
      subscribeReconnect,
      registerModalToastHost,
    ],
  );

  return (
    <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>
  );
}

const FALLBACK_NETWORK: NetworkContextValue = {
  isOnline: true,
  isOffline: false,
  showOfflineBar: false,
  offlineBarActive: false,
  toast: { visible: false, message: NETWORK_COPY.toastOffline, persistent: false },
  hasModalToastHost: false,
  reportOfflineFailure: () => {},
  acquirePersistentOfflineToast: () => () => {},
  dismissToast: () => {},
  refreshConnectivity: async () => true,
  subscribeReconnect: () => () => {},
  registerModalToastHost: () => () => {},
};

export function useNetwork(): NetworkContextValue {
  return useContext(NetworkContext) ?? FALLBACK_NETWORK;
}
