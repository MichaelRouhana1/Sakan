import { Platform } from "react-native";

export type ErrorReportContext = {
  /** Error boundary name (e.g. "root", "renter", "poster", "hosting", "campus", "admin"). */
  boundary?: string;
  /** Current route pathname when the crash occurred, if available. */
  route?: string;
  /** React component stack from componentDidCatch. */
  componentStack?: string | null;
  /** Additional non-sensitive diagnostic metadata. */
  extra?: Record<string, unknown>;
};

/**
 * Single error-reporting entry point for the app.
 *
 * Today: logs structured diagnostics to `console.error`.
 * Sentry plug-in spot: once `@sentry/react-native` is installed and initialized
 * in `_layout.tsx` / `_layout.native.tsx`, forward directly here:
 *
 * ```ts
 * Sentry.captureException(normalized, {
 *   tags: {
 *     boundary: context?.boundary ?? "unknown",
 *     platform: Platform.OS,
 *   },
 *   extra: {
 *     route: context?.route,
 *     componentStack: context?.componentStack,
 *     ...context?.extra,
 *   },
 * });
 * ```
 */
export function reportError(
  error: unknown,
  context?: ErrorReportContext,
): void {
  const normalized =
    error instanceof Error ? error : new Error(String(error ?? "Unknown error"));

  const payload = {
    name: normalized.name,
    message: normalized.message,
    platform: Platform.OS,
    boundary: context?.boundary ?? "unknown",
    route: context?.route,
    componentStack: context?.componentStack ?? undefined,
    extra: context?.extra,
  };

  console.error("[Studently Error]", payload, normalized);
}
