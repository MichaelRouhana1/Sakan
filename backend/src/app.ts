import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import cors from "cors";
import express from "express";
import { getServiceStatus, loadEnv } from "./config/env.js";
import { errorHandler } from "./middleware/error-handler.js";
import { maintenanceGuard } from "./middleware/maintenance-guard.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { benefitsRouter } from "./modules/benefits/benefits.routes.js";
import { campusRouter } from "./modules/campus/campus.routes.js";
import { creditsRouter } from "./modules/credits/credits.routes.js";
import { listingsRouter } from "./modules/listings/listings.routes.js";
import { UPLOADS_ROOT } from "./modules/listings/photos.storage.js";
import { reportsRouter } from "./modules/reports/reports.routes.js";
import { savedRouter } from "./modules/saved/saved.routes.js";
import { schedulesRouter } from "./modules/schedules/schedules.routes.js";
import { searchRouter } from "./modules/search/search.routes.js";
import { institutionsRouter } from "./modules/universities/institutions.routes.js";
import { universitiesRouter } from "./modules/universities/universities.routes.js";
import { usersRouter } from "./modules/users/users.routes.js";
import { authDevRouter } from "./modules/auth/auth.dev.routes.js";
import { promotionsRouter } from "./modules/promotions/promotions.routes.js";
import { listingActivityRouter } from "./modules/listing-activity/listing-activity.routes.js";

function buildAllowedOrigins(env: ReturnType<typeof loadEnv>): Set<string> {
  const origins = new Set<string>();
  const addOrigin = (raw: string | undefined) => {
    if (!raw) return;
    try {
      origins.add(new URL(raw).origin);
    } catch {
      // ignore invalid URL entries
    }
  };

  if (env.CORS_ORIGINS) {
    for (const part of env.CORS_ORIGINS.split(",")) {
      addOrigin(part.trim());
    }
  }
  addOrigin(env.FRONTEND_PUBLIC_URL);
  addOrigin(env.PUBLIC_BASE_URL);
  addOrigin(env.WHISH_WEBSITE_URL);

  if (env.NODE_ENV !== "production") {
    origins.add("http://localhost:8081");
    origins.add("http://127.0.0.1:8081");
    origins.add("http://localhost:19006");
    origins.add("http://127.0.0.1:19006");
    origins.add("http://localhost:3000");
    origins.add(`http://localhost:${env.PORT}`);
    origins.add(`http://127.0.0.1:${env.PORT}`);
  }
  return origins;
}

function isDevLanOrigin(origin: string): boolean {
  return /^http:\/\/(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})(:\d{2,5})?$/.test(
    origin,
  );
}

export function createApp() {
  const app = express();
  const env = loadEnv();
  app.disable("x-powered-by");

  const hops = env.TRUST_PROXY;
  // Production behind nginx/Caddy: TRUST_PROXY=1 so walking-route limits key by client IP.
  if (hops) {
    app.set("trust proxy", hops);
  }

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=(self)",
    );
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    if (env.NODE_ENV === "production") {
      res.setHeader(
        "Strict-Transport-Security",
        "max-age=31536000; includeSubDomains",
      );
    }
    next();
  });

  const allowedOrigins = buildAllowedOrigins(env);
  app.use(
    cors({
      origin(origin, callback) {
        // Native apps, curl, and same-origin requests send no Origin header.
        if (!origin) {
          callback(null, false);
          return;
        }
        if (
          allowedOrigins.has(origin) ||
          (env.NODE_ENV !== "production" && isDevLanOrigin(origin))
        ) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Authorization", "Content-Type", "Cache-Control", "x-admin-key"],
      credentials: false,
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: false }));

  app.use(
    "/uploads",
    express.static(UPLOADS_ROOT, {
      maxAge: "7d",
      fallthrough: true,
      dotfiles: "deny",
      index: false,
      setHeaders(res) {
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      },
    }),
  );

  const bundledAreaPhotos=resolve(__dirname,"assets/search/areas");
  const areaPhotos=existsSync(bundledAreaPhotos)?bundledAreaPhotos:resolve(__dirname,"../assets/search/areas");
  app.use(
    "/assets/search/areas",
    express.static(areaPhotos, {
      maxAge: "7d",
      fallthrough: true,
      dotfiles: "deny",
      index: false,
      setHeaders(res) {
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      },
    }),
  );

  app.get("/health", (_req, res) => {
    res.json({ ok: true, service: "studently-api" });
  });

  app.get("/status", (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.json(getServiceStatus());
  });

  app.use("/api", maintenanceGuard);

  app.use("/api/users", usersRouter);
  if (process.env.NODE_ENV !== "production") {
    app.use("/api/auth", authDevRouter);
  }
  app.use("/api/listings", listingsRouter);
  app.use("/api/search", searchRouter);
  app.use("/api/saved", savedRouter);
  app.use("/api/reports", reportsRouter);
  app.use("/api/universities", universitiesRouter);
  app.use("/api/institutions", institutionsRouter);
  app.use("/api/campus", campusRouter);
  app.use("/api/schedules", schedulesRouter);
  app.use("/api/benefits", benefitsRouter);
  app.use("/api/credits", creditsRouter);
  app.use("/api/promotions", promotionsRouter);
  app.use("/api/listing-activity", listingActivityRouter);
  app.use("/api/admin", adminRouter);

  app.use(errorHandler);

  return app;
}
