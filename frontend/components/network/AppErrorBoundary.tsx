import React, { useEffect, useState } from "react";
import { Platform } from "react-native";
import { router, usePathname, type ErrorBoundaryProps } from "expo-router";
import { CrashFallbackScreen } from "@/components/network/CrashFallbackScreen";
import { reportError } from "@/lib/reportError";

type BoundaryProps = {
  boundary: string;
  children: React.ReactNode;
  resetKey?: string;
};

type BoundaryState = {
  error: Error | null;
  retryCount: number;
};

function clearDevCrashParamOnWeb(): void {
  if (Platform.OS !== "web" || typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has("__devCrash")) {
      url.searchParams.delete("__devCrash");
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
  } catch {
    // ignore URL manipulation errors
  }
}

function readCurrentRoute(): string | undefined {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    return `${window.location.pathname}${window.location.search}`;
  }
  return undefined;
}

function navigateHomeSafe(): void {
  clearDevCrashParamOnWeb();
  if (Platform.OS === "web") {
    try {
      router.replace("/" as never);
    } catch {
      if (typeof window !== "undefined") {
        window.location.assign("/");
      }
    }
    return;
  }
  try {
    router.replace("/(renter)/(tabs)/(explore)" as never);
  } catch {
    // router context unavailable at root crash; reset will remount home
  }
}

/**
 * Class-based React Error Boundary wrapped around the root layout and each main
 * route group so a single throwing page never white-screens the app.
 */
export class AppErrorBoundary extends React.Component<
  BoundaryProps,
  BoundaryState
> {
  state: BoundaryState = {
    error: null,
    retryCount: 0,
  };

  static getDerivedStateFromError(error: unknown): Partial<BoundaryState> {
    return {
      error: error instanceof Error ? error : new Error(String(error ?? "Render error")),
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    reportError(error, {
      boundary: this.props.boundary,
      route: readCurrentRoute(),
      componentStack: info.componentStack,
    });
  }

  componentDidUpdate(prevProps: BoundaryProps): void {
    if (
      this.state.error &&
      this.props.resetKey !== undefined &&
      this.props.resetKey !== prevProps.resetKey
    ) {
      this.setState({ error: null });
    }
  }

  handleReload = (): void => {
    clearDevCrashParamOnWeb();
    this.setState((prev) => ({ error: null, retryCount: prev.retryCount + 1 }));
  };

  handleGoHome = (): void => {
    this.setState((prev) => ({ error: null, retryCount: prev.retryCount + 1 }));
    navigateHomeSafe();
  };

  render(): React.ReactNode {
    if (this.state.error) {
      return (
        <CrashFallbackScreen
          boundary={this.props.boundary}
          onReload={this.handleReload}
          onGoHome={this.handleGoHome}
        />
      );
    }
    return (
      <React.Fragment key={this.state.retryCount}>
        {this.props.children}
      </React.Fragment>
    );
  }
}

/**
 * Drop-in Expo Router `ErrorBoundary` export for `_layout.tsx` files.
 */
export function RouteErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    reportError(error, {
      boundary: "expo-router",
      route: readCurrentRoute(),
    });
  }, [error]);

  const handleReload = () => {
    clearDevCrashParamOnWeb();
    void retry();
  };

  const handleGoHome = () => {
    clearDevCrashParamOnWeb();
    navigateHomeSafe();
    void retry();
  };

  return (
    <CrashFallbackScreen
      boundary="expo-router"
      onReload={handleReload}
      onGoHome={handleGoHome}
    />
  );
}

declare global {
  interface Window {
    __studentlyTriggerCrash?: (message?: string) => void;
  }
}

/**
 * Dev-only crash trigger stripped completely in production (`!__DEV__`).
 * Supports `?__devCrash=1` (or `?__devCrash=<scope>`) on web and
 * `window.__studentlyTriggerCrash()` for deterministic testing & screenshots.
 */
export function DevCrashTrigger({ scope = "route" }: { scope?: string }) {
  const [forcedError, setForcedError] = useState<string | null>(() => {
    if (!__DEV__ || Platform.OS !== "web" || typeof window === "undefined") {
      return null;
    }
    try {
      const param = new URLSearchParams(window.location.search).get("__devCrash");
      if (!param) return null;
      if (param === scope || (param === "1" && scope !== "root")) {
        return `Simulated ${scope} crash (__devCrash=${param})`;
      }
    } catch {
      // ignore URL parse issues
    }
    return null;
  });

  useEffect(() => {
    if (!__DEV__ || Platform.OS !== "web" || typeof window === "undefined") {
      return;
    }
    // Innermost mounted route-group boundary registers the global helper; root
    // only installs if nothing more specific is mounted.
    if (scope === "root" && window.__studentlyTriggerCrash) return;
    const trigger = (message?: string) => {
      setForcedError(message || `Simulated ${scope} crash`);
    };
    window.__studentlyTriggerCrash = trigger;
    return () => {
      if (window.__studentlyTriggerCrash === trigger) {
        delete window.__studentlyTriggerCrash;
      }
    };
  }, [scope]);

  if (!__DEV__) return null;
  if (forcedError) {
    throw new Error(forcedError);
  }
  return null;
}

/**
 * Convenience wrapper for route-group layouts (`(renter)`, `(poster)`,
 * `hosting`, `campus`, `admin`). Resets automatically on pathname changes and
 * mounts the dev-only crash trigger inside the boundary.
 */
export function RouteGroupErrorBoundary({
  boundary,
  children,
}: {
  boundary: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  return (
    <AppErrorBoundary boundary={boundary} resetKey={pathname}>
      <DevCrashTrigger scope={boundary} />
      {children}
    </AppErrorBoundary>
  );
}
