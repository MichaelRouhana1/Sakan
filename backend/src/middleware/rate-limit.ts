import type { Request } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";

/** 90 pin taps / 15 min per IP — enough for university browse, tight for scrapers. */
export const WALKING_ROUTE_RATE_LIMIT = 90;
export const WALKING_ROUTE_RATE_WINDOW_MS = 15 * 60 * 1000;

function userAndIpKey(req: Request): string {
  const ip = ipKeyGenerator(req.ip ?? req.socket?.remoteAddress ?? "unknown");
  return req.user?.id ? `u:${req.user.id}|ip:${ip}` : `ip:${ip}`;
}

function ipOnlyKey(req: Request): string {
  return `ip:${ipKeyGenerator(req.ip ?? req.socket?.remoteAddress ?? "unknown")}`;
}

function jsonRateLimitHandler(message: string) {
  return (_req: Request, res: import("express").Response) => {
    res.status(429).json({
      error: {
        message,
        code: "RATE_LIMITED",
      },
    });
  };
}

/**
 * In-memory store: fine for a single Hetzner box.
 * Multi-replica needs a shared store later (Redis, etc.).
 */
export const walkingRouteRateLimit = rateLimit({
  windowMs: WALKING_ROUTE_RATE_WINDOW_MS,
  limit: WALKING_ROUTE_RATE_LIMIT,
  standardHeaders: true,
  legacyHeaders: true,
  // Key is req.ip. Without trust proxy, that is the TCP peer (safe locally).
  // Production behind nginx/Caddy: set TRUST_PROXY=1 so req.ip is the client.
  validate: { xForwardedForHeader: false },
  handler: jsonRateLimitHandler(
    "Too many walking-route requests. Try again later.",
  ),
});

/** Per-IP limiter for dev auth helpers (10 / 15 min). */
export const authDevRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: ipOnlyKey,
  validate: { xForwardedForHeader: false },
  handler: jsonRateLimitHandler(
    "Too many authentication attempts. Try again later.",
  ),
});

/** Per-user + per-IP limiter for student perk redemption reveals (25 / 15 min). */
export const benefitRedemptionRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 25,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userAndIpKey,
  validate: { xForwardedForHeader: false },
  handler: jsonRateLimitHandler(
    "Too many benefit redemption requests. Please wait a few minutes.",
  ),
});

/** Per-user + per-IP limiter for credit checkout/confirm/callback guesses (20 / 15 min). */
export const creditsActionRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userAndIpKey,
  validate: { xForwardedForHeader: false },
  handler: jsonRateLimitHandler(
    "Too many payment verification requests. Try again shortly.",
  ),
});

/** Per-user + per-IP limiter for photo uploads (30 batches / 15 min). */
export const photoUploadRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userAndIpKey,
  validate: { xForwardedForHeader: false },
  handler: jsonRateLimitHandler(
    "Too many photo uploads. Please wait a few minutes.",
  ),
});

/** Per-user + per-IP limiter for listing abuse reports (15 / 15 min). */
export const reportsRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userAndIpKey,
  validate: { xForwardedForHeader: false },
  handler: jsonRateLimitHandler(
    "Too many report submissions. Please try again later.",
  ),
});
