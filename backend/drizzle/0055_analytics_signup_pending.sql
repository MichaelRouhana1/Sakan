ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "analytics_signup_pending" boolean DEFAULT false NOT NULL;
