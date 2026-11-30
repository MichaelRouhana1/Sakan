import axios from "axios";

export type ServiceStatusKind = "ok" | "degraded" | "maintenance";

export type ServiceStatusState = {
  status: ServiceStatusKind;
  message?: string;
};

type StatusListeners = {
  onMaintenanceResponse: Set<(message?: string) => void>;
  onServer5xxThreshold: Set<() => void>;
  onStateChange: Set<(state: ServiceStatusState) => void>;
  onMaintenanceNotice: Set<(message?: string) => void>;
};

const listeners: StatusListeners = {
  onMaintenanceResponse: new Set(),
  onServer5xxThreshold: new Set(),
  onStateChange: new Set(),
  onMaintenanceNotice: new Set(),
};

let currentState: ServiceStatusState = { status: "ok" };
let consecutive5xxCount = 0;

/**
 * Consecutive 5xx failures required before triggering an automatic `GET /status`
 * probe from the API client layer.
 */
export const SERVICE_5XX_PROBE_THRESHOLD = 3;

export function getCurrentServiceStatus(): ServiceStatusState {
  return currentState;
}

export function setCurrentServiceStatus(next: ServiceStatusState): void {
  const same =
    currentState.status === next.status &&
    (currentState.message ?? "") === (next.message ?? "");
  currentState = next;
  if (next.status === "ok") {
    consecutive5xxCount = 0;
  }
  if (!same) {
    for (const listener of listeners.onStateChange) {
      try {
        listener(next);
      } catch {
        // isolate subscriber errors
      }
    }
  }
}

export function isMaintenanceModeError(error: unknown): boolean {
  if (!error) return false;
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const code = (
      error.response?.data as { error?: { code?: unknown } } | undefined
    )?.error?.code;
    return status === 503 && code === "MAINTENANCE_MODE";
  }
  const rec = error as {
    status?: unknown;
    code?: unknown;
    response?: { status?: unknown; data?: { error?: { code?: unknown } } };
  } | null;
  if (rec?.status === 503 && rec?.code === "MAINTENANCE_MODE") return true;
  if (
    rec?.response?.status === 503 &&
    rec?.response?.data?.error?.code === "MAINTENANCE_MODE"
  ) {
    return true;
  }
  return false;
}

export function extractMaintenanceMessage(error: unknown): string | undefined {
  if (axios.isAxiosError(error)) {
    const msg = (
      error.response?.data as { error?: { message?: unknown } } | undefined
    )?.error?.message;
    if (typeof msg === "string" && msg.trim().length > 0) return msg.trim();
  }
  const rec = error as {
    response?: { data?: { error?: { message?: unknown } } };
    message?: unknown;
  } | null;
  const nested = rec?.response?.data?.error?.message;
  if (typeof nested === "string" && nested.trim().length > 0) {
    return nested.trim();
  }
  return undefined;
}

export function notifyMaintenanceModeResponse(message?: string): void {
  setCurrentServiceStatus({
    status: "maintenance",
    ...(message ? { message } : {}),
  });
  for (const listener of listeners.onMaintenanceResponse) {
    try {
      listener(message);
    } catch {
      // isolate subscriber errors
    }
  }
}

export function notifyServerSuccess(): void {
  consecutive5xxCount = 0;
}

export function notifyServerFailure5xx(): void {
  consecutive5xxCount += 1;
  if (consecutive5xxCount >= SERVICE_5XX_PROBE_THRESHOLD) {
    consecutive5xxCount = 0;
    for (const listener of listeners.onServer5xxThreshold) {
      try {
        listener();
      } catch {
        // isolate subscriber errors
      }
    }
  }
}

export function triggerMaintenanceActionNotice(message?: string): void {
  for (const listener of listeners.onMaintenanceNotice) {
    try {
      listener(message);
    } catch {
      // isolate subscriber errors
    }
  }
}

export function subscribeServiceStatusSignals(handlers: {
  onMaintenanceResponse?: (message?: string) => void;
  onServer5xxThreshold?: () => void;
  onStateChange?: (state: ServiceStatusState) => void;
  onMaintenanceNotice?: (message?: string) => void;
}): () => void {
  if (handlers.onMaintenanceResponse) {
    listeners.onMaintenanceResponse.add(handlers.onMaintenanceResponse);
  }
  if (handlers.onServer5xxThreshold) {
    listeners.onServer5xxThreshold.add(handlers.onServer5xxThreshold);
  }
  if (handlers.onStateChange) {
    listeners.onStateChange.add(handlers.onStateChange);
  }
  if (handlers.onMaintenanceNotice) {
    listeners.onMaintenanceNotice.add(handlers.onMaintenanceNotice);
  }
  return () => {
    if (handlers.onMaintenanceResponse) {
      listeners.onMaintenanceResponse.delete(handlers.onMaintenanceResponse);
    }
    if (handlers.onServer5xxThreshold) {
      listeners.onServer5xxThreshold.delete(handlers.onServer5xxThreshold);
    }
    if (handlers.onStateChange) {
      listeners.onStateChange.delete(handlers.onStateChange);
    }
    if (handlers.onMaintenanceNotice) {
      listeners.onMaintenanceNotice.delete(handlers.onMaintenanceNotice);
    }
  };
}
