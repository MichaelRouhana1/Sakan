import React, { useCallback, useEffect, useRef, useState } from "react";
import { Platform, View } from "react-native";
import { ClerkProvider, useClerk } from "@clerk/expo";
import {
  CLERK_PUBLISHABLE_KEY,
  ClerkEnabledProvider,
  isClerkEnabled,
} from "@/lib/clerkEnabled";
import {
  cleanupFailedClerkScripts,
  clearClerkLoadFailed,
  isClerkBrowserLoaded,
} from "@/lib/clerkOfflineRecovery";
import { useNetwork } from "@/features/network/NetworkProvider";

type TokenCache = {
  getToken: (key: string) => Promise<string | null>;
  saveToken: (key: string, value: string) => Promise<void>;
};

type IsomorphicClerkRetryable = {
  loaded?: boolean;
  getEntryChunks?: () => Promise<void>;
};

/**
 * Lives inside ClerkProvider so it can retry loading clerk.browser.js in-place
 * via IsomorphicClerk.getEntryChunks() when connectivity returns — preserving
 * the Expo Router Stack, active URL, filters, and open modals without unmounting
 * the app tree. Falls back to a two-step ClerkProvider remount only if the
 * in-place entry loader is unavailable in a future Clerk release.
 */
function ClerkReconnectBridge({
  onFallbackRemount,
}: {
  onFallbackRemount: () => void;
}) {
  const clerk = useClerk() as unknown as IsomorphicClerkRetryable;
  const { subscribeReconnect } = useNetwork();
  const retryingRef = useRef(false);

  useEffect(() => {
    if (Platform.OS !== "web" || !isClerkEnabled) return;
    return subscribeReconnect(() => {
      if (isClerkBrowserLoaded() || clerk.loaded) {
        clearClerkLoadFailed();
        return;
      }
      if (retryingRef.current) return;

      clearClerkLoadFailed();
      cleanupFailedClerkScripts();

      if (typeof clerk.getEntryChunks === "function") {
        retryingRef.current = true;
        void clerk
          .getEntryChunks()
          .catch(() => {
            // Covered by clerkOfflineRecovery guard if connection drops again
          })
          .finally(() => {
            retryingRef.current = false;
          });
        return;
      }

      onFallbackRemount();
    });
  }, [clerk, subscribeReconnect, onFallbackRemount]);

  return null;
}

/**
 * Wraps ClerkProvider so web cold-loads or refreshes while offline never crash
 * the app, and automatically retries Clerk initialization when connectivity
 * returns if Clerk JS has not finished loading yet.
 */
export function ResilientClerkProvider({
  tokenCache,
  children,
}: {
  tokenCache: TokenCache;
  children: React.ReactNode;
}) {
  const [retryKey, setRetryKey] = useState(0);
  const [remounting, setRemounting] = useState(false);

  const handleFallbackRemount = useCallback(() => {
    setRemounting(true);
  }, []);

  useEffect(() => {
    if (!remounting) return;
    cleanupFailedClerkScripts();
    setRetryKey((k) => k + 1);
    setRemounting(false);
  }, [remounting]);

  if (!isClerkEnabled) {
    return <ClerkEnabledProvider value={false}>{children}</ClerkEnabledProvider>;
  }

  if (remounting) {
    return <View style={{ flex: 1, backgroundColor: "#F9FAFB" }} />;
  }

  return (
    <ClerkProvider
      key={`clerk-web-${retryKey}`}
      publishableKey={CLERK_PUBLISHABLE_KEY}
      tokenCache={tokenCache}
      // Headless auth only. Prefetching @clerk/ui throws failed_to_load_clerk_ui
      // and Expo's web error overlay blocks the app.
      prefetchUI={false}
    >
      <ClerkReconnectBridge onFallbackRemount={handleFallbackRemount} />
      <ClerkEnabledProvider value={true}>{children}</ClerkEnabledProvider>
    </ClerkProvider>
  );
}
