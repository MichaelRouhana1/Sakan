import { createHash, timingSafeEqual } from "node:crypto";
import { verifyToken } from "@clerk/backend";
import type { NextFunction, Request, Response } from "express";
import { isUsableClerkSecret, loadEnv } from "../config/env.js";
import { AppError, ForbiddenError, UnauthorizedError } from "../lib/errors.js";
import { getClerkClient, getClerkSecretKey } from "../lib/clerk.js";
import { usersRepository } from "../modules/users/users.repository.js";

/** Auth context for authenticated users. */
export type AuthUser = {
  id: string;
  role: "renter" | "poster";
  clerkId: string;
  created: boolean;
};

export type AdminActor = {
  kind: "clerk" | "api_key";
  clerkId: string | null;
  userId: string | null;
};

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      admin?: AdminActor;
    }
  }
}

function bearerToken(req: Request): string | null {
  const authHeader = req.header("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice("Bearer ".length).trim();
  return token || null;
}

const DISALLOWED_PLACEHOLDER_ADMIN_KEYS = new Set([
  "change-me-admin-key",
  "changeme",
  "admin",
  "secret",
]);

function constantTimeEquals(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a, "utf8").digest();
  const hashB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(hashA, hashB);
}

function adminApiKeyValid(req: Request): boolean {
  const key = req.header("x-admin-key");
  if (!key) return false;
  const expected = process.env.ADMIN_API_KEY?.trim();
  if (!expected) return false;
  if (
    process.env.NODE_ENV === "production" &&
    (expected.length < 24 || DISALLOWED_PLACEHOLDER_ADMIN_KEYS.has(expected.toLowerCase()))
  ) {
    return false;
  }
  return constantTimeEquals(key, expected);
}

function parseAdminClerkIds(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

export async function isStaffAdmin(clerkId: string): Promise<boolean> {
  const allow = parseAdminClerkIds(loadEnv().ADMIN_CLERK_IDS);
  if (allow.includes(clerkId)) return true;

  try {
    const clerkUser = await getClerkClient().users.getUser(clerkId);
    return clerkUser.publicMetadata?.studentlyAdmin === true;
  } catch {
    return false;
  }
}

type ClerkVerifyResult = {
  sub?: string;
  data?: { sub?: string } | null;
  errors?: unknown[];
};

function clerkUserIdFromVerifyResult(result: unknown): string | null {
  const verified = result as ClerkVerifyResult;
  if (verified.errors && verified.errors.length > 0) return null;
  return verified.data?.sub ?? verified.sub ?? null;
}

type ClerkProfile = { email: string | null; firstName: string | null; lastName: string | null };

export async function resolveProvisionedUser(
  clerkId: string,
  loadProfile: (id: string) => Promise<ClerkProfile>,
): Promise<AuthUser> {
  const existing = await usersRepository.findByClerkId(clerkId);
  if (existing) return { id: existing.id, role: existing.role, clerkId, created: false };
  const profile = await loadProfile(clerkId);
  const { user, created } = await usersRepository.provisionFromClerk({ clerkId, ...profile });
  return { id: user.id, role: user.role, clerkId, created };
}

async function resolveAuthUser(req: Request): Promise<AuthUser | null> {
  const token = bearerToken(req);
  if (!token) return null;

  const env = loadEnv();
  if (!isUsableClerkSecret(env.CLERK_SECRET_KEY)) {
    throw new AppError(
      500,
      "Authentication service is not configured",
      "AUTH_MISCONFIGURED",
    );
  }

  let clerkUserId: string;
  try {
    const verified = await verifyToken(token, {
      secretKey: getClerkSecretKey(),
    });
    const sub = clerkUserIdFromVerifyResult(verified);
    if (!sub) return null;
    clerkUserId = sub;
  } catch (err) {
    if (env.NODE_ENV !== "production") {
      const detail = err instanceof Error ? err.message : "Token verification failed";
      console.error("Clerk token rejected:", detail);
      throw new UnauthorizedError(detail);
    }
    return null;
  }

  return resolveProvisionedUser(clerkUserId, async (id) => {
    const clerkUser = await getClerkClient().users.getUser(id);
    const primaryEmail = clerkUser.emailAddresses.find(
      (entry) => entry.id === clerkUser.primaryEmailAddressId,
    );
    const verifiedEmail =
      primaryEmail && primaryEmail.verification?.status === "verified"
        ? primaryEmail.emailAddress
        : null;
    return {
      email: verifiedEmail,
      firstName: clerkUser.firstName,
      lastName: clerkUser.lastName,
    };
  });
}

/**
 * Require authenticated user via Clerk session JWT.
 */
export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = await resolveAuthUser(req);
    if (!user) {
      next(new UnauthorizedError());
      return;
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/** Attach user from Clerk JWT when present; never fails. */
export async function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = await resolveAuthUser(req);
    if (user) req.user = user;
    next();
  } catch {
    next();
  }
}

