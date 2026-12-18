import {
  boolean,
  date,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { userAccountStatusEnum, userGenderEnum, userRoleEnum } from "./enums.js";
import { universities } from "./universities.js";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  clerkId: varchar("clerk_id", { length: 255 }).unique(),
  /** Legacy; unused — auth is Clerk. Drop when safe (see TODO.md). */
  phone: varchar("phone", { length: 32 }).unique(),
  email: varchar("email", { length: 320 }).unique(),
  passwordHash: varchar("password_hash", { length: 255 }),
  firstName: varchar("first_name", { length: 80 }),
  lastName: varchar("last_name", { length: 80 }),
  dateOfBirth: date("date_of_birth"),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  role: userRoleEnum("role").notNull(),
  analyticsOptOut: boolean("analytics_opt_out").notNull().default(false),
  analyticsSignupPending: boolean("analytics_signup_pending").notNull().default(false),
  postCredits: integer("post_credits").notNull().default(0),
  boostCredits: integer("boost_credits").notNull().default(0),
  /** Version 1 stores hundredths of a promotion credit in boostCredits. */
  boostCreditUnitsVersion: integer("boost_credit_units_version").notNull().default(0),
  legacyBoostCreditUnitRate: integer("legacy_boost_credit_unit_rate"),
  freeCreditClaimed: boolean("free_credit_claimed").notNull().default(false),
  /** YYYY-MM key for free-slot publish count. */
  freeSlotPublishesMonthKey: varchar("free_slot_publishes_month_key", {
    length: 7,
  }),
  freeSlotPublishesMonth: integer("free_slot_publishes_month")
    .notNull()
    .default(0),
  expiryPushEnabled: boolean("expiry_push_enabled").notNull().default(true),
  expiryEmailEnabled: boolean("expiry_email_enabled").notNull().default(true),
  savedPriceDropPushEnabled: boolean("saved_price_drop_push_enabled")
    .notNull()
    .default(true),
  savedAvailabilityPushEnabled: boolean("saved_availability_push_enabled")
    .notNull()
    .default(true),
  campusDigestPushEnabled: boolean("campus_digest_push_enabled")
    .notNull()
    .default(true),
  areaAlertsPushEnabled: boolean("area_alerts_push_enabled")
    .notNull()
    .default(true),
  campusDigestLastSentAt: timestamp("campus_digest_last_sent_at", {
    withTimezone: true,
  }),
  /** Legacy phone-OTP field; unused. Drop when safe (see TODO.md). */
  phoneVerifiedAt: timestamp("phone_verified_at", { withTimezone: true }),
  gender: userGenderEnum("gender"),
  /** Student study campus, or poster “property near” campus. */
  campusId: uuid("campus_id").references(() => universities.id, {
    onDelete: "set null",
  }),
  accountStatus: userAccountStatusEnum("account_status")
    .notNull()
    .default("active"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
