export type ClashMeetingLike = {
  id: string;
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  room?: string | null;
  meetingType?: string;
};

export type ClashCourseLike = {
  id: string;
  code: string;
  name: string;
  colorToken?: string;
  meetings: ClashMeetingLike[];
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

/**
 * Two meetings clash iff they share the same day of week and their intervals
 * strictly overlap. Back-to-back classes (e.g. 10:00–10:50 and 10:50–11:40)
 * do NOT clash.
 */
export function meetingsOverlap(
  a: Pick<ClashMeetingLike, "dayOfWeek" | "startMinute" | "endMinute">,
  b: Pick<ClashMeetingLike, "dayOfWeek" | "startMinute" | "endMinute">,
): boolean {
  return (
    a.dayOfWeek === b.dayOfWeek &&
    a.startMinute < b.endMinute &&
    b.startMinute < a.endMinute
  );
}

/**
 * Compute all pairwise clashes between distinct courses in a schedule,
 * ordered deterministically by weekday then overlap start time.
 */
export function computeScheduleClashes(
  courses: readonly ClashCourseLike[],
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

          const overlapStartMinute = Math.max(mA.startMinute, mB.startMinute);
          const overlapEndMinute = Math.min(mA.endMinute, mB.endMinute);

          clashes.push({
            id: pairKey,
            dayOfWeek: mA.dayOfWeek,
            overlapStartMinute,
            overlapEndMinute,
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

  clashes.sort(
    (a, b) =>
      a.dayOfWeek - b.dayOfWeek ||
      a.overlapStartMinute - b.overlapStartMinute ||
      a.courseA.code.localeCompare(b.courseA.code),
  );

  return clashes;
}
