import { api } from "@/lib/api";
import type { User } from "@/types/user";

type ApiErrorBody = {
  error?: { message?: string; code?: string };
};

export class UserApiError extends Error {
  code?: string;
  status?: number;

  constructor(message: string, opts?: { code?: string; status?: number }) {
    super(message);
    this.name = "UserApiError";
    this.code = opts?.code;
    this.status = opts?.status;
  }
}

function toApiError(err: unknown, fallback: string): UserApiError {
  const axiosErr = err as {
    code?: string;
    response?: { status?: number; data?: ApiErrorBody };
    message?: string;
  };
  const message =
    axiosErr.response?.data?.error?.message || axiosErr.message || fallback;
  return new UserApiError(message, {
    code: axiosErr.response?.data?.error?.code ?? axiosErr.code,
    status: axiosErr.response?.status,
  });
}

export async function fetchMe(): Promise<User> {
  try {
    const { data } = await api.get<{ data: User }>("/api/users/me");
    return data.data;
  } catch (err) {
    throw toApiError(err, "Could not load your account.");
  }
}

export async function syncUser(): Promise<{ data: User; created: boolean }> {
  try {
    const { data } = await api.post<{ data: User; created: boolean }>("/api/users/sync");
    return data;
  } catch (err) { throw toApiError(err, "Could not sync your account."); }
}

export async function updateAnalyticsOptOut(analyticsOptOut: boolean): Promise<void> {
  await api.patch("/api/users/me/analytics-preference", { analyticsOptOut });
}

export async function syncIdentityFromClerk(): Promise<User> {
  try {
    const { data } = await api.patch<{ data: User }>("/api/users/me/identity");
    return data.data;
  } catch (err) {
    throw toApiError(err, "Could not sync your account.");
  }
}
