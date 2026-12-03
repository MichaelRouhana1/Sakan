import {
  holidaysOn,
  toIsoDate,
  type NationalHoliday,
} from "@/constants/lebanonHolidays";
import {
  SCHEDULE_COLOR_TOKENS,
  type MeetingPayload,
  type ScheduleClash,
  type ScheduleColorToken,
  type ScheduleCourse,
  type ScheduleDetail,
  type ScheduleMeeting,
  type SemesterSeason,
} from "./scheduleTypes";

export type WeekdayDef = {
  day: number; // ISO 1 = Mon .. 6 = Sat
  short: string;
  pill: string;
  full: string;
};

export const WEEKDAYS_MON_SAT: readonly WeekdayDef[] = [
  { day: 1, short: "Mon", pill: "M", full: "Monday" },
  { day: 2, short: "Tue", pill: "Tu", full: "Tuesday" },
  { day: 3, short: "Wed", pill: "W", full: "Wednesday" },
  { day: 4, short: "Thu", pill: "Th", full: "Thursday" },
  { day: 5, short: "Fri", pill: "F", full: "Friday" },
  { day: 6, short: "Sat", pill: "Sa", full: "Saturday" },
] as const;

export function weekdayByIso(day: number): WeekdayDef {
  return WEEKDAYS_MON_SAT.find((d) => d.day === day) ?? WEEKDAYS_MON_SAT[0]!;
}

export type CourseColorStyle = {
  token: ScheduleColorToken;
  label: string;
  bg: string;
  border: string;
  ink: string;
  muted: string;
  dot: string;
};

/**
 * 8 accessible Studently-harmonized paper/ink tints (>= 7:1 primary ink contrast,
 * >= 4.5:1 muted ink contrast). Full 1px borders — never one-sided accent stripes.
 */
export const COURSE_COLOR_PALETTE: Record<ScheduleColorToken, CourseColorStyle> = {
  rose: {
    token: "rose",
    label: "Madder",
    bg: "#FDECEE",
    border: "#F3BCC2",
    ink: "#7A1620",
    muted: "#932833",
    dot: "#EA3F4A",
  },
  cobalt: {
    token: "cobalt",
    label: "Cobalt",
    bg: "#EBF2FE",
    border: "#B9D1FA",
    ink: "#163A75",
    muted: "#265093",
    dot: "#2F6FED",
  },
  sage: {
    token: "sage",
    label: "Sage",
    bg: "#EAF5EE",
    border: "#B5DFC4",
    ink: "#144D2E",
    muted: "#20643F",
    dot: "#1E874B",
  },
  amber: {
    token: "amber",
    label: "Amber",
    bg: "#FEF5E4",
    border: "#F2D091",
    ink: "#6F3F08",
    muted: "#874F0C",
    dot: "#D97706",
  },
  plum: {
    token: "plum",
    label: "Plum",
    bg: "#F4EEFC",
    border: "#D5BFF4",
    ink: "#4A2078",
    muted: "#623296",
    dot: "#7C3AED",
  },
  teal: {
    token: "teal",
    label: "Teal",
    bg: "#E8F6F6",
    border: "#AFDEDE",
    ink: "#114D52",
    muted: "#1A646B",
    dot: "#0D9488",
  },
  slate: {
    token: "slate",
    label: "Slate",
    bg: "#EEF1F6",
    border: "#C7D0DE",
    ink: "#263244",
    muted: "#425066",
    dot: "#475569",
  },
  terracotta: {
    token: "terracotta",
    label: "Clay",
    bg: "#FCEFE9",
    border: "#F1C5B0",
    ink: "#772E14",
    muted: "#8E3D1F",
    dot: "#D4592A",
  },
};

export function getCourseColor(token: string | null | undefined): CourseColorStyle {
  if (token && token in COURSE_COLOR_PALETTE) {
    return COURSE_COLOR_PALETTE[token as ScheduleColorToken];
  }
  return COURSE_COLOR_PALETTE.rose;
}

export function pickNextCourseColor(
  courses: readonly { colorToken: string }[],
): ScheduleColorToken {
  const counts = new Map<string, number>();
  for (const c of courses) {
    counts.set(c.colorToken, (counts.get(c.colorToken) ?? 0) + 1);
  }
  return (
    SCHEDULE_COLOR_TOKENS.slice().sort(
      (a, b) => (counts.get(a) ?? 0) - (counts.get(b) ?? 0),
    )[0] ?? "rose"
  );
}

