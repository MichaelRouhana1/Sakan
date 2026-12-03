import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { DraftRestoreBanner } from "@/components/forms/DraftRestoreBanner";
import { MaintenanceReadOnlyNotice } from "@/components/network/MaintenanceNotice";
import { useDesktopDesign, useLayoutWidth } from "@/components/ui/DesktopDesign";
import { Studently } from "@/constants/theme";
import { WEB_NAV_HEIGHT } from "@/constants/webLayout";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { useFormDraft } from "@/features/forms/useFormDraft";
import { useNetwork } from "@/features/network/NetworkProvider";
import { useServiceStatus } from "@/features/network/ServiceStatusProvider";
import {
  SCHEDULE_COLOR_TOKENS,
  SCHEDULE_MEETING_TYPES,
  type CreateCoursePayload,
  type MeetingPayload,
  type ScheduleColorToken,
  type ScheduleCourse,
  type ScheduleMeetingType,
} from "@/features/schedules/scheduleTypes";
import {
  COURSE_COLOR_PALETTE,
  TIME_PICKER_OPTIONS,
  WEEKDAYS_MON_SAT,
  findDraftClashes,
  formatCourseMeetingsSummary,
  formatMeetingTypeLabel,
  formatMinute12h,
  formatMinuteRange,
  pickNextCourseColor,
  weekdayByIso,
} from "@/features/schedules/scheduleUtils";

type MeetingGroupDraft = {
  id: string;
  days: number[];
  startMinute: number;
  endMinute: number;
  meetingType: ScheduleMeetingType;
  room: string;
};

type CourseFormSnapshot = {
  code: string;
  name: string;
  section: string;
  credits: string;
  instructor: string;
  room: string;
  colorToken: ScheduleColorToken;
  meetingGroups: MeetingGroupDraft[];
};

type Props = {
  visible: boolean;
  scheduleId: string;
  scheduleLabel: string;
  existingCourses: readonly ScheduleCourse[];
  editingCourse: ScheduleCourse | null;
  saving?: boolean;
  deleting?: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSave: (payload: CreateCoursePayload) => Promise<boolean>;
  onDelete?: (courseId: string) => Promise<boolean>;
};

const MEETING_TYPE_LABELS: Record<ScheduleMeetingType, string> = {
  lecture: "Lecture",
  lab: "Lab",
  tutorial: "Tutorial",
  other: "Other",
};

function makeGroupId(idx: number) {
  return `grp-${idx}-${Math.random().toString(36).slice(2, 7)}`;
}

function buildBaseline(
  editingCourse: ScheduleCourse | null,
  existingCourses: readonly ScheduleCourse[],
): CourseFormSnapshot {
  if (!editingCourse) {
    return {
      code: "",
      name: "",
      section: "",
      credits: "3",
      instructor: "",
      room: "",
      colorToken: pickNextCourseColor(existingCourses),
      meetingGroups: [
        {
          id: "grp-initial-0",
          days: [1, 3], // Mon, Wed default
          startMinute: 9 * 60 + 30, // 9:30 AM
          endMinute: 10 * 60 + 45, // 10:45 AM
          meetingType: "lecture",
          room: "",
        },
      ],
    };
  }

  // Group identical time + type + room override back into multi-day rows
  const groups = new Map<string, MeetingGroupDraft>();
  for (const m of editingCourse.meetings) {
    const roomStr = m.room ?? "";
    const key = `${m.startMinute}|${m.endMinute}|${m.meetingType}|${roomStr}`;
    const existing = groups.get(key);
    if (existing) {
      if (!existing.days.includes(m.dayOfWeek)) {
        existing.days = [...existing.days, m.dayOfWeek].sort((a, b) => a - b);
      }
    } else {
      groups.set(key, {
        id: `grp-${m.id}`,
        days: [m.dayOfWeek],
        startMinute: m.startMinute,
        endMinute: m.endMinute,
        meetingType: m.meetingType,
        room: roomStr,
      });
    }
  }

  const list = Array.from(groups.values());
  return {
    code: editingCourse.code,
    name: editingCourse.name,
    section: editingCourse.section ?? "",
    credits: editingCourse.credits != null ? String(editingCourse.credits) : "",
    instructor: editingCourse.instructor ?? "",
    room: editingCourse.room ?? "",
    colorToken: editingCourse.colorToken,
    meetingGroups:
      list.length > 0
        ? list
        : [
            {
              id: "grp-initial-0",
              days: [1],
              startMinute: 9 * 60,
              endMinute: 10 * 60,
              meetingType: "lecture",
              room: "",
            },
          ],
  };
}

