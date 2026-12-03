import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { institutions } from "./institutions.js";
import { users } from "./users.js";

export const SCHEDULE_COURSE_SOURCES = ["manual", "catalog"] as const;
export type ScheduleCourseSource = (typeof SCHEDULE_COURSE_SOURCES)[number];

export const SCHEDULE_MEETING_TYPES = [
  "lecture",
  "lab",
  "tutorial",
  "other",
] as const;
export type ScheduleMeetingType = (typeof SCHEDULE_MEETING_TYPES)[number];

export const SCHEDULE_COLOR_TOKENS = [
  "rose",
  "cobalt",
  "sage",
  "amber",
  "plum",
  "teal",
  "slate",
  "terracotta",
] as const;
export type ScheduleColorToken = (typeof SCHEDULE_COLOR_TOKENS)[number];

/**
 * One semester schedule per student (1 schedule per `(user_id, term_code)` in v1).
 * Past (non-active) semesters stay readable as view-only until reactivated.
 */
export const studentSchedules = pgTable(
  "student_schedules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    institutionId: uuid("institution_id").references(() => institutions.id, {
      onDelete: "set null",
    }),
    termCode: varchar("term_code", { length: 32 }).notNull(),
    label: varchar("label", { length: 64 }).notNull(),
    startsOn: date("starts_on"),
    endsOn: date("ends_on"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("student_schedules_user_term_uidx").on(
      table.userId,
      table.termCode,
    ),
    uniqueIndex("student_schedules_user_active_uidx")
      .on(table.userId)
      .where(sql`${table.isActive} = true`),
    index("student_schedules_user_updated_idx").on(
      table.userId,
      table.updatedAt,
    ),
    check(
      "student_schedules_dates_order_chk",
      sql`${table.startsOn} IS NULL OR ${table.endsOn} IS NULL OR ${table.endsOn} >= ${table.startsOn}`,
    ),
  ],
);

/**
 * Courses inside a student's semester schedule.
 * `catalog_section_id` and `source` are v2 hooks for admin/university CSV
 * catalog imports so no table rewrite is needed when catalogs are added later.
 */
export const studentScheduleCourses = pgTable(
  "student_schedule_courses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    scheduleId: uuid("schedule_id")
      .notNull()
      .references(() => studentSchedules.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Nullable v2 link to a future `course_catalog_sections.id`. */
    catalogSectionId: uuid("catalog_section_id"),
    source: varchar("source", { length: 16 })
      .$type<ScheduleCourseSource>()
      .notNull()
      .default("manual"),
    code: varchar("code", { length: 32 }).notNull(),
    name: text("name").notNull(),
    section: varchar("section", { length: 32 }),
    instructor: varchar("instructor", { length: 120 }),
    room: varchar("room", { length: 120 }),
    credits: smallint("credits"),
    colorToken: varchar("color_token", { length: 24 })
      .$type<ScheduleColorToken>()
      .notNull()
      .default("rose"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("student_schedule_courses_schedule_idx").on(table.scheduleId),
    index("student_schedule_courses_user_idx").on(table.userId),
    index("student_schedule_courses_catalog_section_idx").on(
      table.catalogSectionId,
    ),
    check(
      "student_schedule_courses_source_chk",
      sql`${table.source} IN ('manual', 'catalog')`,
    ),
    check(
      "student_schedule_courses_credits_chk",
      sql`${table.credits} IS NULL OR (${table.credits} >= 0 AND ${table.credits} <= 12)`,
    ),
  ],
);

/**
 * Weekly recurring meeting slots per course (ISO weekday 1 = Mon .. 6 = Sat).
 * Supports multi-slot courses (e.g. Mon/Wed/Fri lecture + Tue lab in a different room).
 */
export const studentScheduleMeetings = pgTable(
  "student_schedule_meetings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => studentScheduleCourses.id, { onDelete: "cascade" }),
    dayOfWeek: smallint("day_of_week").notNull(),
    startMinute: smallint("start_minute").notNull(),
    endMinute: smallint("end_minute").notNull(),
    room: varchar("room", { length: 120 }),
    meetingType: varchar("meeting_type", { length: 24 })
      .$type<ScheduleMeetingType>()
      .notNull()
      .default("lecture"),
  },
  (table) => [
    index("student_schedule_meetings_course_idx").on(table.courseId),
    check(
      "student_schedule_meetings_day_chk",
      sql`${table.dayOfWeek} BETWEEN 1 AND 6`,
    ),
    check(
      "student_schedule_meetings_start_chk",
      sql`${table.startMinute} BETWEEN 0 AND 1439`,
    ),
    check(
      "student_schedule_meetings_end_chk",
      sql`${table.endMinute} BETWEEN 1 AND 1440 AND ${table.endMinute} > ${table.startMinute}`,
    ),
    check(
      "student_schedule_meetings_type_chk",
      sql`${table.meetingType} IN ('lecture', 'lab', 'tutorial', 'other')`,
    ),
  ],
);

export type StudentScheduleRow = typeof studentSchedules.$inferSelect;
export type StudentScheduleCourseRow =
  typeof studentScheduleCourses.$inferSelect;
export type StudentScheduleMeetingRow =
  typeof studentScheduleMeetings.$inferSelect;
