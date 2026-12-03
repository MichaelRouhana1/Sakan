import { NotFoundError } from "../../lib/errors.js";
import { computeScheduleClashes, type ScheduleClash } from "./schedules.clash.js";
import {
  schedulesRepository,
  type CourseWithMeetingsRow,
  type ScheduleWithCoursesRow,
} from "./schedules.repository.js";
import type {
  CreateCourseInput,
  CreateScheduleInput,
  UpdateCourseInput,
  UpdateScheduleInput,
} from "./schedules.schemas.js";

export type ScheduleMeetingDto = {
  id: string;
  courseId: string;
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  room: string | null;
  meetingType: string;
};

export type ScheduleCourseDto = {
  id: string;
  scheduleId: string;
  catalogSectionId: string | null;
  source: string;
  code: string;
  name: string;
  section: string | null;
  instructor: string | null;
  room: string | null;
  credits: number | null;
  colorToken: string;
  createdAt: string;
  updatedAt: string;
  meetings: ScheduleMeetingDto[];
};

export type ScheduleSummaryDto = {
  id: string;
  institutionId: string | null;
  termCode: string;
  label: string;
  startsOn: string | null;
  endsOn: string | null;
  isActive: boolean;
  courseCount: number;
  totalCredits: number;
  clashCount: number;
  createdAt: string;
  updatedAt: string;
};

export type ScheduleDetailDto = ScheduleSummaryDto & {
  courses: ScheduleCourseDto[];
  clashes: ScheduleClash[];
};

function toCourseDto(row: CourseWithMeetingsRow): ScheduleCourseDto {
  return {
    id: row.id,
    scheduleId: row.scheduleId,
    catalogSectionId: row.catalogSectionId ?? null,
    source: row.source,
    code: row.code,
    name: row.name,
    section: row.section ?? null,
    instructor: row.instructor ?? null,
    room: row.room ?? null,
    credits: row.credits ?? null,
    colorToken: row.colorToken,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    meetings: row.meetings
      .slice()
      .sort(
        (a, b) => a.dayOfWeek - b.dayOfWeek || a.startMinute - b.startMinute,
      )
      .map((m) => ({
        id: m.id,
        courseId: m.courseId,
        dayOfWeek: m.dayOfWeek,
        startMinute: m.startMinute,
        endMinute: m.endMinute,
        room: m.room ?? null,
        meetingType: m.meetingType,
      })),
  };
}

function toDetailDto(row: ScheduleWithCoursesRow): ScheduleDetailDto {
  const courses = row.courses.map(toCourseDto);
  const clashes = computeScheduleClashes(courses);
  const totalCredits = courses.reduce((sum, c) => sum + (c.credits ?? 0), 0);

  return {
    id: row.id,
    institutionId: row.institutionId ?? null,
    termCode: row.termCode,
    label: row.label,
    startsOn: row.startsOn ?? null,
    endsOn: row.endsOn ?? null,
    isActive: row.isActive,
    courseCount: courses.length,
    totalCredits,
    clashCount: clashes.length,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    courses,
    clashes,
  };
}

function toSummaryDto(detail: ScheduleDetailDto): ScheduleSummaryDto {
  const { courses: _courses, clashes: _clashes, ...summary } = detail;
  return summary;
}

export const schedulesService = {
  async listSchedules(userId: string): Promise<{
    schedules: ScheduleSummaryDto[];
    activeSchedule: ScheduleDetailDto | null;
  }> {
    const rows = await schedulesRepository.listForUser(userId);
    const details = rows.map(toDetailDto);
    const activeSchedule =
      details.find((d) => d.isActive) ?? details[0] ?? null;

    return {
      schedules: details.map(toSummaryDto),
      activeSchedule,
    };
  },

  async getSchedule(
    userId: string,
    scheduleId: string,
  ): Promise<ScheduleDetailDto> {
    const row = await schedulesRepository.findForUser(userId, scheduleId);
    if (!row) {
      throw new NotFoundError("Schedule not found");
    }
    return toDetailDto(row);
  },

  async createSchedule(
    userId: string,
    input: CreateScheduleInput,
  ): Promise<ScheduleDetailDto> {
    const created = await schedulesRepository.createSchedule(userId, input);
    const hydrated = await schedulesRepository.findForUser(userId, created.id);
    if (!hydrated) {
      throw new NotFoundError("Schedule not found");
    }
    return toDetailDto(hydrated);
  },

  async updateSchedule(
    userId: string,
    scheduleId: string,
    patch: UpdateScheduleInput,
  ): Promise<ScheduleDetailDto> {
    await schedulesRepository.updateSchedule(userId, scheduleId, patch);
    const hydrated = await schedulesRepository.findForUser(userId, scheduleId);
    if (!hydrated) {
      throw new NotFoundError("Schedule not found");
    }
    return toDetailDto(hydrated);
  },

  async deleteSchedule(
    userId: string,
    scheduleId: string,
  ): Promise<{ deletedId: string }> {
    await schedulesRepository.deleteSchedule(userId, scheduleId);
    return { deletedId: scheduleId };
  },

  async createCourse(
    userId: string,
    scheduleId: string,
    input: CreateCourseInput,
  ): Promise<{ course: ScheduleCourseDto; schedule: ScheduleDetailDto }> {
    const courseRow = await schedulesRepository.createCourse(
      userId,
      scheduleId,
      input,
    );
    const schedule = await this.getSchedule(userId, scheduleId);
    return {
      course: toCourseDto(courseRow),
      schedule,
    };
  },

  async updateCourse(
    userId: string,
    scheduleId: string,
    courseId: string,
    patch: UpdateCourseInput,
  ): Promise<{ course: ScheduleCourseDto; schedule: ScheduleDetailDto }> {
    const courseRow = await schedulesRepository.updateCourse(
      userId,
      scheduleId,
      courseId,
      patch,
    );
    const schedule = await this.getSchedule(userId, scheduleId);
    return {
      course: toCourseDto(courseRow),
      schedule,
    };
  },

  async deleteCourse(
    userId: string,
    scheduleId: string,
    courseId: string,
  ): Promise<{ deletedId: string; schedule: ScheduleDetailDto }> {
    await schedulesRepository.deleteCourse(userId, scheduleId, courseId);
    const schedule = await this.getSchedule(userId, scheduleId);
    return {
      deletedId: courseId,
      schedule,
    };
  },
};
