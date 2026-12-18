import { z } from "zod";

export const analyticsPreferenceSchema = z.object({ analyticsOptOut: z.boolean() }).strict();

export const updateRoleSchema = z
  .object({
    role: z.enum(["renter", "poster"]),
  })
  .strict();

export const setGenderSchema = z
  .object({
    gender: z.enum(["male", "female"]),
  })
  .strict();

export const setCampusSchema = z
  .object({
    campusId: z.string().uuid("Select your campus"),
  })
  .strict();

export const syncIdentityBodySchema = z.preprocess(
  (value) => (value == null ? {} : value),
  z.object({}).strict(),
);

export const pushTokenSchema = z
  .object({
    token: z
      .string()
      .trim()
      .min(20)
      .max(512)
      .regex(/^Expo(nent)?PushToken\[[^\]]+\]$/, "Invalid Expo push token"),
    platform: z.enum(["ios", "android"]),
  })
  .strict();

export const removePushTokenSchema = z.union([
  z.object({ token: z.string().trim().min(20).max(512) }).strict(),
  z.object({ all: z.literal(true) }).strict(),
]);

export const notificationPreferencesSchema = z
  .object({
    expiryPushEnabled: z.boolean().optional(),
    expiryEmailEnabled: z.boolean().optional(),
    savedPriceDropPushEnabled: z.boolean().optional(),
    savedAvailabilityPushEnabled: z.boolean().optional(),
    campusDigestPushEnabled: z.boolean().optional(),
    areaAlertsPushEnabled: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "No preferences supplied");

export const addAreaAlertSchema = z
  .object({
    locationId: z.string().trim().min(1, "Select an area").max(128),
  })
  .strict();

export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
export type SetGenderInput = z.infer<typeof setGenderSchema>;
export type SetCampusInput = z.infer<typeof setCampusSchema>;
export type PushTokenInput = z.infer<typeof pushTokenSchema>;
export type RemovePushTokenInput = z.infer<typeof removePushTokenSchema>;
export type NotificationPreferencesInput = z.infer<
  typeof notificationPreferencesSchema
>;
export type AddAreaAlertInput = z.infer<typeof addAreaAlertSchema>;
