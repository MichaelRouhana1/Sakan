import React, { useMemo } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Studently } from "@/constants/theme";
import type {
  ScheduleClash,
  ScheduleCourse,
} from "@/features/schedules/scheduleTypes";
import {
  WEEKDAYS_MON_SAT,
  formatMeetingTypeLabel,
  formatMinuteCompact,
  formatMinuteRange,
  getCourseColor,
  layoutDayMeetings,
} from "@/features/schedules/scheduleUtils";

type Props = {
  courses: readonly ScheduleCourse[];
  clashes: readonly ScheduleClash[];
  compact?: boolean;
  readOnly?: boolean;
  onSelectCourse?: (course: ScheduleCourse) => void;
};

type PressState = { pressed: boolean; hovered?: boolean };

const DEFAULT_START_HOUR = 8; // 8:00 AM
const DEFAULT_END_HOUR = 20; // 8:00 PM

export function ScheduleWeeklyGrid({
  courses,
  clashes,
  compact = false,
  readOnly = false,
  onSelectCourse,
}: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);

  const hourHeight = compact ? 54 : designSize(58);
  const gutterWidth = compact ? 30 : designSize(62);

  // Auto-expand hour bounds if any meeting starts before 8 AM or ends after 8 PM
  const { startHour, endHour, hours } = useMemo(() => {
    let minH = DEFAULT_START_HOUR;
    let maxH = DEFAULT_END_HOUR;
    for (const c of courses) {
      for (const m of c.meetings) {
        const sH = Math.floor(m.startMinute / 60);
        const eH = Math.ceil(m.endMinute / 60);
        if (sH < minH) minH = Math.max(6, sH);
        if (eH > maxH) maxH = Math.min(23, eH);
      }
    }
    const list: number[] = [];
    for (let h = minH; h < maxH; h++) list.push(h);
    return { startHour: minH, endHour: maxH, hours: list };
  }, [courses]);

  const totalMinutes = (endHour - startHour) * 60;
  const gridHeight = hours.length * hourHeight;

  const todayIsoWeekday = useMemo(() => {
    const js = new Date().getDay(); // 0=Sun..6=Sat
    return js === 0 ? -1 : js;
  }, []);

  const placedByDay = useMemo(() => {
    const map = new Map<number, ReturnType<typeof layoutDayMeetings>>();
    for (const wd of WEEKDAYS_MON_SAT) {
      map.set(wd.day, layoutDayMeetings(courses, wd.day, clashes));
    }
    return map;
  }, [courses, clashes]);

  return (
    <View
      testID={compact ? "schedule-week-grid-compact" : "schedule-week-grid"}
      style={[styles.card, compact && styles.cardCompact]}
    >
      {/* Weekday Header Row */}
      <View style={styles.headerRow}>
        <View style={[styles.gutterHead, { width: gutterWidth }]} />
        {WEEKDAYS_MON_SAT.map((wd, idx) => {
          const isToday = wd.day === todayIsoWeekday;
          const count = placedByDay.get(wd.day)?.length ?? 0;
          return (
            <View
              key={wd.day}
              style={[
                styles.dayHeadCell,
                idx < WEEKDAYS_MON_SAT.length - 1 && styles.dayHeadBorder,
                isToday && styles.dayHeadToday,
              ]}
            >
              <Text
                style={[
                  styles.dayHeadLabel,
                  compact && styles.dayHeadLabelCompact,
                  isToday && styles.dayHeadLabelToday,
                ]}
              >
                {compact ? wd.short.slice(0, 3) : wd.short}
              </Text>
              {!compact && count > 0 ? (
                <Text
                  style={[
                    styles.dayHeadCount,
                    isToday && styles.dayHeadCountToday,
                  ]}
                >
                  {count}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>

      {/* Hourly Grid Body */}
      <View style={[styles.bodyRow, { height: gridHeight }]}>
        {/* Time Labels Gutter */}
        <View style={[styles.gutterCol, { width: gutterWidth }]}>
          {hours.map((h, i) => (
            <View
              key={h}
              style={[
                styles.gutterHour,
                { height: hourHeight },
                i === 0 && styles.gutterHourFirst,
              ]}
            >
              <Text
                style={[
                  styles.gutterText,
                  compact && styles.gutterTextCompact,
                ]}
              >
                {compact
                  ? formatMinuteCompact(h * 60)
                  : `${h % 12 === 0 ? 12 : h % 12} ${h >= 12 ? "PM" : "AM"}`}
              </Text>
            </View>
          ))}
        </View>

        {/* Mon-Sat Columns */}
        <View style={styles.columnsWrap}>
          {/* Horizontal Hour Hairlines */}
          {hours.map((h, idx) => (
            <View
              key={`line-${h}`}
              pointerEvents="none"
              style={[
                styles.hourLine,
                { top: idx * hourHeight },
              ]}
            />
          ))}

          {WEEKDAYS_MON_SAT.map((wd, colIdx) => {
            const items = placedByDay.get(wd.day) ?? [];
            const isToday = wd.day === todayIsoWeekday;
            return (
              <View
                key={wd.day}
                testID={`grid-col-day-${wd.day}`}
                style={[
                  styles.dayCol,
                  colIdx < WEEKDAYS_MON_SAT.length - 1 && styles.dayColBorder,
                  isToday && styles.dayColToday,
                ]}
              >
                {items.map((placed) => {
                  const { course, meeting, column, columnCount, hasClash } =
                    placed;
                  const palette = getCourseColor(course.colorToken);
                  const topPx =
                    ((meeting.startMinute - startHour * 60) / totalMinutes) *
                    gridHeight;
                  const rawHeight =
                    ((meeting.endMinute - meeting.startMinute) / totalMinutes) *
                    gridHeight;
                  const heightPx = Math.max(compact ? 26 : 30, rawHeight - 2);
                  const widthPct = 100 / columnCount;
                  const leftPct = column * widthPct;
                  const room = meeting.room ?? course.room;
                  const showName = !compact && heightPx >= 46;
                  const showTime = !compact && heightPx >= 64;
                  const showRoom = !compact && heightPx >= 84 && Boolean(room);

                  const isCompactSplit = compact && columnCount > 1;
                  const isDesktopSplit = !compact && columnCount > 1;
                  const typeLabel = formatMeetingTypeLabel(meeting.meetingType);
                  const compactTypeLabel =
                    typeLabel === "Tutorial" && isCompactSplit ? "Tut" : typeLabel;
                  const compactCode = isCompactSplit
                    ? course.code.replace(/\s+/, "\n")
                    : course.code;

                  return (
                    <Pressable
                      key={`${course.id}-${meeting.id}`}
                      testID={`grid-block-${course.code.replace(/\s+/g, "-")}-d${wd.day}`}
                      onPress={() => onSelectCourse?.(course)}
                      accessibilityRole="button"
                      accessibilityLabel={`${course.code}${typeLabel ? ` ${typeLabel}` : ""} ${course.name}, ${wd.full} ${formatMinuteRange(meeting.startMinute, meeting.endMinute)}${room ? `, ${room}` : ""}${hasClash ? ", time clash" : ""}${readOnly ? ", read-only" : ""}`}
                      style={({ pressed, hovered }: PressState) => [
                        styles.block,
                        compact && styles.blockCompact,
                        {
                          top: topPx + 1,
                          height: heightPx,
                          left: `${leftPct}%` as unknown as number,
                          width: `${widthPct}%` as unknown as number,
                          paddingHorizontal: compact
                            ? 0.5
                            : columnCount > 1
                              ? 1.5
                              : 3,
                        },
                        (hovered || pressed) && styles.blockHoverWrap,
                      ]}
                    >
                      <View
                        style={[
                          styles.blockInner,
                          compact && styles.blockInnerCompact,
                          isCompactSplit && styles.blockInnerCompactSplit,
                          isDesktopSplit && styles.blockInnerDesktopSplit,
                          {
                            backgroundColor: palette.bg,
                            borderColor: hasClash ? "#B45309" : palette.border,
                            borderWidth: hasClash ? 1.5 : 1,
                          },
                        ]}
                      >
                        <View style={styles.blockTopRow}>
                          <Text
                            numberOfLines={compact || isDesktopSplit ? 2 : 1}
                            style={[
                              styles.blockCode,
                              compact && styles.blockCodeCompact,
                              isCompactSplit && styles.blockCodeCompactSplit,
                              isDesktopSplit && styles.blockCodeSplit,
                              { color: palette.ink },
                            ]}
                          >
                            {compactCode}
                            {!compact && typeLabel
                              ? ` · ${typeLabel}`
                              : !compact && course.section && columnCount === 1
                                ? ` · ${course.section}`
                                : ""}
                          </Text>
                          {hasClash && !isCompactSplit ? (
                            <View
                              testID={`grid-clash-badge-${course.code.replace(/\s+/g, "-")}`}
                              style={[
                                styles.clashPill,
                                (compact || columnCount > 1) && styles.clashPillCompact,
                              ]}
                            >
                              {compact || columnCount > 1 ? (
                                <Ionicons name="warning" size={9.5} color="#92400E" />
                              ) : (
                                <Text style={styles.clashPillText}>Clash</Text>
                              )}
                            </View>
                          ) : null}
                        </View>

                        {compact ? (
                          isCompactSplit ? (
                            <View style={styles.compactMetaRow}>
                              {compactTypeLabel ? (
                                <View
                                  testID={`grid-type-tag-${course.code.replace(/\s+/g, "-")}-d${wd.day}`}
                                  style={[
                                    styles.typeTagCompactSplit,
                                    { borderColor: palette.border },
                                  ]}
                                >
                                  <Text
                                    numberOfLines={1}
                                    style={[
                                      styles.typeTagCompactSplitText,
                                      { color: palette.ink },
                                    ]}
                                  >
                                    {compactTypeLabel}
                                  </Text>
                                </View>
                              ) : null}
                              {hasClash ? (
                                <View
                                  testID={`grid-clash-badge-${course.code.replace(/\s+/g, "-")}`}
                                  style={styles.compactSplitClashRow}
                                >
                                  <Ionicons name="warning" size={9} color="#92400E" />
                                </View>
                              ) : null}
                            </View>
                          ) : (
                            <>
                              {typeLabel ? (
                                <View
                                  testID={`grid-type-tag-${course.code.replace(/\s+/g, "-")}-d${wd.day}`}
                                  style={[
                                    styles.typeTagCompact,
                                    { borderColor: palette.border },
                                  ]}
                                >
                                  <Text
                                    numberOfLines={1}
                                    style={[
                                      styles.typeTagCompactText,
                                      { color: palette.ink },
                                    ]}
                                  >
                                    {typeLabel}
                                  </Text>
                                </View>
                              ) : null}
                              {heightPx >= (typeLabel ? 56 : 42) ? (
                                <Text
                                  numberOfLines={1}
                                  style={[
                                    styles.blockCompactTime,
                                    { color: palette.muted },
                                  ]}
                                >
                                  {formatMinuteCompact(meeting.startMinute)}
                                </Text>
                              ) : null}
                            </>
                          )
                        ) : (
                          <>
                            {showName ? (
                              <Text
                                numberOfLines={heightPx >= 90 ? 2 : 1}
                                style={[
                                  styles.blockName,
                                  { color: palette.ink },
                                ]}
                              >
                                {course.name}
                              </Text>
                            ) : null}
                            {showTime ? (
                              <Text
                                numberOfLines={1}
                                style={[
                                  styles.blockMeta,
                                  { color: palette.muted },
                                ]}
                              >
                                {formatMinuteCompact(meeting.startMinute)}–
                                {formatMinuteCompact(meeting.endMinute)}
                              </Text>
                            ) : null}
                            {showRoom ? (
                              <Text
                                numberOfLines={1}
                                style={[
                                  styles.blockRoom,
                                  { color: palette.muted },
                                ]}
                              >
                                {room}
                              </Text>
                            ) : null}
                          </>
                        )}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const webCursor = Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null;

const baseStyles = StyleSheet.create({
  card: {
    backgroundColor: Studently.color.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Studently.color.border,
    overflow: "hidden",
  },
  cardCompact: {
    borderRadius: 12,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "stretch",
    borderBottomWidth: 1,
    borderBottomColor: Studently.color.border,
    backgroundColor: "#FAFBFD",
  },
  gutterHead: {
    borderRightWidth: 1,
    borderRightColor: Studently.color.border,
  },
  dayHeadCell: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 11,
    paddingHorizontal: 4,
  },
  dayHeadBorder: {
    borderRightWidth: 1,
    borderRightColor: "#EEF0F4",
  },
  dayHeadToday: {
    backgroundColor: "#FDF2F3",
  },
  dayHeadLabel: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13,
    lineHeight: 17,
    color: Studently.color.ink,
    letterSpacing: -0.1,
  },
  dayHeadLabelCompact: {
    fontSize: 11,
    lineHeight: 14,
  },
  dayHeadLabelToday: {
    color: "#A81E29",
  },
  dayHeadCount: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 11,
    lineHeight: 14,
    color: Studently.color.inkMuted,
    backgroundColor: "#ECEFF4",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
    fontVariant: ["tabular-nums"],
  },
  dayHeadCountToday: {
    backgroundColor: "#FCE2E4",
    color: "#9F1D28",
  },
  bodyRow: {
    flexDirection: "row",
    alignItems: "stretch",
    position: "relative",
  },
  gutterCol: {
    borderRightWidth: 1,
    borderRightColor: Studently.color.border,
    backgroundColor: "#FAFBFD",
  },
  gutterHour: {
    justifyContent: "flex-start",
    alignItems: "flex-end",
    paddingRight: 5,
    paddingTop: 4,
  },
  gutterHourFirst: {
    paddingTop: 6,
  },
  gutterText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 11,
    lineHeight: 14,
    color: Studently.color.inkMuted,
    fontVariant: ["tabular-nums"],
  },
  gutterTextCompact: {
    fontSize: 8.5,
    lineHeight: 11,
    paddingRight: 0,
  },
  columnsWrap: {
    flex: 1,
    flexDirection: "row",
    position: "relative",
    minWidth: 0,
  },
  hourLine: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: "#F0F2F5",
  },
  dayCol: {
    flex: 1,
    minWidth: 0,
    position: "relative",
    height: "100%",
  },
  dayColBorder: {
    borderRightWidth: 1,
    borderRightColor: "#F0F2F5",
  },
  dayColToday: {
    backgroundColor: "rgba(234, 63, 74, 0.024)",
  },
  block: {
    position: "absolute",
    zIndex: 2,
    ...webCursor,
  },
  blockCompact: {
    paddingHorizontal: 1,
  },
  blockHoverWrap: {
    zIndex: 5,
    opacity: 0.94,
  },
  blockInner: {
    flex: 1,
    borderRadius: 9,
    paddingHorizontal: 7,
    paddingVertical: 5,
    overflow: "hidden",
    gap: 1.5,
  },
  blockInnerCompact: {
    borderRadius: 6,
    paddingHorizontal: 3,
    paddingVertical: 2.5,
    gap: 0.5,
  },
  blockInnerCompactSplit: {
    borderRadius: 5,
    paddingHorizontal: 1,
    paddingVertical: 1.5,
    gap: 1,
  },
  blockInnerDesktopSplit: {
    paddingHorizontal: 4.5,
    paddingVertical: 4,
  },
  blockTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 2,
  },
  blockCode: {
    flex: 1,
    minWidth: 0,
    fontFamily: Studently.type.bodyBold,
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: -0.15,
  },
  blockCodeSplit: {
    fontSize: 10.5,
    lineHeight: 13,
    letterSpacing: -0.25,
  },
  blockCodeCompact: {
    fontSize: 9,
    lineHeight: 11,
    letterSpacing: -0.3,
  },
  blockCodeCompactSplit: {
    fontSize: 6.6,
    lineHeight: 8.2,
    letterSpacing: -0.4,
  },
  compactMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 2,
  },
  typeTagCompact: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(255, 255, 255, 0.78)",
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 3.5,
    paddingVertical: 0.5,
    marginTop: 1,
  },
  typeTagCompactText: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 8,
    lineHeight: 10,
    letterSpacing: -0.1,
  },
  typeTagCompactSplit: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(255, 255, 255, 0.78)",
    borderWidth: 1,
    borderRadius: 3,
    paddingHorizontal: 2,
    paddingVertical: 0.5,
  },
  typeTagCompactSplitText: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 6.5,
    lineHeight: 8,
  },
  compactSplitClashRow: {
    alignSelf: "flex-start",
    backgroundColor: "#FEF3C7",
    borderRadius: 4,
    paddingHorizontal: 2,
    paddingVertical: 0.5,
  },
  clashPill: {
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "#D97706",
    borderRadius: 999,
    paddingHorizontal: 5,
    paddingVertical: 1,
    flexShrink: 0,
  },
  clashPillCompact: {
    paddingHorizontal: 2.5,
    paddingVertical: 1,
  },
  clashPillText: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 9.5,
    lineHeight: 12,
    color: "#92400E",
    letterSpacing: 0.1,
  },
  blockName: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 11.5,
    lineHeight: 14.5,
  },
  blockMeta: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 10.5,
    lineHeight: 13.5,
    fontVariant: ["tabular-nums"],
  },
  blockRoom: {
    fontFamily: Studently.type.body,
    fontSize: 10.5,
    lineHeight: 13.5,
  },
  blockCompactTime: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 8.5,
    lineHeight: 11,
    fontVariant: ["tabular-nums"],
  },
});
