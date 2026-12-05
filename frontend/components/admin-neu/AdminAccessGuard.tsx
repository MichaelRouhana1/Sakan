import React, { useEffect, useState } from "react";
import { Link } from "expo-router";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { Studently } from "@/constants/theme";
import { api } from "@/lib/api";

type Props = {
  children: React.ReactNode;
};

const IS_DEV_BUILD = typeof __DEV__ !== "undefined" && __DEV__;

/**
 * Frontend route guard for `/admin/*`.
 *
 * - Production builds (`!__DEV__`) ALWAYS require a signed-in user whose
 *   server-computed `user.isAdmin` flag from `GET /api/users/me` is `true`.
 * - Development builds (`__DEV__`) first probe `GET /api/admin/access`. Only
 *   when the backend explicitly responds `{ open: true }` (which requires
 *   `NODE_ENV=development`, `ADMIN_OPEN_IN_DEV=true`, and a localhost/loopback
 *   request) does the guard allow signed-out access for fast local iteration.
 *
 * Backend `requireAdmin` enforces the exact same gate independently on every
 * `/api/admin/*` route.
 */
export function AdminAccessGuard({ children }: Props) {
  const { isLoading, isSignedIn, user, userFetchStatus } = useAuthSession();
  const [devOpen, setDevOpen] = useState<boolean | null>(
    IS_DEV_BUILD ? null : false,
  );

  useEffect(() => {
    if (!IS_DEV_BUILD) return;
    let cancelled = false;
    api
      .get<{ open?: boolean }>("/api/admin/access", { timeout: 5000 })
      .then((res) => {
        if (!cancelled) setDevOpen(res.data?.open === true);
      })
      .catch(() => {
        if (!cancelled) setDevOpen(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (IS_DEV_BUILD && devOpen === true) {
    return <>{children}</>;
  }

  if (
    (IS_DEV_BUILD && devOpen === null) ||
    isLoading ||
    userFetchStatus === "fetching"
  ) {
    return (
      <View style={styles.screen} testID="admin-guard-loading">
        <View style={styles.card}>
          <Text style={styles.eyebrow}>Studently Ops</Text>
          <Text style={styles.title}>Checking admin access…</Text>
          <Text style={styles.body}>
            Verifying your staff permissions with the server.
          </Text>
        </View>
      </View>
    );
  }

  if (!isSignedIn || user?.isAdmin !== true) {
    return (
      <View style={styles.screen} testID="admin-access-denied">
        <View style={styles.card}>
          <Text style={styles.eyebrow}>403 · Restricted</Text>
          <Text style={styles.title}>Admin access required</Text>
          <Text style={styles.body}>
            {isSignedIn
              ? "Your account does not have staff administrator permissions to view Studently Ops."
              : "Sign in with an authorized staff administrator account to access Studently Ops."}
          </Text>
          <Link href="/" asChild>
            <Pressable style={styles.button} accessibilityRole="link">
              <Text style={styles.buttonText}>Back to Studently</Text>
            </Pressable>
          </Link>
        </View>
      </View>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    minHeight: Platform.OS === "web" ? ("100vh" as unknown as number) : undefined,
    backgroundColor: Studently.color.bg,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: Studently.color.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Studently.color.border,
    padding: 28,
    gap: 12,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    color: Studently.color.primary,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: Studently.color.ink,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    color: Studently.color.inkMuted,
  },
  button: {
    marginTop: 8,
    alignSelf: "flex-start",
    backgroundColor: Studently.color.primary,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
});