/**
 * Editable default dates per Lebanese university semester convention:
 * - Fall: Sep 1 → Jan 31 (next calendar year)
 * - Spring: Feb 1 → Jun 15
 * - Summer: Jun 16 → Aug 31
 */
export function defaultSemesterDates(
  season: SemesterSeason,
  year: number,
): {
  termCode: string;
  label: string;
  startsOn: string;
  endsOn: string;
} {
  if (season === "fall") {
    return {
      termCode: `${year}-fall`,
      label: `Fall ${year}`,
      startsOn: `${year}-09-01`,
      endsOn: `${year + 1}-01-31`,
    };
  }
  if (season === "spring") {
    return {
      termCode: `${year}-spring`,
      label: `Spring ${year}`,
      startsOn: `${year}-02-01`,
      endsOn: `${year}-06-15`,
    };
  }
  return {
    termCode: `${year}-summer`,
    label: `Summer ${year}`,
    startsOn: `${year}-06-16`,
    endsOn: `${year}-08-31`,
  };
}

export function suggestDefaultSemester(now = new Date()): {
  season: SemesterSeason;
  year: number;
} {
  const month = now.getMonth() + 1; // 1..12
  const year = now.getFullYear();
  if (month === 1) return { season: "spring", year };
  if (month >= 2 && month <= 5) return { season: "spring", year };
  if (month >= 6 && month <= 8) return { season: "fall", year };
  return { season: "fall", year };
}

export function formatMinute12h(minute: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(minute)));
  const h24 = Math.floor(clamped / 60) % 24;
  const m = clamped % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function formatMinuteCompact(minute: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(minute)));
  const h24 = Math.floor(clamped / 60) % 24;
  const m = clamped % 60;
  const suffix = h24 >= 12 ? "pm" : "am";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return m === 0 ? `${h12}${suffix}` : `${h12}:${String(m).padStart(2, "0")}${suffix}`;
}

export function formatMinuteRange(startMinute: number, endMinute: number): string {
  return `${formatMinute12h(startMinute)} – ${formatMinute12h(endMinute)}`;
}

