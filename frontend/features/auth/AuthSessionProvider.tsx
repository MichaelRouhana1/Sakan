import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { FetchStatus } from "@tanstack/react-query";
import { useAuth, useClerk, useUser } from "@clerk/expo";

import { fetchMe, syncUser } from "@/features/auth/userApi";
import { getLocales } from "expo-localization";
import { Platform } from "react-native";
import { identifyUser, initAnalytics, isAnalyticsOptedOut, resetUser, setAnalyticsOptOut, setAnalyticsSessionReady, track } from "@/features/analytics/analytics";
import { saveAnalyticsPreference, syncAnalyticsPreference } from "@/features/analytics/preferenceSync";
import { setAuthTokenGetter } from "@/lib/api";
import {
  completeOAuthRedirectIfPresent,
  isOAuthCallbackLocation,
  clerkTokenFailure,
  getFreshClerkToken,
  waitForClerkToken,
} from "@/lib/clerkAuth";
import { useClerkEnabled } from "@/lib/clerkEnabled";
import { useNetwork } from "@/features/network/NetworkProvider";
import { classifyRequestError, isTransportError } from "@/lib/networkError";
import { queryClient } from "@/lib/queryClient";
import { clearAllFormDraftsOnLogout } from "@/lib/formDraftStorage";
import { deactivateCurrentDevicePushToken } from "@/features/notifications/notificationPermissions";
import {
  clearSession,
  consumePendingAuthProvider,
  setLastAuthProvider,
  setSession,
  type Session,
} from "@/lib/session";
import type { User } from "@/types/user";

type ClerkClientLike = {
  signOut?: () => Promise<unknown>;
  session?: {
    id?: string;
    getToken: (options?: { skipCache?: boolean }) => Promise<string | null>;
  } | null;
};

type AuthSessionContextValue = {
  session: Session | null;
  user: User | null;
  isSignedIn: boolean;
  /** Clerk still has a session, even if the app account failed to load. */
  hasClerkSession: boolean;
  isLoading: boolean;
  /** Last error encountered when loading the signed-in account from /api/auth/me. */
  userError: unknown;
  /** Fetch status of the signed-in account sync ("fetching" | "paused" | "idle"). */
  userFetchStatus: FetchStatus;
  syncWithBackend: () => Promise<User | null>;
  refreshUser: () => Promise<User | null>;
  logout: () => Promise<void>;
};

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

function clearClerkBrowserCache(): void {
  if (typeof window === "undefined") return;
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith("__clerk") || key.startsWith("clerk-")) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    // ignore storage failures
  }
}

const disabledValue: AuthSessionContextValue = {
  session: null,
  user: null,
  isSignedIn: false,
  hasClerkSession: false,
  isLoading: false,
  userError: null,
  userFetchStatus: "idle",
  syncWithBackend: async () => null,
  refreshUser: async () => null,
  logout: async () => {},
};

