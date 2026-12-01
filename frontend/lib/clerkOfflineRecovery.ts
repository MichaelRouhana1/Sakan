import { Platform } from "react-native";

const CLERK_JS_LOAD_ERROR_CODE = "failed_to_load_clerk_js";
const CLERK_FAILED_EVENT = "studently:clerk-load-failed";

type FailureListener = () => void;

declare global {
  interface Window {
    __STUDENTLY_CLERK_LOAD_FAILED?: boolean;
    __STUDENTLY_CLERK_GUARD_INSTALLED?: boolean;
    Clerk?: {
      loaded?: boolean;
      session?: unknown;
    };
  }
}

let guardInstalled = false;
let loadFailed = false;
const failureListeners = new Set<FailureListener>();

function emitLoadFailed() {
  loadFailed = true;
  if (typeof window !== "undefined") {
    window.__STUDENTLY_CLERK_LOAD_FAILED = true;
  }
  for (const listener of failureListeners) {
    try {
      listener();
    } catch {
      // isolate listener failures
    }
  }
}

/**
 * Narrow matcher for @clerk/shared's unawaited loadClerkJSScript rejection
 * (`code === "failed_to_load_clerk_js"`). Deliberately strict so no unrelated
 * unhandled rejections or console errors are ever swallowed.
 */
export function isClerkJsLoadFailure(value: unknown): boolean {
  if (!value) return false;

  if (typeof value === "string") {
    return value.includes(CLERK_JS_LOAD_ERROR_CODE);
  }

  if (typeof value === "object") {
    const rec = value as {
      code?: unknown;
      name?: unknown;
      message?: unknown;
      stack?: unknown;
      clerkRuntimeError?: unknown;
    };
    if (rec.code === CLERK_JS_LOAD_ERROR_CODE) return true;
    if (
      typeof rec.message === "string" &&
      rec.message.includes(CLERK_JS_LOAD_ERROR_CODE)
    ) {
      return true;
    }
    if (
      typeof rec.stack === "string" &&
      rec.stack.includes(CLERK_JS_LOAD_ERROR_CODE)
    ) {
      return true;
    }
    if (
      (rec.clerkRuntimeError === true || rec.name === "ClerkRuntimeError") &&
      typeof rec.message === "string" &&
      /Failed to load Clerk JS/i.test(rec.message)
    ) {
      return true;
    }
  }

  return false;
}

/** True when Clerk's browser SDK has finished loading onto window.Clerk. */
export function isClerkBrowserLoaded(): boolean {
  if (Platform.OS !== "web" || typeof window === "undefined") return true;
  return Boolean(window.Clerk?.loaded);
}

/** True if a failed_to_load_clerk_js failure has been observed in this session. */
export function hasClerkLoadFailed(): boolean {
  if (typeof window !== "undefined" && window.__STUDENTLY_CLERK_LOAD_FAILED) {
    loadFailed = true;
  }
  return loadFailed;
}

export function clearClerkLoadFailed(): void {
  loadFailed = false;
  if (typeof window !== "undefined") {
    window.__STUDENTLY_CLERK_LOAD_FAILED = false;
  }
}

export function subscribeClerkLoadError(listener: FailureListener): () => void {
  failureListeners.add(listener);
  return () => {
    failureListeners.delete(listener);
  };
}

/**
 * Removes stale Clerk script tags left behind by a failed offline attempt so
 * remounting ClerkProvider injects a clean script request on reconnect.
 */
export function cleanupFailedClerkScripts(): void {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  const scripts = document.querySelectorAll(
    'script[data-clerk-js-script], script[src*="clerk.browser.js"]',
  );
  scripts.forEach((node) => {
    node.parentNode?.removeChild(node);
  });
}

/**
 * App-level web guard for @clerk/shared's unawaited loadScript rejection
 * (clerk/javascript#10483). Catches ONLY `failed_to_load_clerk_js` so offline
 * loads never trigger Expo's dev overlay or crash the app, while allowing all
 * other unhandled rejections and errors to surface normally.
 */
export function installClerkOfflineWebGuard(): void {
  if (Platform.OS !== "web" || typeof window === "undefined") return;
  if (guardInstalled) return;
  guardInstalled = true;

  if (window.__STUDENTLY_CLERK_LOAD_FAILED) {
    loadFailed = true;
  }

  window.addEventListener(CLERK_FAILED_EVENT, () => {
    emitLoadFailed();
  });

  // Fallback capture listener in case the +html.tsx boot script was not present.
  if (!window.__STUDENTLY_CLERK_GUARD_INSTALLED) {
    window.__STUDENTLY_CLERK_GUARD_INSTALLED = true;
    window.addEventListener(
      "unhandledrejection",
      (event: PromiseRejectionEvent) => {
        if (!isClerkJsLoadFailure(event.reason)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        emitLoadFailed();
        console.warn(
          "[Clerk] Clerk JS could not load while offline; waiting for connection to retry.",
        );
      },
      true,
    );
  }

  // IsomorphicClerk.getEntryChunks() catches the 15s load timeout and logs via
  // console.error, which triggers Expo's web dev LogBox. Downgrade ONLY that
  // specific Clerk JS load failure to console.warn; pass all other errors through.
  const originalConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    if (args.some((arg) => isClerkJsLoadFailure(arg))) {
      emitLoadFailed();
      console.warn(
        "[Clerk] Clerk JS load timed out while offline; will retry automatically on reconnect.",
      );
      return;
    }
    originalConsoleError(...args);
  };
}

// Auto-install on web as soon as this module is imported (first import in index.js),
// so our listener registers before Expo LogBox's ErrorToast React effect mounts.
installClerkOfflineWebGuard();
