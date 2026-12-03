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

export const SCHEDULE_MEETING_TYPES = [
  "lecture",
  "lab",
  "tutorial",
  "other",
] as const;

export type ScheduleMeetingType = (typeof SCHEDULE_MEETING_TYPES)[number];

export type SemesterSeason = "fall" | "spring" | "summer";

export type ScheduleMeeting = {
  id: string;
  courseId: string;
  dayOfWeek: number; // 1 = Mon .. 6 = Sat
  startMinute: number;
  endMinute: number;
  room: string | null;
  meetingType: ScheduleMeetingType;
};

export type ScheduleCourse = {
  id: string;
  scheduleId: string;
  catalogSectionId: string | null;
  source: "manual" | "catalog";
  code: string;
  name: string;
  section: string | null;
  instructor: string | null;
  room: string | null;
  credits: number | null;
  colorToken: ScheduleColorToken;
  createdAt: string;
  updatedAt: string;
  meetings: ScheduleMeeting[];
};

export type ScheduleClash = {
  id: string;
  dayOfWeek: number;
  overlapStartMinute: number;
  overlapEndMinute: number;
  courseA: {
    id: string;
    code: string;
    name: string;
    meetingId: string;
    startMinute: number;
    endMinute: number;
  };
  courseB: {
    id: string;
    code: string;
    name: string;
    meetingId: string;
    startMinute: number;
    endMinute: number;
  };
};

export type ScheduleSummary = {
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

export type ScheduleDetail = ScheduleSummary & {
  courses: ScheduleCourse[];
  clashes: ScheduleClash[];
};

export type SchedulesListResponse = {
  schedules: ScheduleSummary[];
  activeSchedule: ScheduleDetail | null;
};

export type MeetingPayload = {
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  room?: string | null;
  meetingType?: ScheduleMeetingType;
};

export type CreateSchedulePayload = {
  termCode: string;
  label: string;
  startsOn?: string | null;
  endsOn?: string | null;
  institutionId?: string | null;
  setActive?: boolean;
};

export type UpdateSchedulePayload = {
  label?: string;
  startsOn?: string | null;
  endsOn?: string | null;
  isActive?: boolean;
};

export type CreateCoursePayload = {
  code: string;
  name: string;
  section?: string | null;
  instructor?: string | null;
  room?: string | null;
  credits?: number | null;
  colorToken?: ScheduleColorToken;
  meetings: MeetingPayload[];
};

export type UpdateCoursePayload = Partial<CreateCoursePayload>;
