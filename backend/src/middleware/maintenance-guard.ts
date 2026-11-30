import type { NextFunction, Request, Response } from "express";
import { getServiceStatus } from "../config/env.js";

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const DEFAULT_MAINTENANCE_MESSAGE =
  "Studently is down for maintenance right now. Browsing works, but changes are paused.";

/**
 * Paths under `/api` that stay open during maintenance:
 * - Clerk / dev auth flows (`/api/auth/*`)
 * - Provider & Clerk webhooks (`/api/webhooks/*`, `/api/credits/whish/callback/*`)
 */
function isMaintenanceExemptPath(path: string): boolean {
  const normalized = path.toLowerCase();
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

  const isWrite = WRITE_METHODS.has(req.method.toUpperCase());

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
