ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "area_alerts_push_enabled" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "user_area_alerts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "location_id" text NOT NULL REFERENCES "search_locations"("id") ON DELETE CASCADE,
  "last_notified_at" timestamptz DEFAULT now() NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "user_area_alerts_user_loc_uq"
  ON "user_area_alerts" ("user_id", "location_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_area_alerts_user_idx"
  ON "user_area_alerts" ("user_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_area_alerts_location_idx"
  ON "user_area_alerts" ("location_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "student_notified_listings" (
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "listing_id" uuid NOT NULL REFERENCES "listings"("id") ON DELETE CASCADE,
  "source" varchar(24) NOT NULL,
  "notified_at" timestamptz DEFAULT now() NOT NULL,
  PRIMARY KEY ("user_id", "listing_id"),
  CONSTRAINT "student_notified_listings_source_chk" CHECK ("source" IN ('area_alert', 'campus_digest'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "student_notified_listings_notified_idx"
  ON "student_notified_listings" ("notified_at");
--> statement-breakpoint
ALTER TABLE "student_notification_deliveries"
  DROP CONSTRAINT IF EXISTS "student_notif_delivery_kind_chk";
--> statement-breakpoint
ALTER TABLE "student_notification_deliveries"
  ADD CONSTRAINT "student_notif_delivery_kind_chk"
  CHECK ("kind" IN ('saved_price_drop', 'saved_unavailable', 'saved_reopened', 'saved_grouped', 'campus_digest', 'area_new_listing'));
