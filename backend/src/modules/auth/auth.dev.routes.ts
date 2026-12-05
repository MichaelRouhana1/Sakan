import { Router } from "express";
import { z } from "zod";
import { getClerkClient } from "../../lib/clerk.js";
import { ForbiddenError, ValidationError } from "../../lib/errors.js";
import { loadEnv } from "../../config/env.js";
import { authDevRateLimit } from "../../middleware/rate-limit.js";

function passwordMeetsPolicy(password: string): boolean {
  return (
    password.length >= 8 &&
    password.length <= 128 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

function isLoopbackIp(raw: string | undefined): boolean {
  if (!raw) return false;
  const ip = raw.replace(/^::ffff:/, "").trim();
  return ip === "127.0.0.1" || ip === "::1";
}

const devSetPasswordSchema = z
  .object({
    email: z.string().trim().email().max(254),
    password: z.string().min(8).max(128),
  })
  .strict();

export const authDevRouter = Router();

/** Dev-only: Clerk dashboard min_length is 15; our UI is 8. Skip Clerk length check. */
authDevRouter.post("/dev-set-password", authDevRateLimit, async (req, res, next) => {
  try {
    const env = loadEnv();
    if (env.NODE_ENV !== "development") {
      throw new ForbiddenError();
    }
    if (!isLoopbackIp(req.ip || req.socket?.remoteAddress)) {
      throw new ForbiddenError("Dev auth helper is restricted to localhost");
    }

    const parsed = devSetPasswordSchema.safeParse(req.body);
    if (!parsed.success || !passwordMeetsPolicy(parsed.data.password)) {
      throw new ValidationError(
        "Use 8+ characters with upper, lower, number, and a special character.",
      );
    }

    const email = parsed.data.email.toLowerCase();
    const password = parsed.data.password;

    const clerk = getClerkClient();
    const { data } = await clerk.users.getUserList({
      emailAddress: [email],
      limit: 5,
    });
    if (data.length > 1) {
      throw new ValidationError("No matching sign-up found for that email.");
    }
    const user = data[0];
    if (user) {
      if (user.passwordEnabled) {
        throw new ValidationError("Password already set. Sign in instead.");
      }
      if ((user.externalAccounts?.length ?? 0) > 0) {
        throw new ForbiddenError();
      }
      await clerk.users.updateUser(user.id, {
        password,
        skipPasswordChecks: true,
      });
    } else {
      await clerk.users.createUser({
        emailAddress: [email],
        password,
        skipPasswordChecks: true,
      });
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
