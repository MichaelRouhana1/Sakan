import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import axios from "axios";
import { StudentlyAuthModal } from "@/components/auth/StudentlyAuthModal";
import { CourseFormDrawer } from "@/components/campus/schedule/CourseFormDrawer";
import { NewSemesterModal } from "@/components/campus/schedule/NewSemesterModal";
import { ScheduleWeeklyGrid } from "@/components/campus/schedule/ScheduleWeeklyGrid";
import { ConnectionErrorState } from "@/components/network/ConnectionErrorState";
import { MaintenanceReadOnlyNotice } from "@/components/network/MaintenanceNotice";
import {
  ContentFadeReveal,
  SkeletonBone,
} from "@/components/network/SkeletonPulse";
import { useDesktopDesign, useLayoutWidth } from "@/components/ui/DesktopDesign";
import { Studently } from "@/constants/theme";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { useNetwork } from "@/features/network/NetworkProvider";
import { useServiceStatus } from "@/features/network/ServiceStatusProvider";
import {
  combineFetchStatus,
  useConnectionLoadState,
} from "@/features/network/useConnectionLoadState";
import type {
  CreateCoursePayload,
  CreateSchedulePayload,
  ScheduleCourse,
} from "@/features/schedules/scheduleTypes";
import {
  WEEKDAYS_MON_SAT,
  defaultSemesterDates,
  formatCourseMeetingsSummary,
  formatMeetingTypeLabel,
  formatMinuteRange,
  getCourseColor,
  holidaysInMonSatWeek,
  publicHolidayNote,
  suggestDefaultSemester,
  weekdayByIso,
} from "@/features/schedules/scheduleUtils";
import {
  useCreateCourse,
  useCreateSchedule,
  useDeleteCourse,
  useScheduleDetail,
  useSchedules,
  useUpdateCourse,
  useUpdateSchedule,
} from "@/features/schedules/useSchedules";

type PressState = { pressed: boolean; hovered?: boolean };
type MobileViewMode = "day" | "week";

function extractApiError(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: string; message?: string } | undefined;
    if (typeof data?.message === "string" && data.message.trim()) {
      return data.message.trim();
    }
    if (typeof data?.error === "string" && data.error.trim()) {
      return data.error.trim();
    }
  }
  return fallback;
}

function formatDateRangeNice(startsOn: string | null, endsOn: string | null): string | null {
  if (!startsOn || !endsOn) return null;
  const parse = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    if (!y || !m || !d) return iso;
    return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };
  return `${parse(startsOn)} – ${parse(endsOn)}`;
}

function ScheduleSkeleton({ compact }: { compact: boolean }) {
  return (
    <View testID="schedule-skeleton" style={skelStyles.wrap}>
      <View style={skelStyles.headRow}>
        <View style={skelStyles.headLeft}>
          <SkeletonBone style={skelStyles.kicker} />
          <SkeletonBone style={skelStyles.title} />
          <SkeletonBone style={skelStyles.meta} />
        </View>
        <View style={skelStyles.headRight}>
          <SkeletonBone style={skelStyles.btn} />
          <SkeletonBone style={skelStyles.btnPrimary} />
        </View>
      </View>
      <View style={[skelStyles.main, compact && skelStyles.mainCompact]}>
        <SkeletonBone style={[skelStyles.grid, compact && skelStyles.gridCompact]} />
        {!compact ? <SkeletonBone style={skelStyles.side} /> : null}
      </View>
    </View>
  );
}

const skelStyles = StyleSheet.create({
  wrap: {
    gap: 18,
    width: "100%",
  },
  headRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "flex-end",
    gap: 12,
  },
  headLeft: {
    gap: 8,
  },
  headRight: {
    flexDirection: "row",
    gap: 10,
  },
  kicker: {
    width: 112,
    height: 12,
    borderRadius: 6,
  },
  title: {
    width: 220,
    height: 30,
    borderRadius: 8,
  },
  meta: {
    width: 180,
    height: 16,
    borderRadius: 6,
  },
  btn: {
    width: 132,
    height: 40,
    borderRadius: 10,
  },
  btnPrimary: {
    width: 124,
    height: 40,
    borderRadius: 10,
  },
  main: {
    flexDirection: "row",
    gap: 18,
  },
  mainCompact: {
    flexDirection: "column",
  },
  grid: {
    flex: 1,
    height: 460,
    borderRadius: 16,
  },
  gridCompact: {
    height: 340,
  },
  side: {
    width: 304,
    height: 460,
    borderRadius: 16,
  },
});

