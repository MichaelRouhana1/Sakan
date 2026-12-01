import axios from "axios";
import { isSearchLocationError } from "@/features/search/locationError";

export type RequestErrorKind =
  | "offline"
  | "server_error"
  | "client_error"
  | "unknown";

const NETWORK_MESSAGE_RE =
  /network error|failed to fetch|load failed|network request failed|internet connection appears to be offline|err_internet_disconnected|err_network|timeout of \d+ms exceeded|econnaborted|etimedout/i;

function extractMessage(error: unknown): string {
  if (!error) return "";
  if (typeof error === "string") return error;
  if (error instanceof Error && typeof error.message === "string") {
    return error.message;
  }
  const rec = error as {
    message?: unknown;
    errors?: Array<{ message?: unknown; longMessage?: unknown; code?: unknown }>;
  };
  if (Array.isArray(rec.errors) && rec.errors.length > 0) {
    const first = rec.errors[0];
    return String(first?.longMessage ?? first?.message ?? first?.code ?? "");
  }
  return typeof rec.message === "string" ? rec.message : "";
}

function extractStatus(error: unknown): number | null {
  if (axios.isAxiosError(error)) {
    return typeof error.response?.status === "number" ? error.response.status : null;
  }
  const rec = error as { status?: unknown; response?: { status?: unknown } } | null;
  if (typeof rec?.status === "number") return rec.status;
  if (typeof rec?.response?.status === "number") return rec.response.status;
  return null;
}

/**
 * True when an error represents a transport/connectivity failure (no HTTP
 * response received, Axios network/timeout error, or Fetch/Clerk network drop).
 */
export function isTransportError(error: unknown): boolean {
  if (!error) return false;
  if (axios.isAxiosError(error)) {
    if (error.response) return false;
    return (
      error.code === "ERR_NETWORK" ||
      error.code === "ECONNABORTED" ||
      error.code === "ETIMEDOUT" ||
      error.code === "ERR_CANCELED" ||
      !error.response
    );
  }
  const rec = error as { code?: unknown; name?: unknown } | null;
  if (
    rec?.code === "ERR_NETWORK" ||
    rec?.code === "ECONNABORTED" ||
    rec?.code === "ETIMEDOUT" ||
    rec?.code === "clerk_network_error"
  ) {
    return true;
  }
  return NETWORK_MESSAGE_RE.test(extractMessage(error));
}

/**
 * Classifies a failed request into one of four clean UI outcomes:
 * - `offline`: device connectivity is offline (NetInfo / navigator.onLine says offline)
 *   and the error is not a 4xx domain response.
 * - `server_error`: device IS online, and either HTTP >= 500 or Axios/Fetch got
 *   no response / timed out (server down or unreachable while device has internet).
 * - `client_error`: 4xx domain response (404, 400 validation, SearchLocationError).
 * - `unknown`: non-network fallback (treated safely as server/unexpected error, never raw dump).
 */
export function classifyRequestError(
  error: unknown,
  isOnline: boolean,
): RequestErrorKind {
  if (isSearchLocationError(error)) return "client_error";

  const status = extractStatus(error);
  if (status != null) {
    if (status >= 500 || status === 408) return "server_error";
    if (status >= 400 && status < 500) return "client_error";
  }

  // Device connectivity says offline -> offline failure
  if (!isOnline) {
    return "offline";
  }

  // Device says online, yet Axios/Fetch received no HTTP response or timed out
  // -> server is down / unreachable, NOT a device offline error.
  if (isTransportError(error)) {
    return "server_error";
  }

  return "unknown";
}