function normalizeForCompare(snap: CourseFormSnapshot): string {
  return JSON.stringify({
    code: snap.code,
    name: snap.name,
    section: snap.section,
    credits: snap.credits,
    instructor: snap.instructor,
    room: snap.room,
    colorToken: snap.colorToken,
    meetingGroups: snap.meetingGroups.map((g) => ({
      days: [...g.days].sort((a, b) => a - b),
      startMinute: g.startMinute,
      endMinute: g.endMinute,
      meetingType: g.meetingType,
      room: g.room,
    })),
  });
}

function expandMeetingGroups(groups: readonly MeetingGroupDraft[]): MeetingPayload[] {
  const out: MeetingPayload[] = [];
  for (const g of groups) {
    const sortedDays = [...g.days].sort((a, b) => a - b);
    for (const dayOfWeek of sortedDays) {
      out.push({
        dayOfWeek,
        startMinute: g.startMinute,
        endMinute: g.endMinute,
        meetingType: g.meetingType,
        room: g.room.trim() || null,
      });
    }
  }
  return out;
}

function TimeSelect({
  value,
  onChange,
  disabled,
  testID,
  accessibilityLabel,
}: {
  value: number;
  onChange: (next: number) => void;
  disabled?: boolean;
  testID: string;
  accessibilityLabel: string;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);

  if (Platform.OS === "web") {
    // Clean accessible native <select> on web for instant keyboard/pointer/E2E selection
    return (
      <View style={selectStyles.webWrap}>
        {React.createElement(
          "select",
          {
            "data-testid": testID,
            "aria-label": accessibilityLabel,
            value: String(value),
            disabled,
            onChange: (e: { target: { value: string } }) => {
              const num = Number(e.target.value);
              if (Number.isFinite(num)) onChange(num);
            },
            style: {
              width: "100%",
              height: 44,
              borderRadius: 10,
              border: `1px solid ${Studently.color.border}`,
              backgroundColor: disabled ? "#F3F4F6" : "#FFFFFF",
              color: Studently.color.ink,
              fontFamily: Studently.type.bodyMedium,
              fontSize: 13.5,
              paddingLeft: 10,
              paddingRight: 24,
              fontVariantNumeric: "tabular-nums",
              cursor: disabled ? "not-allowed" : "pointer",
              outline: "none",
            },
          },
          TIME_PICKER_OPTIONS.map((opt) =>
            React.createElement(
              "option",
              { key: opt.value, value: String(opt.value) },
              opt.label,
            ),
          ),
        )}
      </View>
    );
  }

  return (
    <>
      <Pressable
        testID={testID}
        disabled={disabled}
        onPress={() => setPickerOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${accessibilityLabel}: ${formatMinute12h(value)}`}
        style={selectStyles.nativeTrigger}
      >
        <Text style={selectStyles.nativeTriggerText}>
          {formatMinute12h(value)}
        </Text>
        <Ionicons name="chevron-down" size={14} color={Studently.color.inkMuted} />
      </Pressable>
      <Modal
        visible={pickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerOpen(false)}
      >
        <View style={selectStyles.nativeModalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setPickerOpen(false)}
          />
          <View style={selectStyles.nativeSheet}>
            <Text style={selectStyles.nativeSheetTitle}>{accessibilityLabel}</Text>
            <ScrollView style={selectStyles.nativeList}>
              {TIME_PICKER_OPTIONS.map((opt) => {
                const selected = opt.value === value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => {
                      onChange(opt.value);
                      setPickerOpen(false);
                    }}
                    style={[
                      selectStyles.nativeOption,
                      selected && selectStyles.nativeOptionSelected,
                    ]}
                  >
                    <Text
                      style={[
                        selectStyles.nativeOptionText,
                        selected && selectStyles.nativeOptionTextSelected,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

export function CourseFormDrawer({
  visible,
  scheduleId,
  scheduleLabel,
  existingCourses,
  editingCourse,
  saving = false,
  deleting = false,
  errorMessage = null,
  onClose,
  onSave,
  onDelete,
}: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const layoutWidth = useLayoutWidth();
  const { user } = useAuthSession();
  const { isOffline, reportOfflineFailure } = useNetwork();
  const { isMaintenance } = useServiceStatus();

  const isDesktopSlideOver = Platform.OS === "web" && layoutWidth >= 760;
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);

  const baseline = useMemo(
    () => buildBaseline(editingCourse, existingCourses),
    // Rebuild baseline only when opening drawer or switching which course is edited
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visible, scheduleId, editingCourse?.id],
  );
  const baselineSig = useMemo(() => normalizeForCompare(baseline), [baseline]);

  const [form, setForm] = useState<CourseFormSnapshot>(baseline);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const initKeyRef = useRef<string>("");
  useEffect(() => {
    if (!visible) return;
    const key = `${scheduleId}:${editingCourse?.id ?? "new"}`;
    if (initKeyRef.current !== key) {
      initKeyRef.current = key;
      setForm(baseline);
      setValidationError(null);
      setConfirmDelete(false);
    }
  }, [visible, scheduleId, editingCourse?.id, baseline]);

  useEffect(() => {
    if (!visible) {
      initKeyRef.current = "";
    }
  }, [visible]);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    setPortalRoot(document.body);
  }, []);

  useEffect(() => {
    if (!visible || Platform.OS !== "web") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, onClose]);

  const formId = editingCourse
    ? `schedule-edit-course:${scheduleId}:${editingCourse.id}`
    : `schedule-add-course:${scheduleId}`;

  const isDirty = useMemo(
    () => normalizeForCompare(form) !== baselineSig,
    [form, baselineSig],
  );

  const isRestorable = useCallback(
    (saved: CourseFormSnapshot) => {
      if (!saved || typeof saved !== "object") return false;
      if (!Array.isArray(saved.meetingGroups)) return false;
      const savedSig = normalizeForCompare(saved);
      if (savedSig === baselineSig) return false;
      if (!editingCourse) {
        return Boolean(
          saved.code?.trim() ||
            saved.name?.trim() ||
            saved.instructor?.trim() ||
            saved.room?.trim() ||
            saved.meetingGroups.length > 1,
        );
      }
      return true;
    },
    [baselineSig, editingCourse],
  );

  const { pendingDraft, continueDraft, startOver, clearSavedDraft } =
    useFormDraft<CourseFormSnapshot>({
      userId: user?.id,
      formId,
      enabled: visible,
      value: form,
      isDirty,
      isRestorable,
      onRestore: (saved) => {
        setForm({
          ...baseline,
          ...saved,
          meetingGroups:
            saved.meetingGroups?.length > 0
              ? saved.meetingGroups
              : baseline.meetingGroups,
        });
      },
      onDiscard: () => {
        setForm(baseline);
        setValidationError(null);
      },
    });

  const expandedDraftMeetings = useMemo(
    () => expandMeetingGroups(form.meetingGroups),
    [form.meetingGroups],
  );

  const draftClashes = useMemo(
    () =>
      findDraftClashes(
        expandedDraftMeetings,
        existingCourses,
        editingCourse?.id ?? null,
      ),
    [expandedDraftMeetings, existingCourses, editingCourse?.id],
  );

  const toggleDay = (groupIndex: number, day: number) => {
    setForm((cur) => {
      const next = cur.meetingGroups.map((g, idx) => {
        if (idx !== groupIndex) return g;
        const has = g.days.includes(day);
        const days = has
          ? g.days.filter((d) => d !== day)
          : [...g.days, day].sort((a, b) => a - b);
        return { ...g, days };
      });
      return { ...cur, meetingGroups: next };
    });
  };

  const updateGroup = (
    groupIndex: number,
    patch: Partial<MeetingGroupDraft>,
  ) => {
    setForm((cur) => ({
      ...cur,
      meetingGroups: cur.meetingGroups.map((g, idx) =>
        idx === groupIndex ? { ...g, ...patch } : g,
      ),
    }));
  };

  const addMeetingGroup = () => {
    setForm((cur) => ({
      ...cur,
      meetingGroups: [
        ...cur.meetingGroups,
        {
          id: makeGroupId(cur.meetingGroups.length),
          days: [4], // Thursday default for 2nd slot (e.g. Lab)
          startMinute: 14 * 60, // 2:00 PM
          endMinute: 16 * 60, // 4:00 PM
          meetingType: "lab",
          room: "",
        },
      ],
    }));
  };

  const removeMeetingGroup = (groupIndex: number) => {
    setForm((cur) => {
      if (cur.meetingGroups.length <= 1) return cur;
      return {
        ...cur,
        meetingGroups: cur.meetingGroups.filter((_, idx) => idx !== groupIndex),
      };
    });
  };

  const handleSubmit = async () => {
    if (isMaintenance || saving || deleting) return;
    if (isOffline) {
      reportOfflineFailure({ force: true, persistent: false });
      setValidationError(
        "You’re offline. Your edits are saved as a draft — reconnect and tap Save again.",
      );
      return;
    }

    const code = form.code.trim();
    const name = form.name.trim();
    if (!code) {
      setValidationError("Enter a course code (e.g. CMPS 201).");
      return;
    }
    if (!name) {
      setValidationError("Enter a course name (e.g. Data Structures).");
      return;
    }

    let creditsNum: number | null = null;
    if (form.credits.trim() !== "") {
      const parsed = Number(form.credits.trim());
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 12) {
        setValidationError("Credits must be a whole number from 0 to 12.");
        return;
      }
      creditsNum = parsed;
    }

    for (let i = 0; i < form.meetingGroups.length; i++) {
      const g = form.meetingGroups[i]!;
      if (g.days.length === 0) {
        setValidationError(`Select at least one day for meeting time #${i + 1}.`);
        return;
      }
      if (g.endMinute <= g.startMinute) {
        setValidationError(
          `End time must be after start time for meeting time #${i + 1}.`,
        );
        return;
      }
    }

    const meetings = expandMeetingGroups(form.meetingGroups);
    if (meetings.length === 0) {
      setValidationError("Add at least one meeting day and time.");
      return;
    }

    setValidationError(null);
    const payload: CreateCoursePayload = {
      code,
      name,
      section: form.section.trim() || null,
      instructor: form.instructor.trim() || null,
      room: form.room.trim() || null,
      credits: creditsNum,
      colorToken: form.colorToken,
      meetings,
    };

    const ok = await onSave(payload);
    if (ok) {
      await clearSavedDraft();
      onClose();
    }
  };

  const handleConfirmDelete = async () => {
    if (!editingCourse || !onDelete || isMaintenance || deleting) return;
    if (isOffline) {
      reportOfflineFailure({ force: true, persistent: false });
      setValidationError("You’re offline. Reconnect to remove this course.");
      return;
    }
    const ok = await onDelete(editingCourse.id);
    if (ok) {
      await clearSavedDraft();
      onClose();
    }
  };

  if (!visible) return null;

  const disabled = isMaintenance || saving || deleting;

  const drawerContent = (
    <View testID="course-form-drawer" style={styles.panel}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.headerKicker}>{scheduleLabel}</Text>
          <Text style={styles.headerTitle}>
            {editingCourse ? `Edit ${editingCourse.code}` : "Add a course"}
          </Text>
          {editingCourse ? (
            <Text
              testID="course-drawer-meetings-summary"
              style={styles.headerSummary}
              numberOfLines={2}
            >
              {formatCourseMeetingsSummary(editingCourse)}
            </Text>
          ) : null}
        </View>
        <Pressable
          testID="course-drawer-close"
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close course drawer"
          style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
        >
          <Ionicons name="close" size={designSize(20)} color={Studently.color.ink} />
        </Pressable>
      </View>

      {/* Scrollable Form Body */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        {isMaintenance ? <MaintenanceReadOnlyNotice /> : null}

        {pendingDraft ? (
          <DraftRestoreBanner
            title="Continue where you left off?"
            subtitle="We saved your unfinished course edits on this device."
            onContinue={continueDraft}
            onStartOver={startOver}
          />
        ) : null}

        {/* Course identity */}
        <View style={styles.row2}>
          <View style={styles.colCode}>
            <Text style={styles.label}>Course code *</Text>
            <TextInput
              testID="course-code-input"
              value={form.code}
              onChangeText={(code) => setForm((c) => ({ ...c, code }))}
              placeholder="CMPS 201"
              placeholderTextColor={Studently.color.inkFaint}
              autoCapitalize="characters"
              editable={!disabled}
              style={styles.input}
            />
          </View>
          <View style={styles.colSec}>
            <Text style={styles.label}>Section</Text>
            <TextInput
              testID="course-section-input"
              value={form.section}
              onChangeText={(section) => setForm((c) => ({ ...c, section }))}
              placeholder="01"
              placeholderTextColor={Studently.color.inkFaint}
              editable={!disabled}
              style={styles.input}
            />
          </View>
          <View style={styles.colCred}>
            <Text style={styles.label}>Credits</Text>
            <TextInput
              testID="course-credits-input"
              value={form.credits}
              onChangeText={(credits) =>
                setForm((c) => ({ ...c, credits: credits.replace(/[^0-9]/g, "") }))
              }
              placeholder="3"
              placeholderTextColor={Studently.color.inkFaint}
              keyboardType="number-pad"
              maxLength={2}
              editable={!disabled}
              style={[styles.input, styles.tabular]}
            />
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Course name *</Text>
          <TextInput
            testID="course-name-input"
            value={form.name}
            onChangeText={(name) => setForm((c) => ({ ...c, name }))}
            placeholder="Data Structures & Algorithms"
            placeholderTextColor={Studently.color.inkFaint}
            editable={!disabled}
            style={styles.input}
          />
        </View>

        <View style={styles.row2}>
          <View style={styles.colHalf}>
            <Text style={styles.label}>Instructor</Text>
            <TextInput
              testID="course-instructor-input"
              value={form.instructor}
              onChangeText={(instructor) => setForm((c) => ({ ...c, instructor }))}
              placeholder="Dr. Nadia Haddad"
              placeholderTextColor={Studently.color.inkFaint}
              editable={!disabled}
              style={styles.input}
            />
          </View>
          <View style={styles.colHalf}>
            <Text style={styles.label}>Default room</Text>
            <TextInput
              testID="course-room-input"
              value={form.room}
              onChangeText={(room) => setForm((c) => ({ ...c, room }))}
              placeholder="Bliss 204"
              placeholderTextColor={Studently.color.inkFaint}
              editable={!disabled}
              style={styles.input}
            />
          </View>
        </View>

        {/* Color Swatches */}
        <View style={styles.field}>
          <Text style={styles.label}>Color on grid</Text>
          <View style={styles.swatchRow}>
            {SCHEDULE_COLOR_TOKENS.map((token) => {
              const p = COURSE_COLOR_PALETTE[token];
              const active = form.colorToken === token;
              return (
                <Pressable
                  key={token}
                  testID={`course-color-${token}`}
                  disabled={disabled}
                  onPress={() => setForm((c) => ({ ...c, colorToken: token }))}
                  accessibilityRole="radio"
                  accessibilityLabel={`${p.label} color`}
                  accessibilityState={{ checked: active }}
                  style={({ pressed }) => [
                    styles.swatchBtn,
                    {
                      backgroundColor: p.bg,
                      borderColor: active ? p.dot : p.border,
                      borderWidth: active ? 2 : 1,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={[styles.swatchDot, { backgroundColor: p.dot }]} />
                  {active ? (
                    <Ionicons name="checkmark" size={13} color={p.ink} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Weekly Meeting Times */}
        <View style={styles.meetingsSection}>
          <View style={styles.meetingsHead}>
            <Text style={styles.sectionTitle}>Weekly meeting times</Text>
            <Text style={styles.sectionSub}>Mon – Sat</Text>
          </View>

          {form.meetingGroups.map((group, idx) => {
            const slotTypeLabel = formatMeetingTypeLabel(group.meetingType);
            return (
            <View
              key={group.id}
              testID={`meeting-group-${idx}`}
              style={styles.meetingCard}
            >
              {form.meetingGroups.length > 1 || slotTypeLabel ? (
                <Text style={styles.slotHeading}>
                  {form.meetingGroups.length > 1 ? `Meeting ${idx + 1}` : "Meeting"}
                  {slotTypeLabel ? ` · ${slotTypeLabel}` : ""}
                </Text>
              ) : null}
              <View style={styles.meetingCardTop}>
                <View style={styles.typePills}>
                  {SCHEDULE_MEETING_TYPES.map((t) => {
                    const on = group.meetingType === t;
                    return (
                      <Pressable
                        key={t}
                        testID={`meeting-type-${idx}-${t}`}
                        disabled={disabled}
                        onPress={() => updateGroup(idx, { meetingType: t })}
                        style={[
                          styles.typePill,
                          on && styles.typePillOn,
                        ]}
                      >
                        <Text
                          style={[
                            styles.typePillText,
                            on && styles.typePillTextOn,
                          ]}
                        >
                          {MEETING_TYPE_LABELS[t]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {form.meetingGroups.length > 1 ? (
                  <Pressable
                    testID={`meeting-remove-${idx}`}
                    disabled={disabled}
                    onPress={() => removeMeetingGroup(idx)}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove meeting time ${idx + 1}`}
                    style={({ pressed }) => [
                      styles.removeSlotBtn,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={15}
                      color={Studently.color.inkMuted}
                    />
                  </Pressable>
                ) : null}
              </View>

              {/* Mon-Sat Day Pills */}
              <View style={styles.dayPillsRow}>
                {WEEKDAYS_MON_SAT.map((wd) => {
                  const selected = group.days.includes(wd.day);
                  return (
                    <Pressable
                      key={wd.day}
                      testID={`meeting-day-${idx}-${wd.day}`}
                      disabled={disabled}
                      onPress={() => toggleDay(idx, wd.day)}
                      accessibilityRole="checkbox"
                      accessibilityLabel={wd.full}
                      accessibilityState={{ checked: selected }}
                      style={({ pressed }) => [
                        styles.dayPill,
                        selected && styles.dayPillSelected,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayPillText,
                          selected && styles.dayPillTextSelected,
                        ]}
                      >
                        {wd.short}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Start & End Time Pickers */}
              <View style={styles.timeRow}>
                <View style={styles.timeCol}>
                  <Text style={styles.smallLabel}>Starts</Text>
                  <TimeSelect
                    testID={`meeting-start-${idx}`}
                    accessibilityLabel={`Meeting ${idx + 1} start time`}
                    value={group.startMinute}
                    disabled={disabled}
                    onChange={(nextStart) => {
                      const patch: Partial<MeetingGroupDraft> = {
                        startMinute: nextStart,
                      };
                      if (group.endMinute <= nextStart) {
                        patch.endMinute = Math.min(22 * 60, nextStart + 60);
                      }
                      updateGroup(idx, patch);
                    }}
                  />
                </View>
                <View style={styles.timeDash}>
                  <Text style={styles.timeDashText}>to</Text>
                </View>
                <View style={styles.timeCol}>
                  <Text style={styles.smallLabel}>Ends</Text>
                  <TimeSelect
                    testID={`meeting-end-${idx}`}
                    accessibilityLabel={`Meeting ${idx + 1} end time`}
                    value={group.endMinute}
                    disabled={disabled}
                    onChange={(nextEnd) => updateGroup(idx, { endMinute: nextEnd })}
                  />
                </View>
              </View>

              {/* Optional per-slot room override */}
              <View style={styles.field}>
                <Text style={styles.smallLabel}>Room override (optional)</Text>
                <TextInput
                  testID={`meeting-room-${idx}`}
                  value={group.room}
                  onChangeText={(room) => updateGroup(idx, { room })}
                  placeholder={
                    form.room.trim()
                      ? `Uses ${form.room.trim()} if left blank`
                      : "e.g. Lab B12"
                  }
                  placeholderTextColor={Studently.color.inkFaint}
                  editable={!disabled}
                  style={styles.inputSmall}
                />
              </View>
            </View>
            );
          })}

          <Pressable
            testID="meeting-add-slot-btn"
            disabled={disabled}
            onPress={addMeetingGroup}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.addSlotBtn,
              disabled && styles.btnDisabled,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name="add-circle-outline"
              size={17}
              color={Studently.color.primary}
            />
            <Text style={styles.addSlotText}>
              Add another time (e.g. lab or tutorial)
            </Text>
          </Pressable>
        </View>

        {validationError || errorMessage ? (
          <View testID="course-form-error" style={styles.errorBox}>
            <Text style={styles.errorText}>{validationError ?? errorMessage}</Text>
          </View>
        ) : null}

        {/* Edit-mode inline Delete */}
        {editingCourse && onDelete ? (
          <View style={styles.dangerSection}>
            {confirmDelete ? (
              <View testID="course-delete-confirm-box" style={styles.confirmBox}>
                <Text style={styles.confirmTitle}>
                  Remove {editingCourse.code} from {scheduleLabel}?
                </Text>
                <Text style={styles.confirmSub}>
                  Its weekly meetings will also disappear from your Campus Calendar.
                </Text>
                <View style={styles.confirmActions}>
                  <Pressable
                    onPress={() => setConfirmDelete(false)}
                    disabled={deleting}
                    style={styles.confirmCancelBtn}
                  >
                    <Text style={styles.confirmCancelText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    testID="course-delete-confirm-btn"
                    onPress={handleConfirmDelete}
                    disabled={disabled}
                    style={[
                      styles.confirmDeleteBtn,
                      disabled && styles.btnDisabled,
                    ]}
                  >
                    {deleting ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.confirmDeleteText}>Yes, remove</Text>
                    )}
                  </Pressable>
                </View>
              </View>
            ) : (
              <Pressable
                testID="course-delete-trigger"
                disabled={disabled}
                onPress={() => setConfirmDelete(true)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.deleteTrigger,
                  disabled && styles.btnDisabled,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="trash-outline" size={16} color="#B91C1C" />
                <Text style={styles.deleteTriggerText}>Remove course</Text>
              </Pressable>
            )}
          </View>
        ) : null}
      </ScrollView>

      {/* Live Clash Warning pinned cleanly above footer (shown when editing or after student enters/adjusts a new course) */}
      {draftClashes.length > 0 &&
      (Boolean(editingCourse) ||
        isDirty ||
        form.code.trim().length > 0 ||
        form.name.trim().length > 0) ? (
        <View style={styles.clashDock}>
          <View
            testID="course-form-clash-warning"
            accessibilityRole="alert"
            style={styles.clashBox}
          >
            <View style={styles.clashHead}>
              <Ionicons name="warning-outline" size={16} color="#92400E" />
              <Text style={styles.clashTitle}>
                Time clash detected ({draftClashes.length})
              </Text>
            </View>
            {draftClashes.slice(0, 3).map((c, i) => (
              <Text
                key={`${c.existingCourseId}-${c.dayOfWeek}-${c.overlapStartMinute}-${i}`}
                style={styles.clashItem}
              >
                • Overlaps {c.existingCode} ({weekdayByIso(c.dayOfWeek).short} ·{" "}
                {formatMinuteRange(c.overlapStartMinute, c.overlapEndMinute)})
              </Text>
            ))}
            <Text style={styles.clashNote}>
              You can still save — overlapping classes will show side-by-side on your grid.
            </Text>
          </View>
        </View>
      ) : null}

      {/* Sticky Footer */}
      <View style={styles.footer}>
        <Pressable
          onPress={onClose}
          disabled={saving || deleting}
          accessibilityRole="button"
          style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
        >
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
        <Pressable
          testID="course-form-submit"
          onPress={handleSubmit}
          disabled={disabled}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.saveBtn,
            disabled && styles.btnDisabled,
            pressed && styles.pressed,
          ]}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.saveText}>
              {editingCourse ? "Save changes" : "Add to schedule"}
            </Text>
          )}
        </Pressable>
      </View>
    </View>
  );

  // Desktop web: right slide-over portalled BELOW CampusTopNav so DesktopScaleToggle stays completely uncovered!
  if (isDesktopSlideOver) {
    if (!portalRoot) return null;
    const webTopStyle = {
      top: `calc(var(--sk-offline-bar-h, 0px) + var(--sk-service-bar-h, 0px) + ${designSize(WEB_NAV_HEIGHT)}px)`,
    } as object;

    return createPortal(
      <View style={[styles.webSlideRoot, webTopStyle]}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityLabel="Close course drawer"
        />
        <View style={styles.webSlideSheet}>{drawerContent}</View>
      </View>,
      portalRoot,
    );
  }

  // Mobile web & native: full-height sheet modal
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.mobileSheetRoot} edges={["top", "bottom"]}>
        {drawerContent}
      </SafeAreaView>
    </Modal>
  );
}

const webCursor = Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null;

const selectStyles = StyleSheet.create({
  webWrap: {
    width: "100%",
  },
  nativeTrigger: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  nativeTriggerText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 13.5,
    color: Studently.color.ink,
    fontVariant: ["tabular-nums"],
  },
  nativeModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(18, 24, 38, 0.42)",
    justifyContent: "center",
    padding: 24,
  },
  nativeSheet: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    maxHeight: "65%",
    padding: 16,
    gap: 10,
  },
  nativeSheetTitle: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 16,
    color: Studently.color.ink,
  },
  nativeList: {
    maxHeight: 340,
  },
  nativeOption: {
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  nativeOptionSelected: {
    backgroundColor: Studently.color.primaryMist,
  },
  nativeOptionText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 14,
    color: Studently.color.ink,
    fontVariant: ["tabular-nums"],
  },
  nativeOptionTextSelected: {
    fontFamily: Studently.type.bodyBold,
    color: Studently.color.primary,
  },
});

const baseStyles = StyleSheet.create({
  webSlideRoot: {
    position: "fixed" as unknown as "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 240,
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(18, 24, 38, 0.36)",
  },
  webSlideSheet: {
    width: 496,
    maxWidth: "100%",
    height: "100%",
    zIndex: 2,
    borderLeftWidth: 1,
    borderLeftColor: Studently.color.border,
    ...(Platform.OS === "web"
      ? ({ boxShadow: "-12px 0 40px rgba(18, 24, 38, 0.16)" } as object)
      : null),
  },
  mobileSheetRoot: {
    flex: 1,
    backgroundColor: Studently.color.surface,
  },
  panel: {
    flex: 1,
    backgroundColor: Studently.color.surface,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#EEF0F4",
  },
  headerCopy: {
    flex: 1,
    gap: 2,
  },
  headerKicker: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 11,
    letterSpacing: 0.7,
    textTransform: "uppercase",
    color: Studently.color.inkMuted,
  },
  headerTitle: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 19,
    lineHeight: 24,
    letterSpacing: -0.35,
    color: Studently.color.ink,
  },
  headerSummary: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 12.5,
    lineHeight: 17,
    color: Studently.color.inkMuted,
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  slotHeading: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 12,
    lineHeight: 16,
    color: Studently.color.inkMuted,
    letterSpacing: 0.2,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: Studently.color.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
    ...webCursor,
  },
  scroll: {
    flex: 1,
  },
  body: {
    padding: 20,
    gap: 16,
    paddingBottom: 28,
  },
  field: {
    gap: 6,
  },
  row2: {
    flexDirection: "row",
    gap: 10,
  },
  colCode: {
    flex: 1.5,
    gap: 6,
  },
  colSec: {
    flex: 0.85,
    gap: 6,
  },
  colCred: {
    flex: 0.75,
    gap: 6,
  },
  colHalf: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  label: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13,
    lineHeight: 17,
    color: Studently.color.ink,
  },
  smallLabel: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 12,
    lineHeight: 16,
    color: Studently.color.inkMuted,
  },
  input: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: Studently.type.body,
    fontSize: 14,
    color: Studently.color.ink,
  },
  inputSmall: {
    minHeight: 44,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontFamily: Studently.type.body,
    fontSize: 13.5,
    color: Studently.color.ink,
  },
  tabular: {
    fontVariant: ["tabular-nums"],
  },
  swatchRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  swatchBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minWidth: 44,
    height: 44,
    paddingHorizontal: 8,
    borderRadius: 999,
    ...webCursor,
  },
  swatchDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  meetingsSection: {
    gap: 10,
  },
  meetingsHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 14.5,
    color: Studently.color.ink,
  },
  sectionSub: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 12,
    color: Studently.color.inkMuted,
  },
  meetingCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: "#FAFBFD",
    padding: 13,
    gap: 12,
  },
  meetingCardTop: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  typePills: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  typePill: {
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: Studently.color.border,
    justifyContent: "center",
    ...webCursor,
  },
  typePillOn: {
    backgroundColor: Studently.color.ink,
    borderColor: Studently.color.ink,
  },
  typePillText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 12,
    color: Studently.color.inkMuted,
  },
  typePillTextOn: {
    color: "#FFFFFF",
    fontFamily: Studently.type.bodySemi,
  },
  removeSlotBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: Studently.color.border,
    ...webCursor,
  },
  dayPillsRow: {
    flexDirection: "row",
    gap: 4,
  },
  dayPill: {
    flex: 1,
    minHeight: 44,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    ...webCursor,
  },
  dayPillSelected: {
    backgroundColor: "#C92A35",
    borderColor: "#C92A35",
  },
  dayPillText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 12.5,
    color: Studently.color.ink,
  },
  dayPillTextSelected: {
    color: "#FFFFFF",
  },
  timeRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  timeCol: {
    flex: 1,
    gap: 5,
  },
  timeDash: {
    height: 40,
    justifyContent: "center",
    paddingHorizontal: 2,
  },
  timeDashText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 12.5,
    color: Studently.color.inkMuted,
  },
  addSlotBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    minHeight: 44,
    borderRadius: 11,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#E2A9AE",
    backgroundColor: "#FDF7F7",
    paddingHorizontal: 14,
    ...webCursor,
  },
  addSlotText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13,
    color: "#A81E29",
  },
  clashDock: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#F3E5AB",
    backgroundColor: "#FFFDF5",
  },
  clashBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#F59E0B",
    backgroundColor: "#FFFBEB",
    padding: 11,
    gap: 4,
  },
  clashHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  clashTitle: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 13.5,
    color: "#92400E",
  },
  clashItem: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 12.5,
    lineHeight: 18,
    color: "#78350F",
    fontVariant: ["tabular-nums"],
  },
  clashNote: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    lineHeight: 17,
    color: "#92400E",
  },
  errorBox: {
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "#FECACA",
    backgroundColor: "#FEF2F2",
    padding: 12,
  },
  errorText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 13,
    lineHeight: 18,
    color: "#991B1B",
  },
  dangerSection: {
    paddingTop: 4,
  },
  deleteTrigger: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#FECACA",
    backgroundColor: "#FEF2F2",
    ...webCursor,
  },
  deleteTriggerText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13.5,
    color: "#B91C1C",
  },
  confirmBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#FECACA",
    backgroundColor: "#FEF2F2",
    padding: 14,
    gap: 8,
  },
  confirmTitle: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 14,
    color: "#7F1D1D",
  },
  confirmSub: {
    fontFamily: Studently.type.body,
    fontSize: 12.5,
    lineHeight: 18,
    color: "#991B1B",
  },
  confirmActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 4,
  },
  confirmCancelBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
    ...webCursor,
  },
  confirmCancelText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13,
    color: Studently.color.ink,
  },
  confirmDeleteBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: "#B91C1C",
    alignItems: "center",
    justifyContent: "center",
    ...webCursor,
  },
  confirmDeleteText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13,
    color: "#FFFFFF",
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: "#EEF0F4",
    backgroundColor: "#FAFBFD",
  },
  cancelBtn: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    ...webCursor,
  },
  cancelText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: Studently.color.ink,
  },
  saveBtn: {
    minHeight: 44,
    minWidth: 148,
    paddingHorizontal: 20,
    borderRadius: 11,
    backgroundColor: "#C92A35",
    alignItems: "center",
    justifyContent: "center",
    ...webCursor,
  },
  saveText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: "#FFFFFF",
  },
  btnDisabled: {
    opacity: 0.48,
  },
  pressed: {
    opacity: 0.86,
  },
});
