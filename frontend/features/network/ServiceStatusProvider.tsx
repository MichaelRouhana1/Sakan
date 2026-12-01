import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState } from "react-native";
import axios from "axios";
import { API_BASE_URL } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import {
  getCurrentServiceStatus,
  setCurrentServiceStatus,
  subscribeServiceStatusSignals,
  type ServiceStatusKind,
  type ServiceStatusState,
} from "@/lib/serviceStatusBridge";
import {
  MAINTENANCE_NOTICE_AUTO_HIDE_MS,
  SERVICE_STATUS_COPY,
  SERVICE_STATUS_POLL_MS,
  SERVICE_STATUS_PROBE_COOLDOWN_MS,
} from "@/features/network/networkConfig";
import { useNetwork } from "@/features/network/NetworkProvider";

export type MaintenanceNoticeState = {
  visible: boolean;
  message: string;
};

type ServiceStatusContextValue = {
  status: ServiceStatusKind;
  message?: string;
  isOk: boolean;
  isDegraded: boolean;
  isMaintenance: boolean;
  isUnhealthy: boolean;
  checking: boolean;
  refreshStatus: (options?: { force?: boolean }) => Promise<ServiceStatusState>;
  maintenanceNotice: MaintenanceNoticeState;
  showMaintenanceNotice: (message?: string) => void;
  dismissMaintenanceNotice: () => void;
};

const ServiceStatusContext = createContext<ServiceStatusContextValue | null>(null);

function parseStatusPayload(data: unknown): ServiceStatusState | null {
  if (!data || typeof data !== "object") return null;
  const rec = data as { status?: unknown; message?: unknown };
  if (
    rec.status !== "ok" &&
    rec.status !== "degraded" &&
    rec.status !== "maintenance"
  ) {
    return null;
  }
  const msg =
    typeof rec.message === "string" && rec.message.trim().length > 0
      ? rec.message.trim()
      : undefined;
  return {
    status: rec.status,
    ...(rec.status !== "ok" && msg ? { message: msg } : {}),
  };
}

