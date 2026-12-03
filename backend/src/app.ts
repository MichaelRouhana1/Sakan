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

export function createApp() {
  const app = express();
  const hops = loadEnv().TRUST_PROXY;
  // Production behind nginx/Caddy: TRUST_PROXY=1 so walking-route limits key by client IP.
  if (hops) {
    app.set("trust proxy", hops);
  }

  app.use(cors());
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: false }));

  app.use("/uploads", express.static(UPLOADS_ROOT, {
    maxAge: "7d",
    fallthrough: true,
  }));

  const bundledAreaPhotos=resolve(__dirname,"assets/search/areas");
  const areaPhotos=existsSync(bundledAreaPhotos)?bundledAreaPhotos:resolve(__dirname,"../assets/search/areas");
  app.use("/assets/search/areas", express.static(areaPhotos, {
    maxAge: "7d",
    fallthrough: true,
  }));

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
