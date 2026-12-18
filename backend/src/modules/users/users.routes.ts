import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { usersController } from "./users.controller.js";
import {
  analyticsPreferenceSchema,
  setCampusSchema,
  setGenderSchema,
  syncIdentityBodySchema,
  updateRoleSchema,
  pushTokenSchema,
  removePushTokenSchema,
  notificationPreferencesSchema,
  addAreaAlertSchema,
} from "./users.schemas.js";

export const usersRouter = Router();

usersRouter.post("/sync", requireAuth, (req, res, next) => usersController.sync(req, res, next));
usersRouter.patch("/me/analytics-preference", requireAuth, validate(analyticsPreferenceSchema), (req, res, next) =>
  usersController.analyticsPreference(req, res, next),
);

usersRouter.get("/me", requireAuth, (req, res, next) =>
  usersController.me(req, res, next),
);

usersRouter.patch(
  "/me/role",
  requireAuth,
  validate(updateRoleSchema),
  (req, res, next) => usersController.updateRole(req, res, next),
);

usersRouter.patch(
  "/me/gender",
  requireAuth,
  validate(setGenderSchema),
  (req, res, next) => usersController.setGender(req, res, next),
);

usersRouter.patch("/me/campus", requireAuth, validate(setCampusSchema), (req, res, next) =>
  usersController.setCampus(req, res, next),
);

usersRouter.patch(
  "/me/identity",
  requireAuth,
  validate(syncIdentityBodySchema),
  (req, res, next) => usersController.syncIdentity(req, res, next),
);

usersRouter.get("/me/notification-preferences", requireAuth, (req, res, next) =>
  usersController.notificationPreferences(req, res, next),
);

usersRouter.patch(
  "/me/notification-preferences",
  requireAuth,
  validate(notificationPreferencesSchema),
  (req, res, next) => usersController.updateNotificationPreferences(req, res, next),
);

usersRouter.post(
  "/me/push-tokens",
  requireAuth,
  validate(pushTokenSchema),
  (req, res, next) => usersController.registerPushToken(req, res, next),
);

usersRouter.delete(
  "/me/push-tokens",
  requireAuth,
  validate(removePushTokenSchema),
  (req, res, next) => usersController.removePushToken(req, res, next),
);

usersRouter.get("/me/area-alerts", requireAuth, (req, res, next) =>
  usersController.listAreaAlerts(req, res, next),
);

usersRouter.post(
  "/me/area-alerts",
  requireAuth,
  validate(addAreaAlertSchema),
  (req, res, next) => usersController.addAreaAlert(req, res, next),
);

usersRouter.delete("/me/area-alerts/:id", requireAuth, (req, res, next) =>
  usersController.deleteAreaAlert(req, res, next),
);
