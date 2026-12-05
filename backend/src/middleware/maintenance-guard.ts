import path from "node:path";
import type { NextFunction, Request, Response } from "express";
import { getServiceStatus } from "../config/env.js";

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const DEFAULT_MAINTENANCE_MESSAGE =
  "Studently is down for maintenance right now. Browsing works, but changes are paused.";

function normalizeApiSubpath(rawPath: string): string {
  let decoded = rawPath;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    // Malformed percent-encoding is treated as non-exempt.
    return "";
  }
  if (decoded.includes("\0") || decoded.includes("\\")) return "";
  return path.posix.normalize(decoded).toLowerCase();
}

/**
 * Paths under `/api` that stay open during maintenance:
 * - Clerk / dev auth flows (`/api/auth/*`)
 * - Provider & Clerk webhooks (`/api/webhooks/*`, `/api/credits/whish/callback/*`)
 */
export function isMaintenanceExemptPath(rawPath: string): boolean {
  const normalized = normalizeApiSubpath(rawPath);
  if (!normalized) return false;
  if (normalized === "/auth" || normalized.startsWith("/auth/")) return true;
  if (normalized === "/webhooks" || normalized.startsWith("/webhooks/")) return true;
  if (normalized.startsWith("/credits/whish/callback/")) return true;
  return false;
}

/**
 * Mounted on `/api`. When `SERVICE_STATUS=maintenance`, blocks every mutating
 * API route (POST/PUT/PATCH/DELETE) with HTTP 503
 * `{ error: { code: "MAINTENANCE_MODE", message } }` while keeping all GET
 * reads (including pure-read benefit redemption), `/health`, `/status`, auth,
 * and webhooks operational.
 */
export function maintenanceGuard(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const service = getServiceStatus();
  if (service.status !== "maintenance") {
    next();
    return;
  }

  if (isMaintenanceExemptPath(req.path)) {
    next();
    return;
  }

  const method = req.method.toUpperCase();
  const override = (
    req.header("x-http-method-override") ??
    req.header("x-method-override") ??
    ""
  ).toUpperCase();
  const isWrite = WRITE_METHODS.has(method) || WRITE_METHODS.has(override);

  if (!isWrite) {
    next();
    return;
  }

  res.set("Cache-Control", "no-store");
  res.status(503).json({
    error: {
      code: "MAINTENANCE_MODE",
      message: service.message ?? DEFAULT_MAINTENANCE_MESSAGE,
    },
  });
}
