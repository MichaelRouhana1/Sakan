import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { notificationDeliveryStatusEnum } from "./enums.js";
import { listings } from "./listings.js";
import { users } from "./users.js";

export const STUDENT_NOTIFICATION_EVENT_KINDS = [
  "saved_price_drop",
  "saved_unavailable",
  "saved_reopened",
] as const;
export type StudentNotificationEventKind =
  (typeof STUDENT_NOTIFICATION_EVENT_KINDS)[number];

export const STUDENT_NOTIFICATION_DELIVERY_KINDS = [
  "saved_price_drop",
  "saved_unavailable",
  "saved_reopened",
  "saved_grouped",
  "campus_digest",
] as const;
export type StudentNotificationDeliveryKind =
  (typeof STUDENT_NOTIFICATION_DELIVERY_KINDS)[number];

export type StudentNotificationEventPayload = {
  oldRentUsd?: number | null;
  newRentUsd?: number | null;
  oldAvailability?: string | null;
  newAvailability?: string | null;
  oldStatus?: string | null;
  newStatus?: string | null;
  oldBedsAvailable?: number | null;
  newBedsAvailable?: number | null;
  unitType?: string | null;
  listingTitle?: string | null;
  listingArea?: string | null;
  posterId?: string | null;
  /** Captured prior to hard-delete (`deleteByOwner`) so savers still get notified. */
  recipientUserIds?: string[];
  deleted?: boolean;
};

/**
 * Transactional outbox for student saved-listing change events.
 * Each event carries an `eligible_after` debounce timestamp (default +15 min)
 * so the notifications job re-checks the live listing state before sending.
 */
export const studentNotificationEvents = pgTable(
  "student_notification_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    listingId: uuid("listing_id").references(() => listings.id, {
      onDelete: "set null",
    }),
    listingIdSnapshot: uuid("listing_id_snapshot").notNull(),
    kind: varchar("kind", { length: 40 })
      .$type<StudentNotificationEventKind>()
      .notNull(),
    payload: jsonb("payload")
      .$type<StudentNotificationEventPayload>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    eligibleAfter: timestamp("eligible_after", { withTimezone: true }).notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("student_notif_events_pending_idx")
      .on(table.eligibleAfter)
      .where(sql`${table.processedAt} IS NULL`),
    index("student_notif_events_listing_idx").on(
      table.listingIdSnapshot,
      table.kind,
      table.createdAt,
    ),
    check(
      "student_notif_events_kind_chk",
      sql`${table.kind} IN ('saved_price_drop', 'saved_unavailable', 'saved_reopened')`,
    ),
  ],
);

/**
 * Delivery ledger, dedupe table, and receipt tracker for student push notifications.
 * Kept separate from host `notification_deliveries` so existing expiry lifecycle stays untouched.
 */
export const studentNotificationDeliveries = pgTable(
  "student_notification_deliveries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 40 })
      .$type<StudentNotificationDeliveryKind>()
      .notNull(),
    entityId: uuid("entity_id"),
    logicalKey: varchar("logical_key", { length: 255 }).notNull(),
    dedupeKey: varchar("dedupe_key", { length: 512 }).notNull(),
    recipientToken: varchar("recipient_token", { length: 512 }).notNull(),
    status: notificationDeliveryStatusEnum("status")
      .notNull()
      .default("pending"),
    providerMessageId: varchar("provider_message_id", { length: 255 }),
    attempts: integer("attempts").notNull().default(0),
    lastError: varchar("last_error", { length: 2000 }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    receiptCheckedAt: timestamp("receipt_checked_at", { withTimezone: true }),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("student_notif_delivery_dedupe_uq").on(table.dedupeKey),
    index("student_notif_delivery_user_sent_idx").on(table.userId, table.sentAt),
    index("student_notif_delivery_retry_idx").on(
      table.status,
      table.nextAttemptAt,
    ),
    check(
      "student_notif_delivery_kind_chk",
      sql`${table.kind} IN ('saved_price_drop', 'saved_unavailable', 'saved_reopened', 'saved_grouped', 'campus_digest')`,
    ),
  ],
);
