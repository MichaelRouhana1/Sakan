import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { ValidationError } from "../../lib/errors.js";
import { isStaffAdmin } from "../../middleware/auth.js";
import { usersService } from "./users.service.js";
import { usersRepository } from "./users.repository.js";
import type {
  SetCampusInput,
  SetGenderInput,
  UpdateRoleInput,
  PushTokenInput,
  RemovePushTokenInput,
  NotificationPreferencesInput,
  AddAreaAlertInput,
} from "./users.schemas.js";

export class UsersController {
  async sync(req: Request, res: Response, next: NextFunction) {
    try {
      const [user, isAdmin] = await Promise.all([
        usersService.getById(req.user!.id), isStaffAdmin(req.user!.clerkId),
      ]);
      const created = await usersRepository.claimAnalyticsSignup(req.user!.id);
      res.json({ data: { ...user, isAdmin }, created });
    } catch (err) { next(err); }
  }

  async analyticsPreference(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await usersRepository.setAnalyticsOptOut(req.user!.id, req.body.analyticsOptOut);
      if (!data) throw new ValidationError("User not found");
      res.json({ data });
    } catch (err) { next(err); }
  }
  async me(req: Request, res: Response, next: NextFunction) {
    try {
      const [user, isAdmin] = await Promise.all([
        usersService.getById(req.user!.id),
        isStaffAdmin(req.user!.clerkId),
      ]);
      res.json({ data: { ...user, isAdmin } });
    } catch (err) {
      next(err);
    }
  }

  async updateRole(req: Request, res: Response, next: NextFunction) {
    try {
      const user = await usersService.updateRole(
        req.user!.id,
        req.body as UpdateRoleInput,
      );
      res.json({ data: user });
    } catch (err) {
      next(err);
    }
  }

  async setCampus(req: Request, res: Response, next: NextFunction) {
    try {
      const user = await usersService.setCampus(
        req.user!.id,
        req.body as SetCampusInput,
      );
      res.json({ data: user });
    } catch (err) {
      next(err);
    }
  }

  async setGender(req: Request, res: Response, next: NextFunction) {
    try {
      const user = await usersService.setGender(
        req.user!.id,
        req.body as SetGenderInput,
      );
      res.json({ data: user });
    } catch (err) {
      next(err);
    }
  }

  async syncIdentity(req: Request, res: Response, next: NextFunction) {
    try {
      const user = await usersService.syncIdentityFromClerk(
        req.user!.id,
        req.user!.clerkId,
      );
      res.json({ data: user });
    } catch (err) {
      next(err);
    }
  }


  async notificationPreferences(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await usersService.notificationPreferences(req.user!.id);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async updateNotificationPreferences(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await usersService.updateNotificationPreferences(
        req.user!.id,
        req.body as NotificationPreferencesInput,
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async registerPushToken(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await usersService.registerPushToken(
        req.user!.id,
        req.body as PushTokenInput,
      );
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  }

  async removePushToken(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await usersService.removePushToken(
        req.user!.id,
        req.body as RemovePushTokenInput,
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async listAreaAlerts(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await usersService.listAreaAlerts(req.user!.id);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }

  async addAreaAlert(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await usersService.addAreaAlert(
        req.user!.id,
        req.body as AddAreaAlertInput,
      );
      res.status(result.created ? 201 : 200).json({ data: result.alert });
    } catch (err) {
      next(err);
    }
  }

  async deleteAreaAlert(req: Request, res: Response, next: NextFunction) {
    try {
      const parsedId = z.string().uuid().safeParse(req.params.id);
      if (!parsedId.success) {
        throw new ValidationError("Invalid area alert id");
      }
      const data = await usersService.deleteAreaAlert(
        req.user!.id,
        parsedId.data,
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }
}

export const usersController = new UsersController();