export function isLoopbackIp(raw: string | undefined | null): boolean {
  if (!raw) return false;
  const ip = raw.trim().replace(/^::ffff:/i, "");
  return ip === "127.0.0.1" || ip === "::1";
}

/**
 * Open dev admin is enabled ONLY when ALL three conditions hold:
 * 1. NODE_ENV === "development" (production ignores the flag completely)
 * 2. ADMIN_OPEN_IN_DEV is "true" (or "1")
 * 3. Request originates from localhost / loopback (127.0.0.1 or ::1),
 *    checking both Express's resolved `req.ip` (which reflects X-Forwarded-For
 *    when TRUST_PROXY is set) and the TCP peer address.
 */
export function isOpenDevAdminRequest(
  req: Pick<Request, "ip" | "socket">,
  rawEnv: NodeJS.ProcessEnv = process.env,
): boolean {
  const nodeEnv = rawEnv.NODE_ENV ?? "development";
  if (nodeEnv !== "development") return false;
  const openFlag =
    rawEnv.ADMIN_OPEN_IN_DEV === "true" || rawEnv.ADMIN_OPEN_IN_DEV === "1";
  if (!openFlag) return false;
  if (!isLoopbackIp(req.ip)) return false;
  const peer = req.socket?.remoteAddress;
  if (peer && !isLoopbackIp(peer)) return false;
  return true;
}

/**
 * Admin: Clerk staff JWT (allowlist or publicMetadata.studentlyAdmin) or timing-safe x-admin-key.
 * If both sent, staff Clerk identity wins for audit.
 *
 * Open without auth ONLY when NODE_ENV=development, ADMIN_OPEN_IN_DEV=true,
 * and the request comes from localhost/loopback. Production always enforces
 * staff admin auth and ignores ADMIN_OPEN_IN_DEV completely.
 */
export async function requireAdmin(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (isOpenDevAdminRequest(req)) {
      const user = await resolveAuthUser(req).catch(() => null);
      if (user) {
        req.user = user;
        req.admin = {
          kind: "clerk",
          clerkId: user.clerkId,
          userId: user.id,
        };
      } else {
        req.admin = { kind: "api_key", clerkId: null, userId: null };
      }
      next();
      return;
    }

    const user = await resolveAuthUser(req);
    if (user) {
      req.user = user;
      if (await isStaffAdmin(user.clerkId)) {
        req.admin = {
          kind: "clerk",
          clerkId: user.clerkId,
          userId: user.id,
        };
        next();
        return;
      }
      if (!adminApiKeyValid(req)) {
        next(new ForbiddenError("Admin access required"));
        return;
      }
    }

    if (adminApiKeyValid(req)) {
      req.admin = { kind: "api_key", clerkId: null, userId: null };
      next();
      return;
    }

    next(new UnauthorizedError("Admin access required"));
  } catch (err) {
    next(err);
  }
}
