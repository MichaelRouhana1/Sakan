import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { db } from "../../db/index.js";
import {
  SCHEDULE_COLOR_TOKENS,
  studentScheduleCourses,
  studentScheduleMeetings,
  studentSchedules,
  type ScheduleColorToken,
  type StudentScheduleCourseRow,
  type StudentScheduleMeetingRow,
  type StudentScheduleRow,
} from "../../db/schema/schedules.js";
import { AppError, NotFoundError, ValidationError } from "../../lib/errors.js";
import type {
  CreateCourseInput,
  CreateScheduleInput,
  UpdateCourseInput,
  UpdateScheduleInput,
} from "./schedules.schemas.js";

export type CourseWithMeetingsRow = StudentScheduleCourseRow & {
  meetings: StudentScheduleMeetingRow[];
};

export type ScheduleWithCoursesRow = StudentScheduleRow & {
  courses: CourseWithMeetingsRow[];
};

function isPgUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const record = err as { code?: string; cause?: { code?: string } };
  return record.code === "23505" || record.cause?.code === "23505";
}

function inactiveScheduleError(): AppError {
  return new AppError(
    409,
    "Past semesters are view-only. Make this your active semester before making changes.",
    "INACTIVE_SCHEDULE",
  );
}

async function attachCourses(
  schedules: StudentScheduleRow[],
): Promise<ScheduleWithCoursesRow[]> {
  if (schedules.length === 0) return [];
  const scheduleIds = schedules.map((s) => s.id);

  const courses = await db
    .select()
    .from(studentScheduleCourses)
    .where(inArray(studentScheduleCourses.scheduleId, scheduleIds))
    .orderBy(asc(studentScheduleCourses.createdAt), asc(studentScheduleCourses.code));

  const courseIds = courses.map((c) => c.id);
  const meetings =
    courseIds.length > 0
      ? await db
          .select()
          .from(studentScheduleMeetings)
          .where(inArray(studentScheduleMeetings.courseId, courseIds))
          .orderBy(
            asc(studentScheduleMeetings.dayOfWeek),
            asc(studentScheduleMeetings.startMinute),
          )
      : [];

  const meetingsByCourse = new Map<string, StudentScheduleMeetingRow[]>();
  for (const meeting of meetings) {
    const list = meetingsByCourse.get(meeting.courseId);
    if (list) list.push(meeting);
    else meetingsByCourse.set(meeting.courseId, [meeting]);
  }

  const coursesBySchedule = new Map<string, CourseWithMeetingsRow[]>();
  for (const course of courses) {
    const item: CourseWithMeetingsRow = {
      ...course,
      meetings: meetingsByCourse.get(course.id) ?? [],
    };
    const list = coursesBySchedule.get(course.scheduleId);
    if (list) list.push(item);
    else coursesBySchedule.set(course.scheduleId, [item]);
  }

  return schedules.map((schedule) => ({
    ...schedule,
    courses: coursesBySchedule.get(schedule.id) ?? [],
  }));
}

