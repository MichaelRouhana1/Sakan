import { z } from "zod";
import {
  SCHEDULE_COLOR_TOKENS,
  SCHEDULE_MEETING_TYPES,
} from "../../db/schema/schedules.js";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const optionalIsoDate = z
  .string()
  .trim()
  .regex(ISO_DATE_RE, "Date must be YYYY-MM-DD")
  .refine((val) => {
    const [y, m, d] = val.split("-").map(Number);
    const dt = new Date(Date.UTC(y!, m! - 1, d!));
    return (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m! - 1 &&
      dt.getUTCDate() === d
    );
  }, "Invalid calendar date")
  .nullable()
  .optional();

const nullableTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => (s.length === 0 ? null : s))
    .nullable()
    .optional();

export const scheduleIdParamSchema = z.object({
  scheduleId: z.string().uuid("Invalid schedule ID"),
});

export const courseIdParamSchema = z.object({
  scheduleId: z.string().uuid("Invalid schedule ID"),
  courseId: z.string().uuid("Invalid course ID"),
});

export const createScheduleSchema = z
  .object({
    termCode: z
      .string()
      .trim()
      .min(2, "Term code is required")
      .max(32)
      .regex(/^[a-z0-9-]+$/i, "Term code may only use letters, numbers, and hyphens")
      .transform((v) => v.toLowerCase()),
    label: z.string().trim().min(1, "Semester label is required").max(64),
    startsOn: optionalIsoDate,
    endsOn: optionalIsoDate,
    institutionId: z.string().uuid().nullable().optional(),
    setActive: z.boolean().optional().default(true),
  })
  .strict()
  .refine(
    (data) =>
      !data.startsOn || !data.endsOn || data.endsOn >= data.startsOn,
    {
      message: "End date must be on or after start date",
      path: ["endsOn"],
    },
  );

export const updateScheduleSchema = z
  .object({
    label: z.string().trim().min(1).max(64).optional(),
    startsOn: optionalIsoDate,
    endsOn: optionalIsoDate,
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.label !== undefined ||
      data.startsOn !== undefined ||
      data.endsOn !== undefined ||
      data.isActive !== undefined,
    { message: "Provide at least one field to update" },
  )
  .refine(
    (data) =>
      !data.startsOn || !data.endsOn || data.endsOn >= data.startsOn,
    {
      message: "End date must be on or after start date",
      path: ["endsOn"],
    },
  );

export const meetingInputSchema = z
  .object({
    dayOfWeek: z.number().int().min(1, "Day must be Mon (1) to Sat (6)").max(6),
    startMinute: z.number().int().min(0).max(1439),
    endMinute: z.number().int().min(1).max(1440),
    room: nullableTrimmed(120),
    meetingType: z.enum(SCHEDULE_MEETING_TYPES).optional().default("lecture"),
  })
  .strict()
  .refine((m) => m.endMinute > m.startMinute, {
    message: "End time must be after start time",
    path: ["endMinute"],
  });

export const createCourseSchema = z
  .object({
    code: z.string().trim().min(1, "Course code is required").max(32),
    name: z.string().trim().min(1, "Course name is required").max(160),
    section: nullableTrimmed(32),
    instructor: nullableTrimmed(120),
    room: nullableTrimmed(120),
    credits: z.number().int().min(0).max(12).nullable().optional(),
    colorToken: z.enum(SCHEDULE_COLOR_TOKENS).optional(),
    meetings: z
      .array(meetingInputSchema)
      .min(1, "Add at least one weekly meeting time")
      .max(18, "At most 18 meeting times per course"),
  })
  .strict();

export const updateCourseSchema = z
  .object({
    code: z.string().trim().min(1).max(32).optional(),
    name: z.string().trim().min(1).max(160).optional(),
    section: nullableTrimmed(32),
    instructor: nullableTrimmed(120),
    room: nullableTrimmed(120),
    credits: z.number().int().min(0).max(12).nullable().optional(),
    colorToken: z.enum(SCHEDULE_COLOR_TOKENS).optional(),
    meetings: z
      .array(meetingInputSchema)
      .min(1, "Keep at least one weekly meeting time")
      .max(18, "At most 18 meeting times per course")
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.code !== undefined ||
      data.name !== undefined ||
      data.section !== undefined ||
      data.instructor !== undefined ||
      data.room !== undefined ||
      data.credits !== undefined ||
      data.colorToken !== undefined ||
      data.meetings !== undefined,
    { message: "Provide at least one field to update" },
  );

export type CreateScheduleInput = z.infer<typeof createScheduleSchema>;
export type UpdateScheduleInput = z.infer<typeof updateScheduleSchema>;
export type MeetingInput = z.infer<typeof meetingInputSchema>;
export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