export function ServiceStatusProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isOnline, subscribeReconnect } = useNetwork();
  const [state, setState] = useState<ServiceStatusState>(() =>
    getCurrentServiceStatus(),
  );
  const [checking, setChecking] = useState(false);
  const [maintenanceNotice, setMaintenanceNotice] =
    useState<MaintenanceNoticeState>({
      visible: false,
      message: SERVICE_STATUS_COPY.maintenanceActionNote,
    });

  const isOnlineRef = useRef(isOnline);
  isOnlineRef.current = isOnline;
  const stateRef = useRef(state);
  stateRef.current = state;
  const lastProbeAtRef = useRef(0);
  const inflightRef = useRef<Promise<ServiceStatusState> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearNoticeTimer = useCallback(() => {
    if (noticeTimerRef.current != null) {
      clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
  }, []);

  const dismissMaintenanceNotice = useCallback(() => {
    clearNoticeTimer();
    setMaintenanceNotice((cur) => (cur.visible ? { ...cur, visible: false } : cur));
  }, [clearNoticeTimer]);

  const showMaintenanceNotice = useCallback(
    (customMessage?: string) => {
      clearNoticeTimer();
      setMaintenanceNotice({
        visible: true,
        message: customMessage ?? SERVICE_STATUS_COPY.maintenanceActionNote,
      });
      noticeTimerRef.current = setTimeout(() => {
        noticeTimerRef.current = null;
        setMaintenanceNotice((cur) =>
          cur.visible ? { ...cur, visible: false } : cur,
        );
      }, MAINTENANCE_NOTICE_AUTO_HIDE_MS);
    },
    [clearNoticeTimer],
  );

  const applyNextStatus = useCallback((next: ServiceStatusState) => {
    const prev = stateRef.current;
    stateRef.current = next;
    setCurrentServiceStatus(next);
    setState(next);

    // When backend recovers from degraded/maintenance back to "ok", clear any
    // maintenance notice and auto-refetch active errored queries cleanly.
    if (prev.status !== "ok" && next.status === "ok") {
      setMaintenanceNotice((cur) => (cur.visible ? { ...cur, visible: false } : cur));
      void queryClient.refetchQueries({
        type: "active",
        predicate: (q) =>
          (q.state.status === "error" ||
            (q.state.status === "pending" && q.state.data === undefined)) &&
          q.state.fetchStatus !== "fetching",
      });
    }
  }, []);

  const refreshStatus = useCallback(
    async (options?: { force?: boolean }): Promise<ServiceStatusState> => {
      if (!isOnlineRef.current) {
        return stateRef.current;
      }
      const now = Date.now();
      if (
        !options?.force &&
        now - lastProbeAtRef.current < SERVICE_STATUS_PROBE_COOLDOWN_MS
      ) {
        return stateRef.current;
      }
      if (inflightRef.current) {
        return inflightRef.current;
      }

      lastProbeAtRef.current = now;
      setChecking(true);

      const promise = axios
        .get(`${API_BASE_URL}/status`, {
          timeout: 6_000,
          headers: { "Cache-Control": "no-cache" },
        })
        .then((res) => {
          const parsed = parseStatusPayload(res.data);
          if (parsed) {
            applyNextStatus(parsed);
            return parsed;
          }
          return stateRef.current;
        })
        .catch(() => {
          // Do not falsely toggle offline or crash on a failed status probe.
          return stateRef.current;
        })
        .finally(() => {
          inflightRef.current = null;
          setChecking(false);
        });

      inflightRef.current = promise;
      return promise;
    },
    [applyNextStatus],
  );

  // 1. Check /status on app start (once online).
  useEffect(() => {
    if (!isOnline) return;
    void refreshStatus({ force: true });
  }, [isOnline, refreshStatus]);

  // 2. Check /status on reconnect.
  useEffect(() => {
    return subscribeReconnect(() => {
      void refreshStatus({ force: true });
    });
  }, [subscribeReconnect, refreshStatus]);

  // 3. Subscribe to API bridge signals (503 MAINTENANCE_MODE + 3 consecutive 5xx).
  useEffect(() => {
    return subscribeServiceStatusSignals({
      onMaintenanceResponse: (msg) => {
        applyNextStatus({
          status: "maintenance",
          ...(msg ? { message: msg } : {}),
        });
      },
      onServer5xxThreshold: () => {
        void refreshStatus({ force: false });
      },
      onStateChange: (next) => {
        setState(next);
      },
      onMaintenanceNotice: (msg) => {
        showMaintenanceNotice(msg);
      },
    });
  }, [applyNextStatus, refreshStatus, showMaintenanceNotice]);

  // 4. Light background re-check while degraded or in maintenance so recovery is automatic.
  useEffect(() => {
    if (state.status === "ok") return;
    const interval = setInterval(() => {
      if (isOnlineRef.current && AppState.currentState === "active") {
        void refreshStatus({ force: true });
      }
    }, SERVICE_STATUS_POLL_MS);
    return () => clearInterval(interval);
  }, [state.status, refreshStatus]);

  useEffect(() => clearNoticeTimer, [clearNoticeTimer]);

  const value = useMemo<ServiceStatusContextValue>(
    () => ({
      status: state.status,
      message: state.message,
      isOk: state.status === "ok",
      isDegraded: state.status === "degraded",
      isMaintenance: state.status === "maintenance",
      isUnhealthy: state.status !== "ok",
      checking,
      refreshStatus,
      maintenanceNotice,
      showMaintenanceNotice,
      dismissMaintenanceNotice,
    }),
    [
      state.status,
      state.message,
      checking,
      refreshStatus,
      maintenanceNotice,
      showMaintenanceNotice,
      dismissMaintenanceNotice,
    ],
  );

  return (
    <ServiceStatusContext.Provider value={value}>
      {children}
    </ServiceStatusContext.Provider>
  );
}

const FALLBACK_SERVICE_STATUS: ServiceStatusContextValue = {
  status: "ok",
  message: undefined,
  isOk: true,
  isDegraded: false,
  isMaintenance: false,
  isUnhealthy: false,
  checking: false,
  refreshStatus: async () => ({ status: "ok" }),
  maintenanceNotice: {
    visible: false,
    message: SERVICE_STATUS_COPY.maintenanceActionNote,
  },
  showMaintenanceNotice: () => {},
  dismissMaintenanceNotice: () => {},
};

export function useServiceStatus(): ServiceStatusContextValue {
  return useContext(ServiceStatusContext) ?? FALLBACK_SERVICE_STATUS;
}
