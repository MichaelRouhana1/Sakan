import { z } from "zod";

const emptyToUndef = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalUrl = z.preprocess(emptyToUndef, z.string().url().optional());
const optionalSecret = z.preprocess(emptyToUndef, z.string().min(1).optional());

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(3001),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  ADMIN_API_KEY: z.string().optional(),
  /** Comma-separated Clerk user ids allowed to use /api/admin from the web UI. */
  ADMIN_CLERK_IDS: z.string().optional(),
  /**
   * When true, /api/admin requires staff Clerk id or x-admin-key.
   * Always enforced unless ADMIN_OPEN_IN_DEV=true on localhost in development.
   */
  ADMIN_AUTH_REQUIRED: z
    .enum(["true", "false", "1", "0"])
    .optional()
    .transform((v) => {
      if (v == null) return undefined;
      return v === "true" || v === "1";
    }),
  /**
   * Local dev escape hatch ONLY: when true with NODE_ENV=development, allows
   * localhost/loopback requests to /api/admin/* without signing in.
   * Production ignores this flag and refuses to start if set to true.
   */
  ADMIN_OPEN_IN_DEV: z
    .enum(["true", "false", "1", "0"])
    .optional()
    .transform((v) => v === "true" || v === "1"),
  /** Comma-separated allowed browser origins for CORS (e.g. https://studently.app). */
  CORS_ORIGINS: z.string().optional(),
  /**
   * Public API origin for redirects such as Whish. Listing photos are stored as
   * `/uploads/...` and the client attaches whichever API host it is using.
   * Example: https://api.example.com
   */
  PUBLIC_BASE_URL: optionalUrl,
  /**
   * Web app origin for Whish success/failure redirects.
   * Example: http://localhost:8081
   */
  FRONTEND_PUBLIC_URL: optionalUrl,
  WHISH_CHANNEL: optionalSecret,
  WHISH_SECRET: optionalSecret,
  /** Merchant website URL registered with Whish. Defaults to PUBLIC_BASE_URL. */
  WHISH_WEBSITE_URL: optionalUrl,
  /** Override sandbox/production API host. */
  WHISH_API_BASE_URL: optionalUrl,
  /**
   * auto: live when channel+secret are set, else mock (never mock in production).
   * mock / live: force that gateway.
   */
  WHISH_MODE: z.preprocess(
    emptyToUndef,
    z.enum(["auto", "mock", "live"]).optional().default("auto"),
  ),
  /**
   * Server Mapbox token for Directions (sk. or URL-restricted pk.).
   * Map tiles still use the public EXPO_PUBLIC_MAPBOX_* token on the client.
   */
  MAPBOX_ACCESS_TOKEN: optionalSecret,
  /** Optional server-only Gemini polish; templates work without this key. */
  GEMINI_API_KEY: optionalSecret,
  /** Optional Expo Push access token when enhanced push security is enabled. */
  EXPO_ACCESS_TOKEN: optionalSecret,
  /** Resend is optional; lifecycle jobs continue with push/admin inbox without it. */
  RESEND_API_KEY: optionalSecret,
  EMAIL_FROM: optionalSecret,
  /** Comma-separated staff email recipients for manual expiry follow-up. */
  ADMIN_NOTIFICATION_EMAILS: z.string().optional(),
  /**
   * Number of reverse-proxy hops to trust for req.ip (X-Forwarded-For).
   * Unset locally. Production behind nginx/Caddy: 1. Never `true` (all hops).
   */
  TRUST_PROXY: z.preprocess(
    emptyToUndef,
    z.coerce.number().int().min(1).max(5).optional(),
  ),
  /** Absolute or relative directory for listing photo files. */
  UPLOAD_DIR: z.string().default("uploads"),
  /** Clerk secret key for verifying session JWTs on protected routes. */
  CLERK_SECRET_KEY: z.string().min(1).optional(),
  CLERK_PUBLISHABLE_KEY: z.string().optional(),
  /** Service availability mode exposed via GET /status (no DB required). */
  SERVICE_STATUS: z.preprocess(
    emptyToUndef,
    z.enum(["ok", "degraded", "maintenance"]).default("ok"),
  ),
  /** Optional human-readable banner copy shown when SERVICE_STATUS !== "ok". */
  SERVICE_STATUS_MESSAGE: z.preprocess(
    emptyToUndef,
    z.string().trim().min(1).max(280).optional(),
  ),
});

export type ServiceStatusKind = "ok" | "degraded" | "maintenance";

export type ServiceStatusPayload = {
  status: ServiceStatusKind;
  message?: string;
};

const serviceStatusSchema = z.preprocess(
  emptyToUndef,
  z.enum(["ok", "degraded", "maintenance"]).default("ok"),
);

export function getServiceStatus(
  raw: NodeJS.ProcessEnv = process.env,
): ServiceStatusPayload {
  const parsedStatus = serviceStatusSchema.safeParse(raw.SERVICE_STATUS);
  const status: ServiceStatusKind = parsedStatus.success ? parsedStatus.data : "ok";
  const rawMessage =
    typeof raw.SERVICE_STATUS_MESSAGE === "string"
      ? raw.SERVICE_STATUS_MESSAGE.trim().slice(0, 280)
      : "";
  if (status !== "ok" && rawMessage.length > 0) {
    return { status, message: rawMessage };
  }
  return { status };
}

export type Env = z.infer<typeof envSchema>;

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const message = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment: ${message}`);
  }
  const env = parsed.data;
  if (env.NODE_ENV === "production" && !isUsableClerkSecret(env.CLERK_SECRET_KEY)) {
    throw new Error(
      "Invalid environment: CLERK_SECRET_KEY is required in production",
    );
  }
  if (env.NODE_ENV === "production" && env.WHISH_MODE === "mock") {
    throw new Error(
      "Invalid environment: WHISH_MODE=mock is not permitted in production",
    );
  }
  if (env.NODE_ENV === "production" && env.ADMIN_OPEN_IN_DEV) {
    throw new Error(
      "Invalid environment: ADMIN_OPEN_IN_DEV=true is forbidden in production",
    );
  }
  return env;
}

export function isUsableClerkSecret(key: string | undefined): key is string {
  if (!key) return false;
  if (key.includes("xxxxxxxx")) return false;
  return key.startsWith("sk_test_") || key.startsWith("sk_live_");
}