function ClerkAuthSessionProvider({ children }: { children: React.ReactNode }) {
  const clerk = useClerk();
  const { isLoaded: isClerkLoaded, isSignedIn: isClerkSignedIn } = useAuth();
  const { user: clerkUser } = useUser();
  const { isOnline, subscribeReconnect, reportOfflineFailure } = useNetwork();
  const clerkRef = useRef<ClerkClientLike | null>(null);
  const isOnlineRef = useRef<boolean>(isOnline);
  const [session, setSessionState] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [userError, setUserError] = useState<unknown>(null);
  const [userSyncing, setUserSyncing] = useState<boolean>(false);
  const userRef = useRef<User | null>(null);
  const needsUserRefreshRef = useRef<boolean>(false);
  const [isLoading, setIsLoading] = useState(true);

  clerkRef.current = clerk;
  isOnlineRef.current = isOnline;
  userRef.current = user;

  useEffect(() => {
    setAuthTokenGetter((forceRefresh) => getFreshClerkToken(clerkRef.current?.session, forceRefresh));

    return () => setAuthTokenGetter(null);
  }, []);

  const syncWithBackend = useCallback(async () => {
    const hasClerkSession = Boolean(clerk.session?.id || isClerkSignedIn);
    if (!hasClerkSession) {
      await clearSession();
      setSessionState(null);
      setUser(null);
      needsUserRefreshRef.current = false;
      return null;
    }
    // The Clerk object may update before the React user hook rerenders.
    const clerkId = clerkUser?.id ?? clerk.user?.id;
    // Do not consume the one-time signup claim until identity can be tracked.
    if (!clerkId) return null;

    const token = await waitForClerkToken(clerk);
    if (!token) {
      throw new Error(clerkTokenFailure());
    }

    const { data: me, created } = await syncUser();
    const pending = await consumePendingAuthProvider();
    if (pending) {
      await setLastAuthProvider(pending);
    }
    await initAnalytics();
    // Honor either device or account opt-out before starting capture.
    const accountOptOut = await syncAnalyticsPreference(me.id, Boolean(me.analyticsOptOut)).catch(() => true);
    if (accountOptOut && !isAnalyticsOptedOut()) await setAnalyticsOptOut(true);
    if (isAnalyticsOptedOut() && !accountOptOut) void saveAnalyticsPreference(me.id, true).catch(() => {});
    if (clerkId) {
      identifyUser(clerkId, { role: me.role === "poster" ? "landlord" : "student", campus_id: me.campusId ?? null, has_campus: Boolean(me.campusId), locale: getLocales()[0]?.languageTag ?? "unknown", app_platform: Platform.OS });
      setAnalyticsSessionReady(true);
      const method = pending === "email" ? "email_otp" : pending ?? "unknown";
      if (created) track("auth_signup_completed", { method, trigger: "direct", role: me.role });
      else if (pending) track("auth_signin_completed", { method, role: me.role });
    }
    const next: Session = { userId: me.id, role: me.role };
    await setSession(next);
    setSessionState(next);
    setUser(me);
    setUserError(null);
    needsUserRefreshRef.current = false;
    return me;
  }, [clerk, clerkUser?.id, isClerkSignedIn, clerk.session?.id]);

  useEffect(() => {
    if (!isClerkLoaded) return;
    if (!isClerkSignedIn && !clerk.session?.id) {
      resetUser();
      setAnalyticsSessionReady(true);
    } else if (!user) setAnalyticsSessionReady(false);
  }, [isClerkLoaded, isClerkSignedIn, clerk.session?.id, user]);

  useEffect(() => {
    if (!clerkUser?.id || !user) return;
    identifyUser(clerkUser.id, { role: user.role === "poster" ? "landlord" : "student", campus_id: user.campusId ?? null, has_campus: Boolean(user.campusId), locale: getLocales()[0]?.languageTag ?? "unknown", app_platform: Platform.OS });
  }, [clerkUser?.id, user?.role, user?.campusId]);

  const refreshUser = useCallback(async () => {
    if (!clerk.session?.id && !isClerkSignedIn) return null;
    if (!isOnlineRef.current) {
      needsUserRefreshRef.current = true;
      return userRef.current;
    }
    try {
      const token = await waitForClerkToken(clerk);
      if (!token) return userRef.current;
      const me = await fetchMe();
      setUser(me);
      needsUserRefreshRef.current = false;
      if (me) {
        const next = { userId: me.id, role: me.role };
        await setSession(next);
        setSessionState(next);
      }
      return me;
    } catch (err) {
      const kind = classifyRequestError(err, isOnlineRef.current);
      if (kind === "offline" || isTransportError(err)) {
        needsUserRefreshRef.current = true;
      }
      // Keep the cached user quietly instead of surfacing an unhandled rejection.
      return userRef.current;
    }
  }, [clerk, isClerkSignedIn, clerk.session?.id]);

  const logout = useCallback(async () => {
    if (!isOnlineRef.current) {
      reportOfflineFailure({
        force: true,
        message: "You're offline. Reconnect to log out.",
      });
      return;
    }
    // Deactivate ONLY this device's push token before revoking the Clerk session.
    await deactivateCurrentDevicePushToken({ timeoutMs: 2500 }).catch(
      () => false,
    );
    try {
      if (clerkRef.current?.signOut) {
        await clerkRef.current.signOut();
      }
    } catch (err) {
      if (!isOnlineRef.current || isTransportError(err)) {
        reportOfflineFailure({
          force: true,
          message: "You're offline. Reconnect to log out.",
        });
        return;
      }
      // ignore non-network Clerk sign-out errors
    }
    const signingOutUserId = session?.userId ?? userRef.current?.id ?? null;
    resetUser();
    await clearSession();
    await clearAllFormDraftsOnLogout(signingOutUserId);
    clearClerkBrowserCache();
    setSessionState(null);
    setUser(null);
    needsUserRefreshRef.current = false;
    queryClient.clear();
  }, [reportOfflineFailure, session?.userId]);

  useEffect(() => {
    if (!isClerkLoaded) return;

    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setUserSyncing(true);
      setUserError(null);
      try {
        const onOAuthCallback = isOAuthCallbackLocation();
        const oauthCompleted = await completeOAuthRedirectIfPresent(clerk);
        const signedIn = Boolean(
          oauthCompleted || isClerkSignedIn || clerk.session?.id,
        );
        if (signedIn) {
          if (!isOnlineRef.current) {
            needsUserRefreshRef.current = true;
            return;
          }
          await syncWithBackend();
        } else if (onOAuthCallback) {
          // Callback is still finishing the Clerk handshake — don't wipe state.
        } else {
          await clearSession();
          if (!cancelled) {
            setSessionState(null);
            setUser(null);
            setUserError(null);
          }
        }
      } catch (err) {
        const quietOffline =
          !isOnlineRef.current || isTransportError(err);
        if (quietOffline) {
          needsUserRefreshRef.current = true;
        } else {
          console.error("Failed to sync Clerk session with backend:", err);
        }
        if (!cancelled && !userRef.current && isOnlineRef.current) {
          setUserError(err);
        }
        if (
          !cancelled &&
          !isClerkSignedIn &&
          !clerk.session?.id &&
          !isOAuthCallbackLocation()
        ) {
          setSessionState(null);
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
          setUserSyncing(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isClerkLoaded, isClerkSignedIn, clerkUser?.id, clerk, syncWithBackend]);

  // If Clerk loaded a session before backend sync succeeded or refreshUser was
  // deferred while offline, refresh the Studently user profile once back online.
  useEffect(() => {
    return subscribeReconnect(() => {
      if (!isClerkLoaded) return;
      const hasSession = Boolean(isClerkSignedIn || clerkRef.current?.session?.id);
      if (!hasSession) return;
      if (!userRef.current) {
        setUserSyncing(true);
        setUserError(null);
        void syncWithBackend()
          .catch((err) => {
            if (!userRef.current && isOnlineRef.current) {
              setUserError(err);
            }
          })
          .finally(() => setUserSyncing(false));
      } else if (needsUserRefreshRef.current) {
        needsUserRefreshRef.current = false;
        void refreshUser().catch(() => {});
      }
    });
  }, [subscribeReconnect, isClerkLoaded, isClerkSignedIn, syncWithBackend, refreshUser]);

  const hasClerkSessionValue = Boolean(isClerkSignedIn || clerk.session?.id);
  const userFetchStatus: FetchStatus =
    !isOnline && hasClerkSessionValue && !user
      ? "paused"
      : !isClerkLoaded || isLoading || userSyncing
        ? "fetching"
        : "idle";

  const value = useMemo<AuthSessionContextValue>(
    () => ({
      session,
      user,
      isSignedIn: Boolean(hasClerkSessionValue && user),
      hasClerkSession: hasClerkSessionValue,
      isLoading: !isClerkLoaded || isLoading,
      userError,
      userFetchStatus,
      syncWithBackend,
      refreshUser,
      logout,
    }),
    [
      session,
      user,
      hasClerkSessionValue,
      isClerkLoaded,
      isLoading,
      userError,
      userFetchStatus,
      syncWithBackend,
      refreshUser,
      logout,
    ],
  );

  return (
    <AuthSessionContext.Provider value={value}>
      {children}
    </AuthSessionContext.Provider>
  );
}

export function AuthSessionProvider({ children }: { children: React.ReactNode }) {
  const clerkEnabled = useClerkEnabled();
  useEffect(() => { if (!clerkEnabled) setAnalyticsSessionReady(true); }, [clerkEnabled]);

  if (!clerkEnabled) {
    return (
      <AuthSessionContext.Provider value={disabledValue}>
        {children}
      </AuthSessionContext.Provider>
    );
  }

  return <ClerkAuthSessionProvider>{children}</ClerkAuthSessionProvider>;
}

export function useAuthSession(): AuthSessionContextValue {
  const ctx = useContext(AuthSessionContext);
  if (!ctx) {
    throw new Error("useAuthSession must be used within AuthSessionProvider");
  }
  return ctx;
}

/** Shared widgets also render in isolated previews without an auth provider. */
export function useOptionalAuthSession(): AuthSessionContextValue | null {
  return useContext(AuthSessionContext);
}