export function minuteToHHMM(minute: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(minute)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function hhmmToMinute(hhmm: string): number | null {
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

/** 15-minute time options from 07:00 to 22:00 for clean cross-platform pickers. */
export const TIME_PICKER_OPTIONS: readonly { label: string; value: number }[] =
  Array.from({ length: 61 }, (_, i) => {
    const minute = 7 * 60 + i * 15; // 420 (7:00 AM) .. 1320 (10:00 PM)
    return {
      value: minute,
      label: formatMinute12h(minute),
    };
  });

/**
 * Strict interval overlap: back-to-back classes (e.g. 10:00–10:50 and 10:50–11:40)
 * do NOT clash.
 */
export function meetingsOverlap(
  a: Pick<MeetingPayload, "dayOfWeek" | "startMinute" | "endMinute">,
  b: Pick<MeetingPayload, "dayOfWeek" | "startMinute" | "endMinute">,
): boolean {
  return (
    a.dayOfWeek === b.dayOfWeek &&
    a.startMinute < b.endMinute &&
    b.startMinute < a.endMinute
  );
}

export type DraftClashMatch = {
  existingCourseId: string;
  existingCode: string;
  existingName: string;
  dayOfWeek: number;
  existingStartMinute: number;
  existingEndMinute: number;
  overlapStartMinute: number;
  overlapEndMinute: number;
};

/**
 * Live clash check while the student edits a course in the Add/Edit drawer.
 */
export function findDraftClashes(
  draftMeetings: readonly Pick<MeetingPayload, "dayOfWeek" | "startMinute" | "endMinute">[],
  existingCourses: readonly ScheduleCourse[],
  excludeCourseId?: string | null,
): DraftClashMatch[] {
  const matches: DraftClashMatch[] = [];
  const seen = new Set<string>();

  for (const draft of draftMeetings) {
    if (draft.endMinute <= draft.startMinute) continue;
    for (const course of existingCourses) {
      if (excludeCourseId && course.id === excludeCourseId) continue;
      for (const m of course.meetings) {
        if (!meetingsOverlap(draft, m)) continue;
        const key = `${course.id}:${m.id}:${draft.dayOfWeek}:${draft.startMinute}:${draft.endMinute}`;
        if (seen.has(key)) continue;
        seen.add(key);
        matches.push({
          existingCourseId: course.id,
          existingCode: course.code,
          existingName: course.name,
          dayOfWeek: m.dayOfWeek,
          existingStartMinute: m.startMinute,
          existingEndMinute: m.endMinute,
          overlapStartMinute: Math.max(draft.startMinute, m.startMinute),
          overlapEndMinute: Math.min(draft.endMinute, m.endMinute),
        });
      }
    }
  }

  return matches.sort(
    (a, b) => a.dayOfWeek - b.dayOfWeek || a.overlapStartMinute - b.overlapStartMinute,
  );
}

export function computeScheduleClashes(
  courses: readonly ScheduleCourse[],
): ScheduleClash[] {
  const clashes: ScheduleClash[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < courses.length; i++) {
    const cA = courses[i]!;
    for (let j = i + 1; j < courses.length; j++) {
      const cB = courses[j]!;
      for (const mA of cA.meetings) {
        for (const mB of cB.meetings) {
          if (!meetingsOverlap(mA, mB)) continue;
          const pairKey =
            mA.id < mB.id ? `${mA.id}:${mB.id}` : `${mB.id}:${mA.id}`;
          if (seen.has(pairKey)) continue;
          seen.add(pairKey);
          clashes.push({
            id: pairKey,
            dayOfWeek: mA.dayOfWeek,
            overlapStartMinute: Math.max(mA.startMinute, mB.startMinute),
            overlapEndMinute: Math.min(mA.endMinute, mB.endMinute),
            courseA: {
              id: cA.id,
              code: cA.code,
              name: cA.name,
              meetingId: mA.id,
              startMinute: mA.startMinute,
              endMinute: mA.endMinute,
            },
            courseB: {
              id: cB.id,
              code: cB.code,
              name: cB.name,
              meetingId: mB.id,
              startMinute: mB.startMinute,
              endMinute: mB.endMinute,
            },
          });
        }
      }
    }
  }

  return clashes.sort(
    (a, b) => a.dayOfWeek - b.dayOfWeek || a.overlapStartMinute - b.overlapStartMinute,
  );
}

export type PlacedGridMeeting = {
  course: ScheduleCourse;
  meeting: ScheduleMeeting;
  column: number;
  columnCount: number;
  hasClash: boolean;
};

/**
 * Lay out meetings for a single weekday column: non-overlapping & back-to-back
 * blocks span 100% width; clashing blocks split cleanly side-by-side.
 */
export function layoutDayMeetings(
  courses: readonly ScheduleCourse[],
  dayOfWeek: number,
  clashes: readonly ScheduleClash[],
): PlacedGridMeeting[] {
  const clashingMeetingIds = new Set<string>();
  for (const clash of clashes) {
    if (clash.dayOfWeek === dayOfWeek) {
      clashingMeetingIds.add(clash.courseA.meetingId);
      clashingMeetingIds.add(clash.courseB.meetingId);
    }
  }

  const items: { course: ScheduleCourse; meeting: ScheduleMeeting }[] = [];
  for (const course of courses) {
    for (const meeting of course.meetings) {
      if (meeting.dayOfWeek === dayOfWeek) {
        items.push({ course, meeting });
      }
    }
  }

  items.sort(
    (a, b) =>
      a.meeting.startMinute - b.meeting.startMinute ||
      b.meeting.endMinute - a.meeting.endMinute ||
      a.course.code.localeCompare(b.course.code),
  );

  // Partition into connected overlap clusters
  const clusters: { course: ScheduleCourse; meeting: ScheduleMeeting }[][] = [];
  let currentCluster: { course: ScheduleCourse; meeting: ScheduleMeeting }[] = [];
  let clusterEnd = -1;

  for (const item of items) {
    if (currentCluster.length === 0 || item.meeting.startMinute < clusterEnd) {
      currentCluster.push(item);
      clusterEnd = Math.max(clusterEnd, item.meeting.endMinute);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterEnd = item.meeting.endMinute;
    }
  }
  if (currentCluster.length > 0) clusters.push(currentCluster);

  const placed: PlacedGridMeeting[] = [];
  for (const cluster of clusters) {
    const colEndTimes: number[] = [];
    const assigned: { item: (typeof cluster)[number]; col: number }[] = [];

    for (const item of cluster) {
      let col = colEndTimes.findIndex((end) => end <= item.meeting.startMinute);
      if (col === -1) {
        col = colEndTimes.length;
        colEndTimes.push(item.meeting.endMinute);
      } else {
        colEndTimes[col] = item.meeting.endMinute;
      }
      assigned.push({ item, col });
    }

    const totalCols = Math.max(1, colEndTimes.length);
    for (const { item, col } of assigned) {
      placed.push({
        course: item.course,
        meeting: item.meeting,
        column: col,
        columnCount: totalCols,
        hasClash: clashingMeetingIds.has(item.meeting.id),
      });
    }
  }

  return placed;
}

export type CalendarDayClass = {
  course: ScheduleCourse;
  meeting: ScheduleMeeting;
  room: string | null;
};

/**
 * Returns a student's classes falling on `isoDate` (`YYYY-MM-DD`).
 * Strictly respects `[schedule.startsOn, schedule.endsOn]` — never returns
 * classes outside the semester window or on Sunday.
 */
export function scheduleClassesOnDate(
  schedule: ScheduleDetail | null | undefined,
  isoDate: string,
): CalendarDayClass[] {
  if (!schedule || !schedule.isActive || schedule.courses.length === 0) {
    return [];
  }
  if (!schedule.startsOn || !schedule.endsOn) {
    return [];
  }
  if (isoDate < schedule.startsOn || isoDate > schedule.endsOn) {
    return [];
  }

  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return [];
  const jsDay = new Date(y, m - 1, d).getDay(); // 0=Sun, 1=Mon .. 6=Sat
  if (jsDay === 0) return [];

  const result: CalendarDayClass[] = [];
  for (const course of schedule.courses) {
    for (const meeting of course.meetings) {
      if (meeting.dayOfWeek === jsDay) {
        result.push({
          course,
          meeting,
          room: meeting.room ?? course.room ?? null,
        });
      }
    }
  }

  return result.sort(
    (a, b) =>
      a.meeting.startMinute - b.meeting.startMinute ||
      a.course.code.localeCompare(b.course.code),
  );
}

/** Exact approved holiday note copy (never asserts classes are cancelled). */
export function publicHolidayNote(holidayName: string): string {
  return `${holidayName} (public holiday). Check if your university is closed.`;
}

/** Find any Lebanese public holidays in the Mon–Sat week containing `referenceDate`. */
export function holidaysInMonSatWeek(
  referenceDate = new Date(),
): { iso: string; dayOfWeek: number; holiday: NationalHoliday }[] {
  const jsDay = referenceDate.getDay(); // 0..6
  const mondayOffset = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() + mondayOffset,
  );

  const hits: { iso: string; dayOfWeek: number; holiday: NationalHoliday }[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < 6; i++) {
    const dt = new Date(monday);
    dt.setDate(monday.getDate() + i);
    const iso = toIsoDate(dt);
    for (const h of holidaysOn(iso)) {
      const key = `${iso}:${h.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      hits.push({ iso, dayOfWeek: i + 1, holiday: h });
    }
  }
  return hits;
}

/**
 * Display label for non-lecture meeting types ("Lab", "Tutorial", "Other").
 * Lectures stay unlabeled (`null`).
 */
export function formatMeetingTypeLabel(
  meetingType: ScheduleMeeting["meetingType"] | null | undefined,
): string | null {
  if (!meetingType || meetingType === "lecture") return null;
  if (meetingType === "lab") return "Lab";
  if (meetingType === "tutorial") return "Tutorial";
  return "Other";
}

export function formatCourseMeetingsSummary(course: ScheduleCourse): string {
  if (course.meetings.length === 0) return "";
  // Group identical time windows across days (e.g. Mon, Wed · 9:30 AM – 10:45 AM)
  const groups = new Map<
    string,
    { days: number[]; start: number; end: number; type: ScheduleMeeting["meetingType"] }
  >();
  for (const m of course.meetings) {
    const key = `${m.startMinute}-${m.endMinute}-${m.meetingType}`;
    const existing = groups.get(key);
    if (existing) {
      if (!existing.days.includes(m.dayOfWeek)) existing.days.push(m.dayOfWeek);
    } else {
      groups.set(key, {
        days: [m.dayOfWeek],
        start: m.startMinute,
        end: m.endMinute,
        type: m.meetingType,
      });
    }
  }

  return Array.from(groups.values())
    .map((g) => {
      g.days.sort((a, b) => a - b);
      const dayText = g.days.map((d) => weekdayByIso(d).short).join(", ");
      const typeLabel = formatMeetingTypeLabel(g.type);
      const typeTag = typeLabel ? ` · ${typeLabel}` : "";
      return `${dayText} · ${formatMinuteCompact(g.start)}–${formatMinuteCompact(g.end)}${typeTag}`;
    })
    .join("  •  ");
}
