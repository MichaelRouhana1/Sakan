import axios from "axios";
import {
  MutationCache,
  QueryCache,
  QueryClient,
  onlineManager,
} from "@tanstack/react-query";
import { isSearchLocationError } from "@/features/search/locationError";
import { classifyRequestError, type RequestErrorKind } from "@/lib/networkError";
import {
  isMaintenanceModeError,
  triggerMaintenanceActionNotice,
} from "@/lib/serviceStatusBridge";

function isAxiosTimeoutError(error: unknown): boolean {
  return (
    axios.isAxiosError(error) &&
    (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT")
  );
}

/** Shared retry rule: never retry while offline, during maintenance, on Axios 15s timeouts, or on 4xx client errors. */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (!onlineManager.isOnline()) return false;
  if (isMaintenanceModeError(error)) return false;
  if (isSearchLocationError(error)) return false;
  if (isAxiosTimeoutError(error)) return false;
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    if (status != null && status >= 400 && status < 500 && status !== 408) {
      return false;
    }
  }
  return failureCount < 1;
}

export type GlobalRequestFailureEvent = {
  kind: RequestErrorKind;
  error: unknown;
  source: "query" | "mutation";
  queryKey?: readonly unknown[];
  hasCachedData?: boolean;
};

type FailureListener = (event: GlobalRequestFailureEvent) => void;
const failureListeners = new Set<FailureListener>();

export function subscribeGlobalRequestFailures(
  listener: FailureListener,
): () => void {
  failureListeners.add(listener);
  return () => {
    failureListeners.delete(listener);
  };
}

function notifyFailure(event: GlobalRequestFailureEvent) {
  for (const listener of failureListeners) {
    listener(event);
  }
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      const kind = classifyRequestError(error, onlineManager.isOnline());
      if (kind === "offline") {
        notifyFailure({
          kind,
          error,
          source: "query",
          queryKey: query.queryKey,
          hasCachedData: query.state.data !== undefined,
        });
      }
    },
  }),
  mutationCache: new MutationCache({
    onError: (error) => {
      if (isMaintenanceModeError(error)) {
        triggerMaintenanceActionNotice();
        return;
      }
      const kind = classifyRequestError(error, onlineManager.isOnline());
      if (kind === "offline") {
        notifyFailure({ kind, error, source: "mutation" });
      }
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnReconnect: true,
      retry: shouldRetryQuery,
    },
    mutations: {
      // Fail immediately while offline rather than queueing/pausing mutations
      // in TanStack Query's cache, which prevents double-firing on reconnect.
      networkMode: "always",
      retry: false,
    },
  },
});
