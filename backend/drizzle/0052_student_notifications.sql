ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "saved_price_drop_push_enabled" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "saved_availability_push_enabled" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "campus_digest_push_enabled" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "campus_digest_last_sent_at" timestamptz;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "student_notification_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "listing_id" uuid REFERENCES "listings"("id") ON DELETE SET NULL,
  "listing_id_snapshot" uuid NOT NULL,
  "kind" varchar(40) NOT NULL,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "eligible_after" timestamptz NOT NULL,
  "processed_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "student_notif_events_kind_chk" CHECK ("kind" IN ('saved_price_drop', 'saved_unavailable', 'saved_reopened'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "student_notif_events_pending_idx"
  ON "student_notification_events" ("eligible_after")
  WHERE "processed_at" IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "student_notif_events_listing_idx"
  ON "student_notification_events" ("listing_id_snapshot", "kind", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "student_notification_deliveries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "kind" varchar(40) NOT NULL,
  "entity_id" uuid,
  "logical_key" varchar(255) NOT NULL,
  "dedupe_key" varchar(512) NOT NULL,
  "recipient_token" varchar(512) NOT NULL,
  "status" "notification_delivery_status" DEFAULT 'pending' NOT NULL,
  "provider_message_id" varchar(255),
  "attempts" integer DEFAULT 0 NOT NULL,
  "last_error" varchar(2000),
  "sent_at" timestamptz,
  "receipt_checked_at" timestamptz,
  "next_attempt_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "student_notif_delivery_kind_chk" CHECK ("kind" IN ('saved_price_drop', 'saved_unavailable', 'saved_reopened', 'saved_grouped', 'campus_digest'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "student_notif_delivery_dedupe_uq"
  ON "student_notification_deliveries" ("dedupe_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "student_notif_delivery_user_sent_idx"
  ON "student_notification_deliveries" ("user_id", "sent_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "student_notif_delivery_retry_idx"
  ON "student_notification_deliveries" ("status", "next_attempt_at");
