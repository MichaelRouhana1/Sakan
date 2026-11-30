import { useCallback, useEffect, useRef, useState } from "react";
import type { FetchStatus } from "@tanstack/react-query";
import { useAuth, useClerk, useSession, useUser } from "@clerk/expo";
import { useNetwork } from "@/features/network/NetworkProvider";
import { isTransportError } from "@/lib/networkError";
import {
  normalizeDeviceSessions,
  type ClerkSessionWithActivitiesLike,
  type DeviceSessionItem,
} from "./deviceSessions";

export type DeviceSessionsStatus = "loading" | "ready" | "empty" | "error";

export type DeviceSessionsState = {
  status: DeviceSessionsStatus;
  sessions: DeviceSessionItem[];
  error: unknown;
  fetchStatus: FetchStatus;
  errorMessage: string | null;
  actionError: string | null;
  revokingId: string | null;
  refreshing: boolean;
  refresh: () => Promise<void>;
  revokeSession: (
    item: DeviceSessionItem,
  ) => Promise<{ ok: true; title: string } | { ok: false; error: string }>;
  clearActionError: () => void;
};

function extractErrorMessage(err: unknown, fallback: string): string {
  const anyErr = err as {
    errors?: { longMessage?: string; message?: string }[];
    message?: string;
  };
  return (
    anyErr?.errors?.[0]?.longMessage ||
    anyErr?.errors?.[0]?.message ||
    anyErr?.message ||
    fallback
  );
}

/**
 * Reads active Clerk sessions for the signed-in user and handles revoking other devices.
 *
 * Workarounds for @clerk/clerk-js@6.42.3 (via @clerk/expo@4.15.1):
 * 1. User.getSessions() memoizes on `cachedSessionsWithActivities` and never invalidates it.
 *    We call `user.reload()` before fetching so `clerk.user` is replaced with a fresh instance.
 * 2. SessionWithActivities.retrieve() catches errors and resolves to `[]`.
 *    When the user is signed in, an empty result is surfaced as an error state with Retry.
 */
