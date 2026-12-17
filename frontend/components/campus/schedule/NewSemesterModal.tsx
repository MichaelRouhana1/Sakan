import React, { useEffect, useMemo, useState } from "react";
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
import { Ionicons } from "@expo/vector-icons";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { SquishSwitch } from "@/components/ui/SquishSwitch";
import { MaintenanceReadOnlyNotice } from "@/components/network/MaintenanceNotice";
import { Studently } from "@/constants/theme";
import { WEB_NAV_HEIGHT } from "@/constants/webLayout";
import { useServiceStatus } from "@/features/network/ServiceStatusProvider";
import type {
  CreateSchedulePayload,
  ScheduleSummary,
  SemesterSeason,
} from "@/features/schedules/scheduleTypes";
import {
  defaultSemesterDates,
  suggestDefaultSemester,
} from "@/features/schedules/scheduleUtils";

type Props = {
  visible: boolean;
  existingSchedules: readonly ScheduleSummary[];
  busy?: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSubmit: (payload: CreateSchedulePayload) => Promise<void> | void;
};

const SEASONS: readonly { value: SemesterSeason; label: string; hint: string }[] = [
  { value: "fall", label: "Fall", hint: "Sep 1 – Jan 31" },
  { value: "spring", label: "Spring", hint: "Feb 1 – Jun 15" },
  { value: "summer", label: "Summer", hint: "Jun 16 – Aug 31" },
];

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