export const schedulesRepository = {
  async listForUser(userId: string): Promise<ScheduleWithCoursesRow[]> {
    const rows = await db
      .select()
      .from(studentSchedules)
      .where(eq(studentSchedules.userId, userId))
      .orderBy(
        desc(studentSchedules.isActive),
        desc(studentSchedules.startsOn),
        desc(studentSchedules.createdAt),
      );
    return attachCourses(rows);
  },

  async findForUser(
    userId: string,
    scheduleId: string,
  ): Promise<ScheduleWithCoursesRow | null> {
    const [row] = await db
      .select()
      .from(studentSchedules)
      .where(
        and(
          eq(studentSchedules.id, scheduleId),
          eq(studentSchedules.userId, userId),
        ),
      )
      .limit(1);
    if (!row) return null;
    const [hydrated] = await attachCourses([row]);
    return hydrated ?? null;
  },

  async createSchedule(
    userId: string,
    input: CreateScheduleInput,
  ): Promise<StudentScheduleRow> {
    try {
      return await db.transaction(async (tx) => {
        const shouldActivate = input.setActive !== false;

        if (shouldActivate) {
          await tx
            .update(studentSchedules)
            .set({ isActive: false, updatedAt: new Date() })
            .where(
              and(
                eq(studentSchedules.userId, userId),
                eq(studentSchedules.isActive, true),
              ),
            );
        }

        const [created] = await tx
          .insert(studentSchedules)
          .values({
            userId,
            institutionId: input.institutionId ?? null,
            termCode: input.termCode,
            label: input.label,
            startsOn: input.startsOn ?? null,
            endsOn: input.endsOn ?? null,
            isActive: shouldActivate,
          })
          .returning();

        if (!created) {
          throw new AppError(500, "Failed to create schedule", "INTERNAL_ERROR");
        }
        return created;
      });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new AppError(
          409,
          "You already have a schedule for this semester.",
          "DUPLICATE_TERM",
        );
      }
      throw err;
    }
  },

  async updateSchedule(
    userId: string,
    scheduleId: string,
    patch: UpdateScheduleInput,
  ): Promise<StudentScheduleRow> {
    return db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(studentSchedules)
        .where(
          and(
            eq(studentSchedules.id, scheduleId),
            eq(studentSchedules.userId, userId),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new NotFoundError("Schedule not found");
      }

      // Past (non-active) semesters are view-only unless the request activates them.
      if (!existing.isActive && patch.isActive !== true) {
        throw inactiveScheduleError();
      }

      const nextStartsOn =
        patch.startsOn !== undefined ? patch.startsOn : existing.startsOn;
      const nextEndsOn =
        patch.endsOn !== undefined ? patch.endsOn : existing.endsOn;
      if (nextStartsOn && nextEndsOn && nextEndsOn < nextStartsOn) {
        throw new ValidationError("End date must be on or after start date");
      }

      // Atomic active-semester switch inside this single transaction so the
      // partial unique index (user_id) WHERE is_active = true never fails mid-switch.
      if (patch.isActive === true && !existing.isActive) {
        await tx
          .update(studentSchedules)
          .set({ isActive: false, updatedAt: new Date() })
          .where(
            and(
              eq(studentSchedules.userId, userId),
              eq(studentSchedules.isActive, true),
              ne(studentSchedules.id, scheduleId),
            ),
          );
      }

      const [updated] = await tx
        .update(studentSchedules)
        .set({
          ...(patch.label !== undefined ? { label: patch.label } : {}),
          ...(patch.startsOn !== undefined ? { startsOn: patch.startsOn } : {}),
          ...(patch.endsOn !== undefined ? { endsOn: patch.endsOn } : {}),
          ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(studentSchedules.id, scheduleId),
            eq(studentSchedules.userId, userId),
          ),
        )
        .returning();

      if (!updated) {
        throw new NotFoundError("Schedule not found");
      }
      return updated;
    });
  },

  async deleteSchedule(userId: string, scheduleId: string): Promise<void> {
    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(studentSchedules)
        .where(
          and(
            eq(studentSchedules.id, scheduleId),
            eq(studentSchedules.userId, userId),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new NotFoundError("Schedule not found");
      }

      if (!existing.isActive) {
        throw inactiveScheduleError();
      }

      await tx
        .delete(studentSchedules)
        .where(
          and(
            eq(studentSchedules.id, scheduleId),
            eq(studentSchedules.userId, userId),
          ),
        );

      // Promote newest remaining semester so the student always has an active one if any remain.
      const [nextCandidate] = await tx
        .select({ id: studentSchedules.id })
        .from(studentSchedules)
        .where(eq(studentSchedules.userId, userId))
        .orderBy(desc(studentSchedules.startsOn), desc(studentSchedules.createdAt))
        .limit(1);

      if (nextCandidate) {
        await tx
          .update(studentSchedules)
          .set({ isActive: true, updatedAt: new Date() })
          .where(eq(studentSchedules.id, nextCandidate.id));
      }
    });
  },

  async createCourse(
    userId: string,
    scheduleId: string,
    input: CreateCourseInput,
  ): Promise<CourseWithMeetingsRow> {
    return db.transaction(async (tx) => {
      const [schedule] = await tx
        .select()
        .from(studentSchedules)
        .where(
          and(
            eq(studentSchedules.id, scheduleId),
            eq(studentSchedules.userId, userId),
          ),
        )
        .limit(1);

      if (!schedule) {
        throw new NotFoundError("Schedule not found");
      }
      if (!schedule.isActive) {
        throw inactiveScheduleError();
      }

      let colorToken: ScheduleColorToken | undefined = input.colorToken;
      if (!colorToken) {
        const existingCourses = await tx
          .select({ colorToken: studentScheduleCourses.colorToken })
          .from(studentScheduleCourses)
          .where(eq(studentScheduleCourses.scheduleId, scheduleId));
        const usedCounts = new Map<string, number>();
        for (const c of existingCourses) {
          usedCounts.set(c.colorToken, (usedCounts.get(c.colorToken) ?? 0) + 1);
        }
        colorToken =
          SCHEDULE_COLOR_TOKENS.slice().sort(
            (a, b) => (usedCounts.get(a) ?? 0) - (usedCounts.get(b) ?? 0),
          )[0] ?? "rose";
      }

      const [course] = await tx
        .insert(studentScheduleCourses)
        .values({
          scheduleId,
          userId,
          catalogSectionId: null,
          source: "manual",
          code: input.code,
          name: input.name,
          section: input.section ?? null,
          instructor: input.instructor ?? null,
          room: input.room ?? null,
          credits: input.credits ?? null,
          colorToken,
        })
        .returning();

      if (!course) {
        throw new AppError(500, "Failed to create course", "INTERNAL_ERROR");
      }

      const meetings = await tx
        .insert(studentScheduleMeetings)
        .values(
          input.meetings.map((m) => ({
            courseId: course.id,
            dayOfWeek: m.dayOfWeek,
            startMinute: m.startMinute,
            endMinute: m.endMinute,
            room: m.room ?? null,
            meetingType: m.meetingType ?? "lecture",
          })),
        )
        .returning();

      await tx
        .update(studentSchedules)
        .set({ updatedAt: new Date() })
        .where(eq(studentSchedules.id, scheduleId));

      return { ...course, meetings };
    });
  },

  async updateCourse(
    userId: string,
    scheduleId: string,
    courseId: string,
    patch: UpdateCourseInput,
  ): Promise<CourseWithMeetingsRow> {
    return db.transaction(async (tx) => {
      const [schedule] = await tx
        .select()
        .from(studentSchedules)
        .where(
          and(
            eq(studentSchedules.id, scheduleId),
            eq(studentSchedules.userId, userId),
          ),
        )
        .limit(1);

      if (!schedule) {
        throw new NotFoundError("Schedule not found");
      }
      if (!schedule.isActive) {
        throw inactiveScheduleError();
      }

      const [existing] = await tx
        .select()
        .from(studentScheduleCourses)
        .where(
          and(
            eq(studentScheduleCourses.id, courseId),
            eq(studentScheduleCourses.scheduleId, scheduleId),
            eq(studentScheduleCourses.userId, userId),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new NotFoundError("Course not found");
      }

      const [updated] = await tx
        .update(studentScheduleCourses)
        .set({
          ...(patch.code !== undefined ? { code: patch.code } : {}),
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.section !== undefined ? { section: patch.section } : {}),
          ...(patch.instructor !== undefined
            ? { instructor: patch.instructor }
            : {}),
          ...(patch.room !== undefined ? { room: patch.room } : {}),
          ...(patch.credits !== undefined ? { credits: patch.credits } : {}),
          ...(patch.colorToken !== undefined
            ? { colorToken: patch.colorToken }
            : {}),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(studentScheduleCourses.id, courseId),
            eq(studentScheduleCourses.userId, userId),
          ),
        )
        .returning();

      if (!updated) {
        throw new NotFoundError("Course not found");
      }

      let meetings: StudentScheduleMeetingRow[];
      if (patch.meetings !== undefined) {
        await tx
          .delete(studentScheduleMeetings)
          .where(eq(studentScheduleMeetings.courseId, courseId));

        meetings = await tx
          .insert(studentScheduleMeetings)
          .values(
            patch.meetings.map((m) => ({
              courseId,
              dayOfWeek: m.dayOfWeek,
              startMinute: m.startMinute,
              endMinute: m.endMinute,
              room: m.room ?? null,
              meetingType: m.meetingType ?? "lecture",
            })),
          )
          .returning();
      } else {
        meetings = await tx
          .select()
          .from(studentScheduleMeetings)
          .where(eq(studentScheduleMeetings.courseId, courseId))
          .orderBy(
            asc(studentScheduleMeetings.dayOfWeek),
            asc(studentScheduleMeetings.startMinute),
          );
      }

      await tx
        .update(studentSchedules)
        .set({ updatedAt: new Date() })
        .where(eq(studentSchedules.id, scheduleId));

      return { ...updated, meetings };
    });
  },

  async deleteCourse(
    userId: string,
    scheduleId: string,
    courseId: string,
  ): Promise<void> {
    await db.transaction(async (tx) => {
      const [schedule] = await tx
        .select()
        .from(studentSchedules)
        .where(
          and(
            eq(studentSchedules.id, scheduleId),
            eq(studentSchedules.userId, userId),
          ),
        )
        .limit(1);

      if (!schedule) {
        throw new NotFoundError("Schedule not found");
      }
      if (!schedule.isActive) {
        throw inactiveScheduleError();
      }

      const deleted = await tx
        .delete(studentScheduleCourses)
        .where(
          and(
            eq(studentScheduleCourses.id, courseId),
            eq(studentScheduleCourses.scheduleId, scheduleId),
            eq(studentScheduleCourses.userId, userId),
          ),
        )
        .returning({ id: studentScheduleCourses.id });

      if (deleted.length === 0) {
        throw new NotFoundError("Course not found");
      }

      await tx
        .update(studentSchedules)
        .set({ updatedAt: new Date() })
        .where(eq(studentSchedules.id, scheduleId));
    });
  },
};