export function useClerkDeviceSessions(enabled = true): DeviceSessionsState {
  const clerk = useClerk();
  const { isLoaded: authLoaded, isSignedIn, sessionId: authSessionId } = useAuth();
  const { session: activeSession } = useSession();
  const { isLoaded: userLoaded, user: clerkUser } = useUser();
  const { isOnline, subscribeReconnect, reportOfflineFailure } = useNetwork();

  const currentSessionId =
    authSessionId ?? activeSession?.id ?? clerk.session?.id ?? null;

  const [status, setStatus] = useState<DeviceSessionsStatus>("loading");
  const [sessions, setSessions] = useState<DeviceSessionItem[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const mountedRef = useRef(true);
  const requestSeqRef = useRef(0);
  const clerkRef = useRef(clerk);
  const userRef = useRef(clerkUser);
  const currentSessionIdRef = useRef(currentSessionId);
  const signedInRef = useRef(Boolean(isSignedIn || currentSessionId));
  const isOnlineRef = useRef(isOnline);
  const sessionsRef = useRef<DeviceSessionItem[]>(sessions);
  const statusRef = useRef<DeviceSessionsStatus>(status);

  clerkRef.current = clerk;
  userRef.current = clerkUser;
  currentSessionIdRef.current = currentSessionId;
  signedInRef.current = Boolean(isSignedIn || currentSessionId);
  isOnlineRef.current = isOnline;
  sessionsRef.current = sessions;
  statusRef.current = status;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchSessions = useCallback(
    async (options?: { reloadUser?: boolean; background?: boolean }) => {
      const seq = ++requestSeqRef.current;
      const shouldReload = options?.reloadUser ?? true;
      const isBackground = options?.background ?? false;
      const baseUser = clerkRef.current.user ?? userRef.current;

      if (!baseUser) {
        if (!mountedRef.current || seq !== requestSeqRef.current) return;
        setSessions([]);
        setErrorMessage(null);
        setStatus("empty");
        setRefreshing(false);
        return;
      }

      if (!isOnlineRef.current) {
        if (!mountedRef.current || seq !== requestSeqRef.current) return;
        setRefreshing(false);
        if (sessionsRef.current.length > 0) {
          setStatus("ready");
          return;
        }
        // Hold in paused loading state with no cached sessions so
        // useConnectionLoadState shows skeletons for 5s before "Unable to connect".
        setError(null);
        setErrorMessage(null);
        setStatus("loading");
        return;
      }

      if (isBackground) {
        setRefreshing(true);
      } else {
        setStatus("loading");
      }
      setError(null);
      setErrorMessage(null);

      try {
        if (shouldReload) {
          await baseUser.reload();
        }
        const freshUser = clerkRef.current.user ?? baseUser;
        const raw =
          (await freshUser.getSessions()) as ClerkSessionWithActivitiesLike[];

        if (!mountedRef.current || seq !== requestSeqRef.current) return;

        const activeId =
          currentSessionIdRef.current ?? clerkRef.current.session?.id ?? null;
        const normalized = normalizeDeviceSessions(raw, activeId);

        if (normalized.length === 0) {
          if (signedInRef.current) {
            setSessions([]);
            const emptyErr = new Error("Failed to load signed-in devices.");
            setError(emptyErr);
            setErrorMessage(
              "We couldn’t load your signed-in devices. Check your connection and try again.",
            );
            setStatus("error");
          } else {
            setSessions([]);
            setError(null);
            setStatus("empty");
          }
          return;
        }

        setSessions(normalized);
        setError(null);
        setStatus("ready");
      } catch (err) {
        if (!mountedRef.current || seq !== requestSeqRef.current) return;
        if (sessionsRef.current.length > 0 && (!isOnlineRef.current || isTransportError(err))) {
          setStatus("ready");
          setActionError("You’re offline. Connect to refresh your devices.");
          return;
        }
        setError(err);
        setErrorMessage(
          !isOnlineRef.current || isTransportError(err)
            ? "You’re offline. Check your connection and try again."
            : extractErrorMessage(
                err,
                "We couldn’t load your signed-in devices. Check your connection and try again.",
              ),
        );
        setStatus("error");
      } finally {
        if (mountedRef.current && seq === requestSeqRef.current) {
          setRefreshing(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (!enabled) return;
    if (!authLoaded || !userLoaded) return;
    if (!clerkUser) {
      setSessions([]);
      setStatus("empty");
      return;
    }
    void fetchSessions({ reloadUser: true, background: false });
  }, [enabled, authLoaded, userLoaded, clerkUser?.id, currentSessionId, fetchSessions]);

  useEffect(() => {
    return subscribeReconnect(() => {
      if (!enabled || !authLoaded || !userLoaded || !userRef.current) return;
      if (statusRef.current === "error" || sessionsRef.current.length === 0) {
        void fetchSessions({ reloadUser: true, background: false });
      }
    });
  }, [subscribeReconnect, enabled, authLoaded, userLoaded, fetchSessions]);

  const refresh = useCallback(async () => {
    setActionError(null);
    await fetchSessions({
      reloadUser: true,
      background: status === "ready",
    });
  }, [fetchSessions, status]);

  const revokeSession = useCallback(
    async (
      item: DeviceSessionItem,
    ): Promise<{ ok: true; title: string } | { ok: false; error: string }> => {
      if (item.isCurrent) {
        return { ok: false, error: "You can’t log out your current session here." };
      }
      if (!isOnlineRef.current) {
        const msg = "You’re offline. Connect to log out other devices.";
        if (mountedRef.current) setActionError(msg);
        reportOfflineFailure({ force: true });
        return { ok: false, error: msg };
      }

      setActionError(null);
      setRevokingId(item.id);
      try {
        await item.raw.revoke();

        // Reload Clerk user so `cachedSessionsWithActivities` is cleared before re-fetching.
        const baseUser = clerkRef.current.user ?? userRef.current;
        if (baseUser) {
          try {
            await baseUser.reload();
            const freshUser = clerkRef.current.user ?? baseUser;
            const raw =
              (await freshUser.getSessions()) as ClerkSessionWithActivitiesLike[];
            if (mountedRef.current) {
              const activeId =
                currentSessionIdRef.current ?? clerkRef.current.session?.id ?? null;
              const next = normalizeDeviceSessions(raw, activeId).filter(
                (entry) => entry.id !== item.id,
              );
              if (next.length > 0) {
                setSessions(next);
                setStatus("ready");
              } else {
                // Keep remaining local sessions if refresh unexpectedly returned empty.
                setSessions((prev) => prev.filter((entry) => entry.id !== item.id));
              }
            }
          } catch {
            // Revocation already succeeded on Clerk; remove row locally so UI stays accurate.
            if (mountedRef.current) {
              setSessions((prev) => prev.filter((entry) => entry.id !== item.id));
            }
          }
        } else if (mountedRef.current) {
          setSessions((prev) => prev.filter((entry) => entry.id !== item.id));
        }

        return { ok: true, title: item.title };
      } catch (err) {
        const offlineFail = !isOnlineRef.current || isTransportError(err);
        const msg = offlineFail
          ? "You’re offline. Connect to log out other devices."
          : extractErrorMessage(
              err,
              `Couldn’t log out of ${item.title}. Try again.`,
            );
        if (mountedRef.current) {
          setActionError(msg);
        }
        if (offlineFail) {
          reportOfflineFailure({ force: true });
        }
        return { ok: false, error: msg };
      } finally {
        if (mountedRef.current) {
          setRevokingId((prev) => (prev === item.id ? null : prev));
        }
      }
    },
    [reportOfflineFailure],
  );

  const clearActionError = useCallback(() => {
    setActionError(null);
  }, []);

  const fetchStatus: FetchStatus =
    !isOnline && sessions.length === 0
      ? "paused"
      : status === "loading" || refreshing
        ? "fetching"
        : "idle";

  return {
    status,
    sessions,
    error,
    fetchStatus,
    errorMessage,
    actionError,
    revokingId,
    refreshing,
    refresh,
    revokeSession,
    clearActionError,
  };
}
