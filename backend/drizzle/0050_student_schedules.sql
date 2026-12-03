CREATE TABLE student_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  institution_id uuid REFERENCES institutions(id) ON DELETE SET NULL,
  term_code varchar(32) NOT NULL,
  label varchar(64) NOT NULL,
  starts_on date,
  ends_on date,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_schedules_dates_order_chk CHECK (starts_on IS NULL OR ends_on IS NULL OR ends_on >= starts_on)
);
--> statement-breakpoint
CREATE UNIQUE INDEX student_schedules_user_term_uidx ON student_schedules (user_id, term_code);
--> statement-breakpoint
CREATE UNIQUE INDEX student_schedules_user_active_uidx ON student_schedules (user_id) WHERE is_active = true;
--> statement-breakpoint
CREATE INDEX student_schedules_user_updated_idx ON student_schedules (user_id, updated_at);
--> statement-breakpoint
CREATE TABLE student_schedule_courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id uuid NOT NULL REFERENCES student_schedules(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  catalog_section_id uuid,
  source varchar(16) NOT NULL DEFAULT 'manual',
  code varchar(32) NOT NULL,
  name text NOT NULL,
  section varchar(32),
  instructor varchar(120),
  room varchar(120),
  credits smallint,
  color_token varchar(24) NOT NULL DEFAULT 'rose',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_schedule_courses_source_chk CHECK (source IN ('manual', 'catalog')),
  CONSTRAINT student_schedule_courses_credits_chk CHECK (credits IS NULL OR (credits >= 0 AND credits <= 12))
);
--> statement-breakpoint
CREATE INDEX student_schedule_courses_schedule_idx ON student_schedule_courses (schedule_id);
--> statement-breakpoint
CREATE INDEX student_schedule_courses_user_idx ON student_schedule_courses (user_id);
--> statement-breakpoint
CREATE INDEX student_schedule_courses_catalog_section_idx ON student_schedule_courses (catalog_section_id);
--> statement-breakpoint
CREATE TABLE student_schedule_meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES student_schedule_courses(id) ON DELETE CASCADE,
  day_of_week smallint NOT NULL,
  start_minute smallint NOT NULL,
  end_minute smallint NOT NULL,
  room varchar(120),
  meeting_type varchar(24) NOT NULL DEFAULT 'lecture',
  CONSTRAINT student_schedule_meetings_day_chk CHECK (day_of_week BETWEEN 1 AND 6),
  CONSTRAINT student_schedule_meetings_start_chk CHECK (start_minute BETWEEN 0 AND 1439),
  CONSTRAINT student_schedule_meetings_end_chk CHECK (end_minute BETWEEN 1 AND 1440 AND end_minute > start_minute),
  CONSTRAINT student_schedule_meetings_type_chk CHECK (meeting_type IN ('lecture', 'lab', 'tutorial', 'other'))
);
--> statement-breakpoint
CREATE INDEX student_schedule_meetings_course_idx ON student_schedule_meetings (course_id);
