import { AppError, NotFoundError, ValidationError } from "../../lib/errors.js";
import { getClerkClient } from "../../lib/clerk.js";
import { MAX_AREA_ALERTS } from "../notifications/student-notification-rules.js";
import { universitiesRepository } from "../universities/universities.repository.js";
import { universitiesService } from "../universities/universities.service.js";
import { toPublicUser } from "./users.public.js";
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

export class UsersService {
  async withCampus<T extends { campusId?: string | null }>(user: T) {
    if (!user.campusId) return { ...user, campus: null };
    const campus = await universitiesRepository.findById(user.campusId);
    return { ...user, campus: campus?.active ? campus : null };
  }

  async getById(id: string) {
    const user = await usersRepository.findById(id);
    if (!user) {
      throw new AppError(404, "User not found", "NOT_FOUND");
    }
    return this.withCampus(toPublicUser(user));
  }

  async setCampus(userId: string, input: SetCampusInput) {
    const campus = await universitiesService.requireActiveCampus(input.campusId);
    const user = await usersRepository.setCampus(userId, campus.id);
    if (!user) {
      throw new AppError(404, "User not found", "NOT_FOUND");
    }
    return this.withCampus(toPublicUser(user));
  }

  async updateRole(userId: string, input: UpdateRoleInput) {
    const user = await usersRepository.updateRole(userId, input.role);
    if (!user) {
      throw new AppError(404, "User not found", "NOT_FOUND");
    }
    return this.withCampus(toPublicUser(user));
  }

  async setGender(userId: string, input: SetGenderInput) {
    const existing = await usersRepository.findById(userId);
    if (!existing) {
      throw new AppError(404, "User not found", "NOT_FOUND");
    }
    if (existing.gender && existing.gender !== input.gender) {
      throw new AppError(
        409,
        "Gender already set and cannot be changed",
        "GENDER_LOCKED",
      );
    }
    const user = await usersRepository.setGender(userId, input.gender);
    if (!user) {
      throw new AppError(404, "User not found", "NOT_FOUND");
    }
    return this.withCampus(toPublicUser(user));
  }

  async syncIdentityFromClerk(userId: string, clerkId: string) {
    const existing = await usersRepository.findById(userId);
    if (!existing) {
      throw new AppError(404, "User not found", "NOT_FOUND");
    }

    const clerkUser = await getClerkClient().users.getUser(clerkId);
    const primaryEmail =
      clerkUser.emailAddresses.find(
        (entry) => entry.id === clerkUser.primaryEmailAddressId,
      )?.emailAddress ?? null;
    const primaryPhone =
      clerkUser.phoneNumbers.find(
        (entry) => entry.id === clerkUser.primaryPhoneNumberId,
      )?.phoneNumber ?? null;

    let email = primaryEmail;
    if (email) {
      const taken = await usersRepository.findByEmail(email);
      if (taken && taken.id !== userId) email = existing.email;
    }

    let phone = primaryPhone;
    if (phone) {
      const taken = await usersRepository.findByPhone(phone);
      if (taken && taken.id !== userId) phone = existing.phone;
    }

    const user = await usersRepository.syncIdentity(userId, {
      firstName: clerkUser.firstName,
      lastName: clerkUser.lastName,
      email,
      phone,
    });
    if (!user) {
      throw new AppError(404, "User not found", "NOT_FOUND");
    }
    return this.withCampus(toPublicUser(user));
  }

  async notificationPreferences(userId: string) {
    const user = await usersRepository.findById(userId);
    if (!user) throw new AppError(404, "User not found", "NOT_FOUND");
    return {
      expiryPushEnabled: user.expiryPushEnabled,
      expiryEmailEnabled: user.expiryEmailEnabled,
      savedPriceDropPushEnabled: user.savedPriceDropPushEnabled,
      savedAvailabilityPushEnabled: user.savedAvailabilityPushEnabled,
      campusDigestPushEnabled: user.campusDigestPushEnabled,
      areaAlertsPushEnabled: user.areaAlertsPushEnabled,
    };
  }

  async updateNotificationPreferences(
    userId: string,
    input: NotificationPreferencesInput,
  ) {
    const updated = await usersRepository.updateNotificationPreferences(
      userId,
      input,
    );
    if (!updated) throw new AppError(404, "User not found", "NOT_FOUND");
    return updated;
  }

  async registerPushToken(userId: string, input: PushTokenInput) {
    return usersRepository.upsertPushToken(userId, input);
  }

  async removePushToken(userId: string, input: RemovePushTokenInput) {
    if ("all" in input) {
      await usersRepository.deactivateAllPushTokens(userId);
    } else {
      await usersRepository.deactivatePushToken(userId, input.token);
    }
    return { removed: true };
  }

  async listAreaAlerts(userId: string) {
    return usersRepository.listAreaAlerts(userId);
  }

  async addAreaAlert(userId: string, input: AddAreaAlertInput, now?: Date) {
    const location = await usersRepository.findSelectableAreaLocation(
      input.locationId,
    );
    if (!location) {
      throw new ValidationError(
        "Pick a valid town or neighborhood from the list.",
      );
    }
    const result = await usersRepository.addAreaAlert({
      userId,
      locationId: location.id,
      maxAreas: MAX_AREA_ALERTS,
      now,
    });
    if (result.status === "limit_exceeded") {
      throw new ValidationError(
        `You can save up to ${MAX_AREA_ALERTS} areas.`,
      );
    }
    return {
      created: result.status === "created",
      alert: {
        id: result.id,
        locationId: location.id,
        canonicalArea: location.canonicalArea,
        nameEn: location.nameEn,
        nameAr: location.nameAr,
        contextEn: location.contextEn,
        contextAr: location.contextAr,
        createdAt: result.createdAt.toISOString(),
      },
    };
  }

  async deleteAreaAlert(userId: string, alertId: string) {
    const deleted = await usersRepository.deleteAreaAlert(userId, alertId);
    if (!deleted) {
      throw new NotFoundError("Area alert not found");
    }
    return { deleted: true };
  }
}

export const usersService = new UsersService();
