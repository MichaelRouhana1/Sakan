ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "analytics_opt_out" boolean DEFAULT false NOT NULL;