function formatIsoPreview(iso: string): string | null {
  if (!ISO_RE.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
    return null;
  }
  return dt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function NewSemesterModal({
  visible,
  existingSchedules,
  busy = false,
  errorMessage = null,
  onClose,
  onSubmit,
}: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const { isMaintenance } = useServiceStatus();

  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  const suggested = useMemo(() => suggestDefaultSemester(), []);
  const yearOptions = useMemo(() => {
    const base = new Date().getFullYear();
    return [base - 1, base, base + 1, base + 2];
  }, []);

  const [season, setSeason] = useState<SemesterSeason>(suggested.season);
  const [year, setYear] = useState<number>(suggested.year);
  const [label, setLabel] = useState<string>(
    defaultSemesterDates(suggested.season, suggested.year).label,
  );
  const [startsOn, setStartsOn] = useState<string>(
    defaultSemesterDates(suggested.season, suggested.year).startsOn,
  );
  const [endsOn, setEndsOn] = useState<string>(
    defaultSemesterDates(suggested.season, suggested.year).endsOn,
  );
  const [setActive, setSetActive] = useState<boolean>(true);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    setPortalRoot(document.body);
  }, []);

  // Re-initialize smart defaults each time the modal opens
  useEffect(() => {
    if (!visible) return;
    const existingCodes = new Set(existingSchedules.map((s) => s.termCode));
    // Pick the first sensible upcoming term not yet created
    const candidates: { season: SemesterSeason; year: number }[] = [
      { season: suggested.season, year: suggested.year },
      { season: "spring", year: suggested.year + 1 },
      { season: "summer", year: suggested.year + 1 },
      { season: "fall", year: suggested.year + 1 },
      { season: "spring", year: suggested.year },
      { season: "summer", year: suggested.year },
    ];
    const pick =
      candidates.find(
        (c) => !existingCodes.has(defaultSemesterDates(c.season, c.year).termCode),
      ) ?? suggested;
    const defaults = defaultSemesterDates(pick.season, pick.year);
    setSeason(pick.season);
    setYear(pick.year);
    setLabel(defaults.label);
    setStartsOn(defaults.startsOn);
    setEndsOn(defaults.endsOn);
    setSetActive(true);
    setValidationError(null);
  }, [visible, existingSchedules, suggested]);

  useEffect(() => {
    if (!visible || Platform.OS !== "web") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, onClose]);

  const applyTermDefaults = (nextSeason: SemesterSeason, nextYear: number) => {
    const defaults = defaultSemesterDates(nextSeason, nextYear);
    setSeason(nextSeason);
    setYear(nextYear);
    setLabel(defaults.label);
    setStartsOn(defaults.startsOn);
    setEndsOn(defaults.endsOn);
    setValidationError(null);
  };

  const termCode = `${year}-${season}`;
  const duplicateTerm = existingSchedules.some((s) => s.termCode === termCode);
  const startPreview = formatIsoPreview(startsOn.trim());
  const endPreview = formatIsoPreview(endsOn.trim());

  const handleSubmit = async () => {
    if (isMaintenance || busy) return;
    const trimmedLabel = label.trim();
    const trimmedStart = startsOn.trim();
    const trimmedEnd = endsOn.trim();

    if (!trimmedLabel) {
      setValidationError("Enter a semester name (e.g. Fall 2026).");
      return;
    }
    if (duplicateTerm) {
      setValidationError(
        `You already have a ${defaultSemesterDates(season, year).label} schedule. Choose a different term.`,
      );
      return;
    }
    if (!formatIsoPreview(trimmedStart) || !formatIsoPreview(trimmedEnd)) {
      setValidationError("Enter valid start and end dates in YYYY-MM-DD format.");
      return;
    }
    if (trimmedEnd < trimmedStart) {
      setValidationError("End date must be on or after the start date.");
      return;
    }

    setValidationError(null);
    await onSubmit({
      termCode,
      label: trimmedLabel,
      startsOn: trimmedStart,
      endsOn: trimmedEnd,
      setActive,
    });
  };

  if (!visible) return null;

  const dialog = (
    <View
      testID="new-semester-modal"
      style={styles.card}
      accessibilityViewIsModal
    >
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Start a new semester</Text>
          <Text style={styles.subtitle}>
            Dates are prefilled and editable. Classes only appear in the Campus Calendar within these dates.
          </Text>
        </View>
        <Pressable
          testID="new-semester-close"
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close new semester dialog"
          style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
        >
          <Ionicons name="close" size={designSize(20)} color={Studently.color.ink} />
        </Pressable>
      </View>

      <ScrollView
        style={styles.bodyScroll}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        {isMaintenance ? <MaintenanceReadOnlyNotice /> : null}

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Term</Text>
          <View style={styles.pillRow}>
            {SEASONS.map((opt) => {
              const active = season === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  testID={`semester-season-${opt.value}`}
                  onPress={() => applyTermDefaults(opt.value, year)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  style={({ pressed }) => [
                    styles.seasonPill,
                    active && styles.seasonPillActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.seasonPillText,
                      active && styles.seasonPillTextActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                  <Text
                    style={[
                      styles.seasonPillHint,
                      active && styles.seasonPillHintActive,
                    ]}
                  >
                    {opt.hint}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Year</Text>
          <View style={styles.yearRow}>
            {yearOptions.map((y) => {
              const active = year === y;
              return (
                <Pressable
                  key={y}
                  testID={`semester-year-${y}`}
                  onPress={() => applyTermDefaults(season, y)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  style={({ pressed }) => [
                    styles.yearPill,
                    active && styles.yearPillActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.yearPillText,
                      active && styles.yearPillTextActive,
                    ]}
                  >
                    {y}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {duplicateTerm ? (
          <View style={styles.warnBox}>
            <Ionicons name="information-circle-outline" size={16} color="#92400E" />
            <Text style={styles.warnText}>
              You already have a {defaultSemesterDates(season, year).label} semester. Pick another term or switch to it from the semester dropdown.
            </Text>
          </View>
        ) : null}

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Semester label</Text>
          <TextInput
            testID="semester-label-input"
            value={label}
            onChangeText={setLabel}
            placeholder="Fall 2026"
            placeholderTextColor={Studently.color.inkFaint}
            editable={!isMaintenance && !busy}
            style={styles.input}
          />
        </View>

        <View style={styles.dateRow}>
          <View style={styles.dateCol}>
            <Text style={styles.fieldLabel}>Starts on</Text>
            <TextInput
              testID="semester-starts-input"
              value={startsOn}
              onChangeText={setStartsOn}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={Studently.color.inkFaint}
              editable={!isMaintenance && !busy}
              style={[styles.input, styles.tabularInput]}
            />
            <Text style={styles.dateHint}>
              {startPreview ?? "Use YYYY-MM-DD"}
            </Text>
          </View>
          <View style={styles.dateCol}>
            <Text style={styles.fieldLabel}>Ends on</Text>
            <TextInput
              testID="semester-ends-input"
              value={endsOn}
              onChangeText={setEndsOn}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={Studently.color.inkFaint}
              editable={!isMaintenance && !busy}
              style={[styles.input, styles.tabularInput]}
            />
            <Text style={styles.dateHint}>
              {endPreview ?? "Use YYYY-MM-DD"}
            </Text>
          </View>
        </View>

        <View style={styles.switchRow}>
          <View style={styles.switchCopy}>
            <Text style={styles.switchTitle}>Make this my active semester</Text>
            <Text style={styles.switchSub}>
              Active semester courses appear in your Campus Calendar. Previous semesters stay saved as view-only.
            </Text>
          </View>
          <SquishSwitch
            testID="semester-set-active-switch"
            accessibilityLabel="Make this my active semester"
            value={setActive}
            onValueChange={setSetActive}
            disabled={isMaintenance || busy}
            colors={{
              track: "#D1D5DB",
              trackOn: "#C92A35",
              thumb: "#FFFFFF",
              thumbOn: "#FFFFFF",
            }}
          />
        </View>

        {validationError || errorMessage ? (
          <View testID="new-semester-error" style={styles.errorBox}>
            <Text style={styles.errorText}>{validationError ?? errorMessage}</Text>
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        <Pressable
          onPress={onClose}
          disabled={busy}
          accessibilityRole="button"
          style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
        >
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
        <Pressable
          testID="new-semester-submit"
          onPress={handleSubmit}
          disabled={isMaintenance || busy || duplicateTerm}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.submitBtn,
            (isMaintenance || busy || duplicateTerm) && styles.submitBtnDisabled,
            pressed && styles.pressed,
          ]}
        >
          {busy ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.submitText}>Create semester</Text>
          )}
        </Pressable>
      </View>
    </View>
  );

  // On web, portal BELOW CampusTopNav so DesktopScaleToggle stays completely visible.
  if (Platform.OS === "web") {
    if (!portalRoot) return null;
    const webTopStyle = {
      top: `calc(var(--sk-offline-bar-h, 0px) + var(--sk-service-bar-h, 0px) + ${designSize(WEB_NAV_HEIGHT)}px)`,
    } as object;

    return createPortal(
      <View style={[styles.webOverlay, webTopStyle]}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityLabel="Close dialog"
        />
        <View style={styles.webCenter}>{dialog}</View>
      </View>,
      portalRoot,
    );
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.nativeOverlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.webCenter}>{dialog}</View>
      </View>
    </Modal>
  );
}

const webCursor = Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null;

const baseStyles = StyleSheet.create({
  webOverlay: {
    position: "fixed" as unknown as "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 240,
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  nativeOverlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(18, 24, 38, 0.42)",
  },
  webCenter: {
    width: "100%",
    maxWidth: 480,
    maxHeight: "100%",
    zIndex: 2,
  },
  card: {
    width: "100%",
    maxHeight: "100%",
    backgroundColor: Studently.color.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Studently.color.border,
    overflow: "hidden",
    ...(Platform.OS === "web"
      ? ({ boxShadow: "0 20px 48px rgba(18, 24, 38, 0.22)" } as object)
      : {
          shadowColor: "#121826",
          shadowOpacity: 0.2,
          shadowRadius: 24,
          shadowOffset: { width: 0, height: 10 },
          elevation: 12,
        }),
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#EEF0F4",
  },
  headerCopy: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.3,
    color: Studently.color.ink,
  },
  subtitle: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    lineHeight: 18,
    color: Studently.color.inkMuted,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Studently.color.surfaceMuted,
    ...webCursor,
  },
  bodyScroll: {
    flexGrow: 0,
  },
  body: {
    padding: 20,
    gap: 16,
  },
  field: {
    gap: 7,
  },
  fieldLabel: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13,
    lineHeight: 18,
    color: Studently.color.ink,
  },
  pillRow: {
    flexDirection: "row",
    gap: 8,
  },
  seasonPill: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: Studently.color.surface,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: "center",
    gap: 2,
    ...webCursor,
  },
  seasonPillActive: {
    borderColor: Studently.color.primary,
    backgroundColor: Studently.color.primaryMist,
  },
  seasonPillText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: Studently.color.ink,
  },
  seasonPillTextActive: {
    color: "#A81E29",
  },
  seasonPillHint: {
    fontFamily: Studently.type.body,
    fontSize: 11,
    color: Studently.color.inkMuted,
    fontVariant: ["tabular-nums"],
  },
  seasonPillHintActive: {
    color: "#932833",
  },
  yearRow: {
    flexDirection: "row",
    gap: 8,
  },
  yearPill: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: Studently.color.surface,
    alignItems: "center",
    justifyContent: "center",
    ...webCursor,
  },
  yearPillActive: {
    backgroundColor: Studently.color.ink,
    borderColor: Studently.color.ink,
  },
  yearPillText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: Studently.color.ink,
    fontVariant: ["tabular-nums"],
  },
  yearPillTextActive: {
    color: "#FFFFFF",
  },
  warnBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FCD34D",
  },
  warnText: {
    flex: 1,
    fontFamily: Studently.type.bodyMedium,
    fontSize: 12.5,
    lineHeight: 18,
    color: "#92400E",
  },
  input: {
    minHeight: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: Studently.type.body,
    fontSize: 14,
    color: Studently.color.ink,
  },
  tabularInput: {
    fontVariant: ["tabular-nums"],
  },
  dateRow: {
    flexDirection: "row",
    gap: 12,
  },
  dateCol: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  dateHint: {
    fontFamily: Studently.type.body,
    fontSize: 11.5,
    color: Studently.color.inkMuted,
    fontVariant: ["tabular-nums"],
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#FAFBFD",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  switchCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  switchTitle: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 13.5,
    color: Studently.color.ink,
  },
  switchSub: {
    fontFamily: Studently.type.body,
    fontSize: 12,
    lineHeight: 17,
    color: Studently.color.inkMuted,
  },
  errorBox: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  errorText: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 13,
    lineHeight: 18,
    color: "#991B1B",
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
    paddingHorizontal: 16,
    borderRadius: 10,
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
  submitBtn: {
    minHeight: 44,
    minWidth: 136,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: "#C92A35",
    alignItems: "center",
    justifyContent: "center",
    ...webCursor,
  },
  submitBtnDisabled: {
    opacity: 0.48,
  },
  submitText: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    color: "#FFFFFF",
  },
  pressed: {
    opacity: 0.85,
  },
});