export function SchedulePage() {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const layoutWidth = useLayoutWidth();
  const compact = layoutWidth < 900;
  const router = useRouter();

  const { isSignedIn, isLoading: authLoading } = useAuthSession();
  const { isOffline, reportOfflineFailure } = useNetwork();
  const { isMaintenance } = useServiceStatus();

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [selectedScheduleId, setSelectedScheduleId] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [newSemesterOpen, setNewSemesterOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<ScheduleCourse | null>(null);
  const [readOnlyCourse, setReadOnlyCourse] = useState<ScheduleCourse | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [semesterModalError, setSemesterModalError] = useState<string | null>(null);
  const [courseDrawerError, setCourseDrawerError] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<MobileViewMode>("day");
  const [mobileDay, setMobileDay] = useState<number>(() => {
    const js = new Date().getDay();
    return js >= 1 && js <= 6 ? js : 1;
  });

  const schedulesQuery = useSchedules();
  const schedules = schedulesQuery.data?.schedules ?? [];
  const activeSchedule = schedulesQuery.data?.activeSchedule ?? null;

  // Keep selectedScheduleId valid when schedules list updates or user signs in
  useEffect(() => {
    if (!isSignedIn) {
      setSelectedScheduleId(null);
      return;
    }
    if (schedules.length === 0) {
      setSelectedScheduleId(null);
      return;
    }
    if (
      selectedScheduleId &&
      schedules.some((s) => s.id === selectedScheduleId)
    ) {
      return;
    }
    setSelectedScheduleId(activeSchedule?.id ?? schedules[0]?.id ?? null);
  }, [isSignedIn, schedules, activeSchedule?.id, selectedScheduleId]);

  const viewingActiveDirectly =
    Boolean(activeSchedule) &&
    (!selectedScheduleId || selectedScheduleId === activeSchedule?.id);

  const detailQuery = useScheduleDetail(
    !viewingActiveDirectly ? selectedScheduleId : null,
  );

  const displayedSchedule = viewingActiveDirectly
    ? activeSchedule
    : (detailQuery.data ?? null);

  const displayedSummary = displayedSchedule
    ? schedules.find((s) => s.id === displayedSchedule.id) ?? null
    : null;
  const displayedIsActive = displayedSummary
    ? displayedSummary.isActive
    : Boolean(displayedSchedule?.isActive);
  const isViewingPast = Boolean(displayedSchedule && !displayedIsActive);

  const createScheduleMut = useCreateSchedule();
  const updateScheduleMut = useUpdateSchedule();
  const createCourseMut = useCreateCourse();
  const updateCourseMut = useUpdateCourse();
  const deleteCourseMut = useDeleteCourse();

  const onRetry = useCallback(async () => {
    await schedulesQuery.refetch();
    if (!viewingActiveDirectly && selectedScheduleId) {
      await detailQuery.refetch();
    }
  }, [schedulesQuery, detailQuery, viewingActiveDirectly, selectedScheduleId]);

  const hasData = viewingActiveDirectly
    ? schedulesQuery.data !== undefined
    : schedulesQuery.data !== undefined &&
      (schedules.length === 0 || detailQuery.data !== undefined);

  const connection = useConnectionLoadState({
    enabled: isSignedIn,
    isLoading:
      schedulesQuery.isLoading ||
      (!viewingActiveDirectly && Boolean(selectedScheduleId) && detailQuery.isLoading),
    isError:
      schedulesQuery.isError ||
      (!viewingActiveDirectly && Boolean(selectedScheduleId) && detailQuery.isError),
    error: schedulesQuery.error ?? detailQuery.error,
    fetchStatus: combineFetchStatus(
      schedulesQuery.fetchStatus,
      !viewingActiveDirectly && selectedScheduleId ? detailQuery.fetchStatus : "idle",
    ),
    hasData,
    onRetry,
  });

  // Current-week Lebanese holiday notice (only if within displayed active semester window)
  const currentWeekHolidays = useMemo(() => {
    if (!displayedSchedule?.isActive) return [];
    const hits = holidaysInMonSatWeek(new Date());
    const { startsOn, endsOn } = displayedSchedule;
    if (!startsOn || !endsOn) return hits;
    return hits.filter((h) => h.iso >= startsOn && h.iso <= endsOn);
  }, [displayedSchedule]);

  const totalCredits = useMemo(() => {
    if (!displayedSchedule) return 0;
    return displayedSchedule.courses.reduce(
      (sum, c) => sum + (c.credits ?? 0),
      0,
    );
  }, [displayedSchedule]);

  const clashingCourseIds = useMemo(() => {
    const set = new Set<string>();
    for (const clash of displayedSchedule?.clashes ?? []) {
      set.add(clash.courseA.id);
      set.add(clash.courseB.id);
    }
    return set;
  }, [displayedSchedule?.clashes]);

  // Day-by-day items for Mobile Day view
  const mobileDayItems = useMemo(() => {
    if (!displayedSchedule) return [];
    const list: {
      course: ScheduleCourse;
      meeting: ScheduleCourse["meetings"][number];
      hasClash: boolean;
    }[] = [];
    const clashMeetingIds = new Set<string>();
    for (const c of displayedSchedule.clashes) {
      if (c.dayOfWeek === mobileDay) {
        clashMeetingIds.add(c.courseA.meetingId);
        clashMeetingIds.add(c.courseB.meetingId);
      }
    }
    for (const course of displayedSchedule.courses) {
      for (const meeting of course.meetings) {
        if (meeting.dayOfWeek === mobileDay) {
          list.push({
            course,
            meeting,
            hasClash: clashMeetingIds.has(meeting.id),
          });
        }
      }
    }
    return list.sort(
      (a, b) =>
        a.meeting.startMinute - b.meeting.startMinute ||
        a.course.code.localeCompare(b.course.code),
    );
  }, [displayedSchedule, mobileDay]);

  const mobileDayCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const c of displayedSchedule?.courses ?? []) {
      for (const m of c.meetings) {
        map.set(m.dayOfWeek, (map.get(m.dayOfWeek) ?? 0) + 1);
      }
    }
    return map;
  }, [displayedSchedule?.courses]);

  // Actions
  const handleStartFirstSemesterAndAdd = async () => {
    if (isMaintenance) return;
    if (isOffline) {
      reportOfflineFailure({ force: true, persistent: false, onRetry });
      return;
    }
    setActionError(null);
    if (displayedSchedule?.isActive) {
      setEditingCourse(null);
      setCourseDrawerError(null);
      setDrawerOpen(true);
      return;
    }
    const sug = suggestDefaultSemester();
    const defaults = defaultSemesterDates(sug.season, sug.year);
    try {
      const created = await createScheduleMut.mutateAsync({
        ...defaults,
        setActive: true,
      });
      setSelectedScheduleId(created.id);
      setEditingCourse(null);
      setCourseDrawerError(null);
      setDrawerOpen(true);
    } catch (err) {
      setActionError(extractApiError(err, "Couldn’t start your semester. Please try again."));
    }
  };

  const handleCreateSemester = async (payload: CreateSchedulePayload) => {
    if (isMaintenance) return;
    if (isOffline) {
      reportOfflineFailure({ force: true, persistent: false, onRetry });
      setSemesterModalError("You’re offline. Reconnect to create a new semester.");
      return;
    }
    setSemesterModalError(null);
    try {
      const created = await createScheduleMut.mutateAsync(payload);
      setSelectedScheduleId(created.id);
      setNewSemesterOpen(false);
      setDropdownOpen(false);
    } catch (err) {
      setSemesterModalError(
        extractApiError(err, "Couldn’t create this semester. Please try again."),
      );
    }
  };

  const handleActivateDisplayedSemester = async () => {
    if (!displayedSchedule || isMaintenance) return;
    if (isOffline) {
      reportOfflineFailure({ force: true, persistent: false, onRetry });
      return;
    }
    setActionError(null);
    try {
      const updated = await updateScheduleMut.mutateAsync({
        scheduleId: displayedSchedule.id,
        payload: { isActive: true },
      });
      setSelectedScheduleId(updated.id);
      setReadOnlyCourse(null);
    } catch (err) {
      setActionError(
        extractApiError(err, "Couldn’t switch active semester. Please try again."),
      );
    }
  };

  const handleSaveCourse = async (payload: CreateCoursePayload): Promise<boolean> => {
    if (!displayedSchedule || !displayedSchedule.isActive) return false;
    setCourseDrawerError(null);
    try {
      if (editingCourse) {
        await updateCourseMut.mutateAsync({
          scheduleId: displayedSchedule.id,
          courseId: editingCourse.id,
          payload,
        });
      } else {
        await createCourseMut.mutateAsync({
          scheduleId: displayedSchedule.id,
          payload,
        });
      }
      return true;
    } catch (err) {
      setCourseDrawerError(
        extractApiError(err, "Couldn’t save course changes. Your edits are still here."),
      );
      return false;
    }
  };

  const handleDeleteCourse = async (courseId: string): Promise<boolean> => {
    if (!displayedSchedule || !displayedSchedule.isActive) return false;
    setCourseDrawerError(null);
    try {
      await deleteCourseMut.mutateAsync({
        scheduleId: displayedSchedule.id,
        courseId,
      });
      return true;
    } catch (err) {
      setCourseDrawerError(
        extractApiError(err, "Couldn’t remove this course. Please try again."),
      );
      return false;
    }
  };

  const handleSelectCourse = (course: ScheduleCourse) => {
    if (isViewingPast) {
      setReadOnlyCourse((cur) => (cur?.id === course.id ? null : course));
      return;
    }
    setEditingCourse(course);
    setCourseDrawerError(null);
    setDrawerOpen(true);
  };

  // Signed-out screen
  if (!authLoading && !isSignedIn) {
    return (
      <View testID="schedule-signed-out" style={styles.signedOutWrap}>
        <View style={styles.signedOutCard}>
          <View style={styles.signedOutBadge}>
            <Ionicons name="time-outline" size={designSize(14)} color="#A81E29" />
            <Text style={styles.signedOutBadgeText}>Campus · Weekly class schedule</Text>
          </View>
          <Text style={styles.signedOutTitle}>Weekly class schedule</Text>
          <Text style={styles.signedOutBody}>
            Add your courses once to map out your Monday–Saturday week, catch time overlaps early, and see your classes right inside the Campus Calendar.
          </Text>

          <View style={styles.signedOutFeatures}>
            <View style={styles.signedOutFeat}>
              <Ionicons name="grid-outline" size={16} color="#A81E29" />
              <Text style={styles.signedOutFeatText}>
                Mon–Sat weekly class schedule tailored for Lebanese universities
              </Text>
            </View>
            <View style={styles.signedOutFeat}>
              <Ionicons name="warning-outline" size={16} color="#B45309" />
              <Text style={styles.signedOutFeatText}>
                Instant clash warnings when two classes overlap
              </Text>
            </View>
            <View style={styles.signedOutFeat}>
              <Ionicons name="calendar-outline" size={16} color="#A81E29" />
              <Text style={styles.signedOutFeatText}>
                Classes overlay directly onto your Academic Calendar dates
              </Text>
            </View>
          </View>

          <View style={styles.signedOutActions}>
            <Pressable
              testID="schedule-sign-in-btn"
              onPress={() => setAuthModalOpen(true)}
              accessibilityRole="button"
              style={({ pressed, hovered }: PressState) => [
                styles.primaryBtn,
                (hovered || pressed) && styles.primaryBtnHover,
              ]}
            >
              <Text style={styles.primaryBtnText}>Sign in to open your weekly class schedule</Text>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
            </Pressable>

            <Pressable
              onPress={() => router.push("/campus/calendar" as never)}
              accessibilityRole="link"
              style={({ pressed, hovered }: PressState) => [
                styles.secondaryBtn,
                (hovered || pressed) && styles.secondaryBtnHover,
              ]}
            >
              <Ionicons name="calendar-outline" size={15} color={Studently.color.ink} />
              <Text style={styles.secondaryBtnText}>Open Academic Calendar</Text>
            </Pressable>
          </View>
        </View>

        <StudentlyAuthModal
          visible={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          title="Sign in to save your weekly class schedule"
        />
      </View>
    );
  }

  // Loading / Offline / Error states
  if (authLoading || connection.phase === "skeleton") {
    return (
      <View style={styles.page}>
        <ScheduleSkeleton compact={compact} />
      </View>
    );
  }

  if (connection.phase === "offline_error" || connection.phase === "server_error") {
    return (
      <View style={styles.page}>
        <ConnectionErrorState
          variant={connection.phase === "offline_error" ? "offline" : "server_error"}
          onAction={connection.handleRetry}
        />
      </View>
    );
  }

  const dateRangeText = displayedSchedule
    ? formatDateRangeNice(displayedSchedule.startsOn, displayedSchedule.endsOn)
    : null;
  const suggestedTerm = suggestDefaultSemester();
  const suggestedDefaults = defaultSemesterDates(
    suggestedTerm.season,
    suggestedTerm.year,
  );

  return (
    <ContentFadeReveal style={styles.page}>
      <View testID="schedule-page" style={styles.pageInner}>
        {/* Header Bar */}
        <View style={[styles.headerRow, compact && styles.headerRowCompact]}>
          <View style={styles.headerLeft}>
            <View style={styles.kickerRow}>
              <View style={styles.kickerRule} />
              <Text style={styles.kicker}>Campus · Mon–Sat</Text>
            </View>

            <View style={styles.titleRow}>
              <Text accessibilityRole="header" style={[styles.title, compact && styles.titleCompact]}>
                Weekly class schedule
              </Text>

              {schedules.length > 0 && displayedSchedule ? (
                <View style={styles.semesterDropdownHost}>
                  <Pressable
                    testID="semester-selector-trigger"
                    onPress={() => setDropdownOpen((o) => !o)}
                    accessibilityRole="button"
                    accessibilityLabel={`Selected semester: ${displayedSchedule.label}`}
                    accessibilityState={{ expanded: dropdownOpen }}
                    style={({ pressed, hovered }: PressState) => [
                      styles.semesterPill,
                      (hovered || pressed) && styles.semesterPillHover,
                    ]}
                  >
                    <Text style={styles.semesterPillText}>
                      {displayedSchedule.label}
                    </Text>
                    <View
                      style={[
                        styles.statusChip,
                        displayedIsActive
                          ? styles.statusChipActive
                          : styles.statusChipPast,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusChipText,
                          displayedIsActive
                            ? styles.statusChipTextActive
                            : styles.statusChipTextPast,
                        ]}
                      >
                        {displayedIsActive ? "Active" : "Past"}
                      </Text>
                    </View>
                    <Ionicons
                      name={dropdownOpen ? "chevron-up" : "chevron-down"}
                      size={15}
                      color={Studently.color.inkMuted}
                    />
                  </Pressable>

                  {dropdownOpen ? (
                    <View
                      testID="semester-dropdown-menu"
                      style={styles.dropdownMenu}
                    >
                      {schedules.map((s) => {
                        const selected = s.id === displayedSchedule.id;
                        return (
                          <Pressable
                            key={s.id}
                            testID={`semester-option-${s.termCode}`}
                            onPress={() => {
                              setSelectedScheduleId(s.id);
                              setDropdownOpen(false);
                              setReadOnlyCourse(null);
                            }}
                            style={({ pressed, hovered }: PressState) => [
                              styles.dropdownItem,
                              selected && styles.dropdownItemSelected,
                              (hovered || pressed) && styles.dropdownItemHover,
                            ]}
                          >
                            <View style={styles.dropdownItemCopy}>
                              <Text style={styles.dropdownItemTitle}>{s.label}</Text>
                              <Text style={styles.dropdownItemMeta}>
                                {s.courseCount} {s.courseCount === 1 ? "course" : "courses"}
                                {s.startsOn && s.endsOn
                                  ? ` · ${s.startsOn} → ${s.endsOn}`
                                  : ""}
                              </Text>
                            </View>
                            <View
                              style={[
                                styles.statusChip,
                                s.isActive
                                  ? styles.statusChipActive
                                  : styles.statusChipPast,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.statusChipText,
                                  s.isActive
                                    ? styles.statusChipTextActive
                                    : styles.statusChipTextPast,
                                ]}
                              >
                                {s.isActive ? "Active" : "Past"}
                              </Text>
                            </View>
                          </Pressable>
                        );
                      })}
                      <View style={styles.dropdownDivider} />
                      <Pressable
                        testID="start-new-semester-btn"
                        disabled={isMaintenance}
                        onPress={() => {
                          setDropdownOpen(false);
                          setSemesterModalError(null);
                          setNewSemesterOpen(true);
                        }}
                        style={({ pressed, hovered }: PressState) => [
                          styles.dropdownAddBtn,
                          isMaintenance && styles.btnDisabled,
                          (hovered || pressed) && styles.dropdownItemHover,
                        ]}
                      >
                        <Ionicons
                          name="add-circle-outline"
                          size={16}
                          color={Studently.color.primary}
                        />
                        <Text style={styles.dropdownAddText}>Start new semester</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              ) : null}
            </View>

            {displayedSchedule ? (
              <Text style={styles.metaLine}>
                {displayedSchedule.courses.length}{" "}
                {displayedSchedule.courses.length === 1 ? "course" : "courses"}
                {totalCredits > 0 ? ` · ${totalCredits} credits` : ""}
                {dateRangeText ? ` · ${dateRangeText}` : ""}
              </Text>
            ) : null}
          </View>

          <View style={[styles.headerActions, compact && styles.headerActionsCompact]}>
            {displayedSchedule && displayedSchedule.clashes.length > 0 ? (
              <View testID="schedule-clash-summary" style={styles.clashCountPill}>
                <Ionicons name="warning-outline" size={15} color="#92400E" />
                <Text style={styles.clashCountText}>
                  {displayedSchedule.clashes.length}{" "}
                  {displayedSchedule.clashes.length === 1 ? "clash" : "clashes"}
                </Text>
              </View>
            ) : null}

            <Pressable
              testID="schedule-view-calendar-link"
              onPress={() => router.push("/campus/calendar" as never)}
              accessibilityRole="link"
              style={({ pressed, hovered }: PressState) => [
                styles.secondaryBtn,
                (hovered || pressed) && styles.secondaryBtnHover,
              ]}
            >
              <Ionicons name="calendar-outline" size={15} color={Studently.color.ink} />
              <Text style={styles.secondaryBtnText}>View in Calendar</Text>
            </Pressable>

            {!isViewingPast ? (
              <Pressable
                testID="schedule-add-course-btn"
                disabled={isMaintenance || createScheduleMut.isPending}
                onPress={handleStartFirstSemesterAndAdd}
                accessibilityRole="button"
                style={({ pressed, hovered }: PressState) => [
                  styles.primaryBtn,
                  (isMaintenance || createScheduleMut.isPending) &&
                    styles.btnDisabled,
                  (hovered || pressed) && styles.primaryBtnHover,
                ]}
              >
                {createScheduleMut.isPending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="add" size={17} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Add course</Text>
                  </>
                )}
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* Maintenance notice */}
        {isMaintenance ? <MaintenanceReadOnlyNotice /> : null}

        {/* Action error notice */}
        {actionError ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{actionError}</Text>
          </View>
        ) : null}

        {/* Past (non-active) semester view-only banner */}
        {isViewingPast && displayedSchedule ? (
          <View
            testID="schedule-past-banner"
            style={[styles.pastBanner, compact && styles.pastBannerCompact]}
          >
            <View style={styles.pastBannerCopy}>
              <View style={styles.pastBannerTitleRow}>
                <Ionicons name="lock-closed-outline" size={16} color="#334155" />
                <Text style={styles.pastBannerTitle}>
                  Viewing {displayedSchedule.label} (read-only)
                </Text>
              </View>
              <Text style={styles.pastBannerSub}>
                Past semesters stay view-only. Activate it if you want to edit courses or display it on the Campus Calendar.
              </Text>
            </View>
            <Pressable
              testID="activate-semester-btn"
              disabled={isMaintenance || updateScheduleMut.isPending}
              onPress={handleActivateDisplayedSemester}
              accessibilityRole="button"
              style={({ pressed, hovered }: PressState) => [
                styles.activateBtn,
                (isMaintenance || updateScheduleMut.isPending) &&
                  styles.btnDisabled,
                (hovered || pressed) && styles.activateBtnHover,
              ]}
            >
              {updateScheduleMut.isPending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.activateBtnText}>
                  Make this my active semester
                </Text>
              )}
            </Pressable>
          </View>
        ) : null}

        {/* Current-week Lebanese holiday notice */}
        {currentWeekHolidays.length > 0 ? (
          <View testID="schedule-week-holiday-note" style={styles.holidayNoteBox}>
            <Ionicons name="calendar-clear-outline" size={16} color="#334155" />
            <View style={styles.holidayNoteCopy}>
              {currentWeekHolidays.map((h) => (
                <Text key={`${h.iso}-${h.holiday.id}`} style={styles.holidayNoteText}>
                  {weekdayByIso(h.dayOfWeek).short}: {publicHolidayNote(h.holiday.title)}
                </Text>
              ))}
            </View>
          </View>
        ) : null}

        {/* Clash summary banner */}
        {displayedSchedule && displayedSchedule.clashes.length > 0 ? (
          <View testID="schedule-clash-banner" style={styles.clashBanner}>
            <View style={styles.clashBannerHead}>
              <Ionicons name="warning-outline" size={17} color="#92400E" />
              <Text style={styles.clashBannerTitle}>
                {displayedSchedule.clashes.length === 1
                  ? "1 time clash in this schedule"
                  : `${displayedSchedule.clashes.length} time clashes in this schedule`}
              </Text>
            </View>
            <View style={styles.clashBannerList}>
              {displayedSchedule.clashes.map((clash) => (
                <Text key={clash.id} style={styles.clashBannerItem}>
                  • {clash.courseA.code} overlaps {clash.courseB.code} on{" "}
                  {weekdayByIso(clash.dayOfWeek).short} (
                  {formatMinuteRange(
                    clash.overlapStartMinute,
                    clash.overlapEndMinute,
                  )}
                  )
                </Text>
              ))}
            </View>
          </View>
        ) : null}

        {/* Empty State (no semesters yet OR 0 courses in selected semester) */}
        {!displayedSchedule || displayedSchedule.courses.length === 0 ? (
          <View testID="schedule-empty-state" style={styles.emptyCard}>
            <View style={styles.emptyIconWell}>
              <Ionicons
                name="grid-outline"
                size={26}
                color={Studently.color.primary}
              />
            </View>
            <Text style={styles.emptyTitle}>
              {!displayedSchedule
                ? "No semester started yet"
                : isViewingPast
                  ? `No courses saved in ${displayedSchedule.label}`
                  : `Your ${displayedSchedule.label} weekly class schedule is empty`}
            </Text>
            <Text style={styles.emptyBody}>
              {!displayedSchedule
                ? `Start ${suggestedDefaults.label} (${suggestedDefaults.startsOn} to ${suggestedDefaults.endsOn}) to add your classes, see your week, and overlay them onto your Academic Calendar.`
                : isViewingPast
                  ? "This past semester is view-only. Make it your active semester to add or edit classes."
                  : "Add your courses with their weekly days, times, and rooms. Back-to-back classes sit cleanly together, and overlaps are flagged automatically."}
            </Text>

            <View style={styles.emptyActions}>
              {!isViewingPast ? (
                <Pressable
                  testID="empty-add-first-course-btn"
                  disabled={isMaintenance || createScheduleMut.isPending}
                  onPress={handleStartFirstSemesterAndAdd}
                  style={({ pressed, hovered }: PressState) => [
                    styles.primaryBtn,
                    (isMaintenance || createScheduleMut.isPending) &&
                      styles.btnDisabled,
                    (hovered || pressed) && styles.primaryBtnHover,
                  ]}
                >
                  <Ionicons name="add" size={17} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>
                    {!displayedSchedule
                      ? `Start ${suggestedDefaults.label} & add course`
                      : "Add your first course"}
                  </Text>
                </Pressable>
              ) : null}

              {!displayedSchedule ? (
                <Pressable
                  testID="empty-custom-semester-btn"
                  disabled={isMaintenance}
                  onPress={() => {
                    setSemesterModalError(null);
                    setNewSemesterOpen(true);
                  }}
                  style={({ pressed, hovered }: PressState) => [
                    styles.secondaryBtn,
                    isMaintenance && styles.btnDisabled,
                    (hovered || pressed) && styles.secondaryBtnHover,
                  ]}
                >
                  <Ionicons name="calendar-outline" size={15} color={Studently.color.ink} />
                  <Text style={styles.secondaryBtnText}>Choose semester & dates</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : compact ? (
          /* MOBILE VIEW (< 900px): Day / Week Switch */
          <View style={styles.mobileBody}>
            <View style={styles.segmentedBar} accessibilityRole="tablist">
              <Pressable
                testID="schedule-view-day"
                onPress={() => setMobileView("day")}
                accessibilityRole="tab"
                accessibilityState={{ selected: mobileView === "day" }}
                style={[
                  styles.segmentBtn,
                  mobileView === "day" && styles.segmentBtnOn,
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    mobileView === "day" && styles.segmentTextOn,
                  ]}
                >
                  Day
                </Text>
              </Pressable>
              <Pressable
                testID="schedule-view-week"
                onPress={() => setMobileView("week")}
                accessibilityRole="tab"
                accessibilityState={{ selected: mobileView === "week" }}
                style={[
                  styles.segmentBtn,
                  mobileView === "week" && styles.segmentBtnOn,
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    mobileView === "week" && styles.segmentTextOn,
                  ]}
                >
                  Week
                </Text>
              </Pressable>
            </View>

            {mobileView === "day" ? (
              <View testID="schedule-mobile-day-view" style={styles.mobileDayWrap}>
                <View style={styles.mobileDayStrip}>
                  {WEEKDAYS_MON_SAT.map((wd) => {
                    const active = mobileDay === wd.day;
                    const count = mobileDayCounts.get(wd.day) ?? 0;
                    return (
                      <Pressable
                        key={wd.day}
                        testID={`mobile-day-pill-${wd.day}`}
                        onPress={() => setMobileDay(wd.day)}
                        style={[
                          styles.mobileDayPill,
                          active && styles.mobileDayPillActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.mobileDayPillText,
                            active && styles.mobileDayPillTextActive,
                          ]}
                        >
                          {wd.short}
                        </Text>
                        <View
                          style={[
                            styles.mobileDayDot,
                            count === 0 && styles.mobileDayDotEmpty,
                            active && count > 0 && styles.mobileDayDotActive,
                          ]}
                        />
                      </Pressable>
                    );
                  })}
                </View>

                {mobileDayItems.length === 0 ? (
                  <View style={styles.mobileNoClassCard}>
                    <Text style={styles.mobileNoClassTitle}>
                      No classes on {weekdayByIso(mobileDay).full}
                    </Text>
                    <Text style={styles.mobileNoClassSub}>
                      Tap another day above or switch to Week view to see your full weekly class schedule.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.mobileCardsList}>
                    {mobileDayItems.map(({ course, meeting, hasClash }) => {
                      const palette = getCourseColor(course.colorToken);
                      const room = meeting.room ?? course.room;
                      const typeLabel = formatMeetingTypeLabel(meeting.meetingType);
                      return (
                        <Pressable
                          key={`${course.id}-${meeting.id}`}
                          onPress={() => handleSelectCourse(course)}
                          style={({ pressed }) => [
                            styles.mobileClassCard,
                            {
                              backgroundColor: palette.bg,
                              borderColor: hasClash ? "#B45309" : palette.border,
                              borderWidth: hasClash ? 1.5 : 1,
                            },
                            pressed && styles.pressed,
                          ]}
                        >
                          <View style={styles.mobileClassTop}>
                            <Text
                              style={[
                                styles.mobileClassCode,
                                { color: palette.ink },
                              ]}
                            >
                              {course.code}
                              {typeLabel ? ` · ${typeLabel}` : ""}
                              {!typeLabel && course.section
                                ? ` · Sec ${course.section}`
                                : ""}
                            </Text>
                            <View style={styles.mobileClassBadges}>
                              {hasClash ? (
                                <View style={styles.clashMiniPill}>
                                  <Text style={styles.clashMiniText}>Clash</Text>
                                </View>
                              ) : null}
                              <Text
                                style={[
                                  styles.mobileClassTime,
                                  { color: palette.ink },
                                ]}
                              >
                                {formatMinuteRange(
                                  meeting.startMinute,
                                  meeting.endMinute,
                                )}
                              </Text>
                            </View>
                          </View>
                          <Text
                            style={[
                              styles.mobileClassName,
                              { color: palette.ink },
                            ]}
                          >
                            {course.name}
                          </Text>
                          <Text
                            style={[
                              styles.mobileClassMeta,
                              { color: palette.muted },
                            ]}
                          >
                            {[
                              typeLabel && course.section
                                ? `Sec ${course.section}`
                                : null,
                              room,
                              course.instructor,
                            ]
                              .filter(Boolean)
                              .join(" · ") || "Weekly class"}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            ) : (
              <ScheduleWeeklyGrid
                courses={displayedSchedule.courses}
                clashes={displayedSchedule.clashes}
                compact
                readOnly={isViewingPast}
                onSelectCourse={handleSelectCourse}
              />
            )}

            {/* Mobile All Courses List */}
            <View style={styles.sideCard}>
              <Text style={styles.sideTitle}>
                Courses ({displayedSchedule.courses.length})
              </Text>
              <View style={styles.courseList}>
                {displayedSchedule.courses.map((course) => {
                  const palette = getCourseColor(course.colorToken);
                  const hasClash = clashingCourseIds.has(course.id);
                  return (
                    <Pressable
                      key={course.id}
                      testID={`course-row-${course.code.replace(/\s+/g, "-")}`}
                      onPress={() => handleSelectCourse(course)}
                      style={({ pressed }) => [
                        styles.courseRow,
                        pressed && styles.courseRowHover,
                      ]}
                    >
                      <View
                        style={[styles.courseDot, { backgroundColor: palette.dot }]}
                      />
                      <View style={styles.courseRowCopy}>
                        <View style={styles.courseRowHead}>
                          <Text style={styles.courseRowCode}>
                            {course.code}
                            {course.section ? ` · ${course.section}` : ""}
                          </Text>
                          {hasClash ? (
                            <View style={styles.clashMiniPill}>
                              <Text style={styles.clashMiniText}>Clash</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={styles.courseRowName}>{course.name}</Text>
                        <Text style={styles.courseRowSummary}>
                          {formatCourseMeetingsSummary(course)}
                        </Text>
                      </View>
                      {!isViewingPast ? (
                        <Ionicons
                          name="create-outline"
                          size={16}
                          color={Studently.color.inkMuted}
                        />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        ) : (
          /* DESKTOP VIEW (>= 900px): Weekly Grid + Courses Sidebar */
          <View style={styles.desktopSplit}>
            <View style={styles.gridCol}>
              <ScheduleWeeklyGrid
                courses={displayedSchedule.courses}
                clashes={displayedSchedule.clashes}
                readOnly={isViewingPast}
                onSelectCourse={handleSelectCourse}
              />
            </View>

            <View style={styles.sideCol}>
              <View style={styles.sideCard}>
                <View style={styles.sideHead}>
                  <Text style={styles.sideTitle}>
                    Courses ({displayedSchedule.courses.length})
                  </Text>
                  {totalCredits > 0 ? (
                    <Text style={styles.sideCredits}>{totalCredits} cr</Text>
                  ) : null}
                </View>

                <View style={styles.courseList}>
                  {displayedSchedule.courses.map((course) => {
                    const palette = getCourseColor(course.colorToken);
                    const hasClash = clashingCourseIds.has(course.id);
                    const selectedReadOnly = readOnlyCourse?.id === course.id;
                    return (
                      <Pressable
                        key={course.id}
                        testID={`course-row-${course.code.replace(/\s+/g, "-")}`}
                        onPress={() => handleSelectCourse(course)}
                        style={({ pressed, hovered }: PressState) => [
                          styles.courseRow,
                          selectedReadOnly && styles.courseRowSelected,
                          (hovered || pressed) && styles.courseRowHover,
                        ]}
                      >
                        <View
                          style={[
                            styles.courseDot,
                            { backgroundColor: palette.dot },
                          ]}
                        />
                        <View style={styles.courseRowCopy}>
                          <View style={styles.courseRowHead}>
                            <Text style={styles.courseRowCode}>
                              {course.code}
                              {course.section ? ` · ${course.section}` : ""}
                            </Text>
                            {hasClash ? (
                              <View style={styles.clashMiniPill}>
                                <Text style={styles.clashMiniText}>Clash</Text>
                              </View>
                            ) : null}
                          </View>
                          <Text style={styles.courseRowName} numberOfLines={2}>
                            {course.name}
                          </Text>
                          <Text style={styles.courseRowSummary}>
                            {formatCourseMeetingsSummary(course)}
                          </Text>
                          {course.room || course.instructor ? (
                            <Text style={styles.courseRowMeta} numberOfLines={1}>
                              {[course.room, course.instructor]
                                .filter(Boolean)
                                .join(" · ")}
                            </Text>
                          ) : null}
                        </View>
                        {!isViewingPast ? (
                          <Ionicons
                            name="create-outline"
                            size={16}
                            color={Studently.color.inkMuted}
                          />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>

                {isViewingPast && readOnlyCourse ? (
                  <View style={styles.readOnlyDetailBox}>
                    <Text style={styles.readOnlyDetailTitle}>
                      {readOnlyCourse.code} · {readOnlyCourse.name}
                    </Text>
                    <Text style={styles.readOnlyDetailMeta}>
                      {formatCourseMeetingsSummary(readOnlyCourse)}
                    </Text>
                    {readOnlyCourse.instructor || readOnlyCourse.room ? (
                      <Text style={styles.readOnlyDetailMeta}>
                        {[readOnlyCourse.room, readOnlyCourse.instructor]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </View>
          </View>
        )}

        {/* Course Add/Edit Slide-Over Drawer (ONLY usable on active semester) */}
        {displayedSchedule && displayedIsActive ? (
          <CourseFormDrawer
            visible={drawerOpen}
            scheduleId={displayedSchedule.id}
            scheduleLabel={displayedSchedule.label}
            existingCourses={displayedSchedule.courses}
            editingCourse={editingCourse}
            saving={createCourseMut.isPending || updateCourseMut.isPending}
            deleting={deleteCourseMut.isPending}
            errorMessage={courseDrawerError}
            onClose={() => {
              setDrawerOpen(false);
              setEditingCourse(null);
              setCourseDrawerError(null);
            }}
            onSave={handleSaveCourse}
            onDelete={handleDeleteCourse}
          />
        ) : null}

        {/* New Semester Modal */}
        <NewSemesterModal
          visible={newSemesterOpen}
          existingSchedules={schedules}
          busy={createScheduleMut.isPending}
          errorMessage={semesterModalError}
          onClose={() => {
            setNewSemesterOpen(false);
            setSemesterModalError(null);
          }}
          onSubmit={handleCreateSemester}
        />
      </View>
    </ContentFadeReveal>
  );
}

const webCursor = Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null;

const baseStyles = StyleSheet.create({
  page: {
    width: "100%",
    paddingBottom: 32,
  },
  pageInner: {
    width: "100%",
    gap: 16,
  },
  signedOutWrap: {
    width: "100%",
    paddingVertical: 20,
    alignItems: "center",
  },
  signedOutCard: {
    width: "100%",
    maxWidth: 620,
    backgroundColor: Studently.color.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Studently.color.border,
    padding: 28,
    gap: 16,
  },
  signedOutBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    backgroundColor: Studently.color.primaryMist,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  signedOutBadgeText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 12,
    color: "#A81E29",
  },
  signedOutTitle: {
    fontFamily: Studently.type.displayMedium,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
    color: Studently.color.ink,
  },
  signedOutBody: {
    fontFamily: Studently.type.body,
    fontSize: 15,
    lineHeight: 23,
    color: Studently.color.inkMuted,
  },
  signedOutFeatures: {
    gap: 10,
    paddingVertical: 6,
  },
  signedOutFeat: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  signedOutFeatText: {
    flex: 1,
    fontFamily: Studently.type.bodyMedium,
    fontSize: 14,
    lineHeight: 20,
    color: Studently.color.ink,
  },
  signedOutActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    paddingTop: 4,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 16,
    zIndex: 20,
  },
  headerRowCompact: {
    flexDirection: "column",
    alignItems: "stretch",
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  kickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  kickerRule: {
    width: 24,
    height: 3,
    borderRadius: 2,
    backgroundColor: Studently.color.primary,
  },
  kicker: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 11.5,
    letterSpacing: 0.7,
    textTransform: "uppercase",
    color: Studently.color.inkMuted,
  },
  titleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
  },
  title: {
    fontFamily: Studently.type.displayMedium,
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -0.7,
    color: Studently.color.ink,
  },
  titleCompact: {
    fontSize: 25,
    lineHeight: 30,
  },
  metaLine: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 13.5,
    lineHeight: 19,
    color: Studently.color.inkMuted,
    fontVariant: ["tabular-nums"],
  },
  semesterDropdownHost: {
    position: "relative",
    zIndex: 40,
  },
  semesterPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: Studently.color.surface,
    ...webCursor,
  },
  semesterPillHover: {
    borderColor: Studently.color.ink,
  },
  semesterPillText: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 14,
    color: Studently.color.ink,
  },
  statusChip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  statusChipActive: {
    backgroundColor: "#EBF5EE",
  },
  statusChipPast: {
    backgroundColor: "#EEF1F6",
  },
  statusChipText: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 10.5,
    letterSpacing: 0.3,
    textTransform: "uppercase",
  },
  statusChipTextActive: {
    color: "#14532D",
  },
  statusChipTextPast: {
    color: "#475569",
  },
  dropdownMenu: {
    position: "absolute",
    top: 44,
    left: 0,
    minWidth: 270,
    maxWidth: 320,
    backgroundColor: Studently.color.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Studently.color.border,
    padding: 6,
    gap: 2,
    zIndex: 60,
    ...(Platform.OS === "web"
      ? ({ boxShadow: "0 14px 36px rgba(18, 24, 38, 0.14)" } as object)
      : {
          shadowColor: "#121826",
          shadowOpacity: 0.16,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 },
          elevation: 8,
        }),
  },
  dropdownItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
    ...webCursor,
  },
  dropdownItemSelected: {
    backgroundColor: "#FAFBFD",
  },
  dropdownItemHover: {
    backgroundColor: "#F3F4F6",
  },
  dropdownItemCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  dropdownItemTitle: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13.5,
    color: Studently.color.ink,
  },
  dropdownItemMeta: {
    fontFamily: Studently.type.body,
    fontSize: 11.5,
    color: Studently.color.inkMuted,
    fontVariant: ["tabular-nums"],
  },
  dropdownDivider: {
    height: 1,
    backgroundColor: "#EEF0F4",
    marginVertical: 4,
  },
  dropdownAddBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
    ...webCursor,
  },
  dropdownAddText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13.5,
    color: Studently.color.primary,
  },
  headerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
  },
  headerActionsCompact: {
    justifyContent: "flex-start",
  },
  clashCountPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#F59E0B",
  },
  clashCountText: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 13,
    color: "#92400E",
    fontVariant: ["tabular-nums"],
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 11,
    backgroundColor: "#C92A35",
    ...webCursor,
  },
  primaryBtnHover: {
    backgroundColor: "#AE222C",
  },
  primaryBtnText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: "#FFFFFF",
    flexShrink: 1,
  },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: Studently.color.surface,
    ...webCursor,
  },
  secondaryBtnHover: {
    backgroundColor: Studently.color.surfaceMuted,
  },
  secondaryBtnText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13.5,
    color: Studently.color.ink,
  },
  pastBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: "#F4F6FA",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  pastBannerCompact: {
    flexDirection: "column",
    alignItems: "stretch",
  },
  pastBannerCopy: {
    flex: 1,
    gap: 3,
  },
  pastBannerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  pastBannerTitle: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 14.5,
    color: "#1E293B",
  },
  pastBannerSub: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    lineHeight: 19,
    color: "#475569",
  },
  activateBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Studently.color.ink,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    ...webCursor,
  },
  activateBtnHover: {
    backgroundColor: "#2B3242",
  },
  activateBtnText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13.5,
    color: "#FFFFFF",
  },
  holidayNoteBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: "#F6F8FC",
    borderWidth: 1,
    borderColor: "#D6DFEE",
  },
  holidayNoteCopy: {
    flex: 1,
    gap: 3,
  },
  holidayNoteText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 13,
    lineHeight: 19,
    color: "#1E293B",
  },
  clashBanner: {
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "#F59E0B",
    backgroundColor: "#FFFBEB",
    paddingHorizontal: 15,
    paddingVertical: 12,
    gap: 6,
  },
  clashBannerHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  clashBannerTitle: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 14,
    color: "#92400E",
  },
  clashBannerList: {
    gap: 3,
    paddingLeft: 2,
  },
  clashBannerItem: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 13,
    lineHeight: 19,
    color: "#78350F",
    fontVariant: ["tabular-nums"],
  },
  errorBanner: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#FECACA",
    backgroundColor: "#FEF2F2",
    padding: 12,
  },
  errorBannerText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 13,
    color: "#991B1B",
  },
  emptyCard: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 44,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: Studently.color.surface,
    gap: 12,
  },
  emptyIconWell: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: Studently.color.primaryMist,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.35,
    color: Studently.color.ink,
    textAlign: "center",
  },
  emptyBody: {
    fontFamily: Studently.type.body,
    fontSize: 14.5,
    lineHeight: 22,
    color: Studently.color.inkMuted,
    textAlign: "center",
    maxWidth: 460,
  },
  emptyActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 10,
    marginTop: 6,
  },
  desktopSplit: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 18,
  },
  gridCol: {
    flex: 1,
    minWidth: 0,
  },
  sideCol: {
    width: 306,
    flexShrink: 0,
  },
  sideCard: {
    backgroundColor: Studently.color.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Studently.color.border,
    padding: 16,
    gap: 12,
  },
  sideHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  sideTitle: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 15.5,
    color: Studently.color.ink,
  },
  sideCredits: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 12.5,
    color: Studently.color.inkMuted,
    fontVariant: ["tabular-nums"],
  },
  courseList: {
    gap: 6,
  },
  courseRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "#F0F2F5",
    backgroundColor: "#FAFBFD",
    ...webCursor,
  },
  courseRowSelected: {
    borderColor: Studently.color.ink,
    backgroundColor: "#F4F6FA",
  },
  courseRowHover: {
    backgroundColor: "#F3F5F8",
  },
  courseDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 5,
    flexShrink: 0,
  },
  courseRowCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  courseRowHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  courseRowCode: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 13.5,
    color: Studently.color.ink,
  },
  courseRowName: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 13,
    lineHeight: 17.5,
    color: Studently.color.ink,
  },
  courseRowSummary: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    lineHeight: 16.5,
    color: Studently.color.inkMuted,
    fontVariant: ["tabular-nums"],
  },
  courseRowMeta: {
    fontFamily: Studently.type.body,
    fontSize: 11.5,
    color: Studently.color.inkMuted,
  },
  clashMiniPill: {
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "#D97706",
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  clashMiniText: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 10,
    color: "#92400E",
  },
  readOnlyDetailBox: {
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    padding: 12,
    gap: 4,
  },
  readOnlyDetailTitle: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 13.5,
    color: Studently.color.ink,
  },
  readOnlyDetailMeta: {
    fontFamily: Studently.type.body,
    fontSize: 12.5,
    color: Studently.color.inkMuted,
    fontVariant: ["tabular-nums"],
  },
  mobileBody: {
    gap: 14,
  },
  segmentedBar: {
    flexDirection: "row",
    backgroundColor: Studently.color.surface,
    borderWidth: 1,
    borderColor: Studently.color.border,
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    ...webCursor,
  },
  segmentBtnOn: {
    backgroundColor: Studently.color.ink,
  },
  segmentText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13.5,
    color: Studently.color.inkMuted,
  },
  segmentTextOn: {
    color: "#FFFFFF",
  },
  mobileDayWrap: {
    gap: 12,
  },
  mobileDayStrip: {
    flexDirection: "row",
    gap: 4,
  },
  mobileDayPill: {
    flex: 1,
    minHeight: 50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: Studently.color.surface,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    ...webCursor,
  },
  mobileDayPillActive: {
    backgroundColor: "#C92A35",
    borderColor: "#C92A35",
  },
  mobileDayPillText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 12.5,
    color: Studently.color.ink,
  },
  mobileDayPillTextActive: {
    color: "#FFFFFF",
  },
  mobileDayDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: Studently.color.primary,
  },
  mobileDayDotEmpty: {
    backgroundColor: "transparent",
  },
  mobileDayDotActive: {
    backgroundColor: "#FFFFFF",
  },
  mobileNoClassCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: Studently.color.surface,
    padding: 20,
    alignItems: "center",
    gap: 4,
  },
  mobileNoClassTitle: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 15,
    color: Studently.color.ink,
  },
  mobileNoClassSub: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    lineHeight: 19,
    color: Studently.color.inkMuted,
    textAlign: "center",
  },
  mobileCardsList: {
    gap: 10,
  },
  mobileClassCard: {
    borderRadius: 14,
    padding: 14,
    gap: 4,
    ...webCursor,
  },
  mobileClassTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  mobileClassCode: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 14,
  },
  mobileClassBadges: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  mobileClassTime: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 12.5,
    fontVariant: ["tabular-nums"],
  },
  mobileClassName: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    lineHeight: 20,
  },
  mobileClassMeta: {
    fontFamily: Studently.type.body,
    fontSize: 12.5,
    lineHeight: 17,
  },
  btnDisabled: {
    opacity: 0.48,
  },
  pressed: {
    opacity: 0.86,
  },
});
