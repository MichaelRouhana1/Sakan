import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo, ActivityIndicator, Animated, Easing, findNodeHandle, Keyboard, KeyboardAvoidingView,
  Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput,
  useWindowDimensions, View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LText } from "@/components/lister/Typography";
import { DraftRestoreBanner } from "@/components/forms/DraftRestoreBanner";
import { DatePicker } from "@/components/listings/create/DatePicker";
import { todayIsoDate } from "@/components/listings/create/dateValue";
import { WhatsAppMessagePreview } from "@/components/listings/detail/WhatsAppMessagePreview";
import { Studently } from "@/constants/theme";
import { useNetwork } from "@/features/network/NetworkProvider";
import { formatDraftAge } from "@/lib/formDraftStorage";
import { WHATSAPP_GREEN } from "@/lib/whatsapp";
import type { WhatsAppInquiryController } from "@/features/listings/useWhatsAppInquiry";
import { useReducedMotion } from "@/lib/useReducedMotion";
import type { WhatsAppInquiryAnswers } from "@/lib/whatsapp";

/** Same height for every question so the date step does not grow the sheet. */
const QUESTION_SHEET_HEIGHT = 360;

const FIELDS: { key: keyof WhatsAppInquiryAnswers; label: string; placeholder: string }[] = [
  { key: "moveInDate", label: "Move-in date", placeholder: "Select move-in date" },
  { key: "household", label: "Who’s moving in (count / students or work)", placeholder: "e.g. 2 students" },
  { key: "rentAcceptance", label: "OK with listed rent + what’s included?", placeholder: "e.g. Yes, or ask about utilities" },
];

export function WhatsAppInquirySheet({ inquiry }: { inquiry: WhatsAppInquiryController }) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { isOffline } = useNetwork();
  const reducedMotion = useReducedMotion();
  const heading = useRef<View>(null);
  const dialogRef = useRef<View>(null);
  const slide = useRef(new Animated.Value(0)).current;
  const shownRef = useRef(false);
  const [presented, setPresented] = useState(false);
  const desktop = Platform.OS === "web" && width >= 900;
  const [step, setStep] = useState(0);
  const field = FIELDS[step];
  const title = field ? "Introduce yourself" : "Message preview";
  const {
    listing,
    visible,
    close,
    answers,
    setAnswer,
    message,
    underOffer,
    isOpening,
    error,
    submit,
    pendingDraft,
    continueDraft,
    startOverDraft,
  } = inquiry;
  const primaryDisabled = isOpening || (!field && isOffline);

  useEffect(() => {
    if (Platform.OS !== "web" || !visible) return;
    // RN Web's outer Modal trap can focus its wrapper at the tab boundary.
    // Keep keyboard navigation on the actual dialog's visible controls instead.
    const containTab = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const dialog = dialogRef.current as unknown as HTMLElement | null;
      if (!dialog || dialog.querySelector('[aria-expanded="true"]')) return;
      const controls = Array.from(dialog.querySelectorAll<HTMLElement>(
        'button, input, textarea, select, a[href], [tabindex]',
      )).filter((node) => node.tabIndex >= 0 && !node.hasAttribute("disabled") &&
        node.getAttribute("aria-disabled") !== "true" && node.getClientRects().length > 0);
      const index = controls.indexOf(document.activeElement as HTMLElement);
      if (index < 0 || (!event.shiftKey && index === controls.length - 1) || (event.shiftKey && index === 0)) {
        event.preventDefault();
        const next = event.shiftKey ? controls.at(-1) : controls[0];
        (next ?? (heading.current as unknown as HTMLElement | null))?.focus();
      }
    };
    document.addEventListener("keydown", containTab, true);
    return () => document.removeEventListener("keydown", containTab, true);
  }, [visible]);

  function focusHeading() {
    if (Platform.OS === "web") {
      (heading.current as unknown as HTMLElement | null)?.focus();
    } else {
      const node = findNodeHandle(heading.current);
      if (node) AccessibilityInfo.setAccessibilityFocus(node);
    }
  }

  useEffect(() => {
    if (!visible) setStep(0);
    else focusHeading();
  }, [visible, step]);

  useEffect(() => {
    if (visible) {
      shownRef.current = true;
      slide.setValue(reducedMotion ? 1 : 0);
      setPresented(true);
      if (reducedMotion) return;
      const arrive = Animated.timing(slide, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      });
      const frame = requestAnimationFrame(() => arrive.start());
      return () => cancelAnimationFrame(frame);
    }
    if (!shownRef.current) return;
    slide.stopAnimation();
    if (reducedMotion) {
      slide.setValue(0);
      shownRef.current = false;
      setPresented(false);
      return;
    }
    Animated.timing(slide, {
      toValue: 0,
      duration: 220,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (!finished) return;
      shownRef.current = false;
      setPresented(false);
    });
  }, [visible, reducedMotion, slide]);

  function goTo(next: number) {
    Keyboard.dismiss();
    setStep(next);
  }

  const travel = slide.interpolate({
    inputRange: [0, 1],
    outputRange: [height, 0],
  });

  return (
    <Modal visible={presented} transparent animationType="none" onRequestClose={close} onShow={focusHeading} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={[styles.overlay, desktop && !!field && styles.desktopOverlay]}>
        <Animated.View pointerEvents="none" style={[styles.backdrop, { opacity: slide }]} />
        <Pressable testID="whatsapp-inquiry-backdrop" onPress={close} accessible={false} focusable={false} style={styles.backdropHit} />
        <Animated.View
          style={[
            styles.sheetLift,
            { transform: [{ translateY: travel }] },
            field
              ? [
                  styles.questionSheet,
                  desktop && styles.desktopSheet,
                  {
                    height: designSize(QUESTION_SHEET_HEIGHT),
                    maxHeight: height - Math.max(insets.top, 16) - (desktop ? 32 : 0),
                  },
                ]
              : [styles.fullPage, { paddingTop: insets.top }],
          ]}
        >
        <View
          ref={dialogRef}
          testID="whatsapp-inquiry-dialog"
          accessibilityViewIsModal
          role="dialog"
          accessibilityLabel={title}
          style={[
            styles.sheet,
            field ? styles.questionClip : styles.fullPageClip,
            { paddingBottom: Math.max(insets.bottom, 12) },
          ]}
        >
          {!desktop && field && <View accessible={false} style={styles.handle} />}
          <View style={[styles.header, !field && styles.previewHeader]}>
            {step > 0 && (
              <Pressable accessibilityRole="button" accessibilityLabel="Previous question" disabled={isOpening} onPress={() => goTo(step - 1)} style={styles.close}>
                <Ionicons name="chevron-back" size={designSize(22)} color={Studently.color.ink} />
              </Pressable>
            )}
            <View ref={heading} accessible accessibilityRole="header" accessibilityLabel={field ? `${title}. Question ${step + 1} of ${FIELDS.length}. ${field.label}. Optional.` : "WhatsApp message preview"} tabIndex={-1} style={styles.heading}>
              <LText variant="title" style={!field && styles.previewTitle}>{title}</LText>
              {field && <LText tone="muted" style={styles.subtitle}>Question {step + 1} of {FIELDS.length}</LText>}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close inquiry" onPress={close} style={styles.close}>
              <Ionicons name="close" size={designSize(22)} color={Studently.color.ink} />
            </Pressable>
          </View>
          {field ? (
          <ScrollView key={step} style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
            {pendingDraft ? (
              <DraftRestoreBanner
                subtitle={`We saved your draft note (${formatDraftAge(pendingDraft.savedAt)}).`}
                onContinue={continueDraft}
                onStartOver={startOverDraft}
              />
            ) : null}
            {underOffer && <LText style={styles.note}>This listing is under offer. You can still contact the host.</LText>}
            <View style={styles.field}>
                <View style={styles.labelRow}>
                  <LText nativeID={`inquiry-${field.key}-label`} style={styles.label}>{field.label} <LText variant="caption" tone="muted">(optional)</LText></LText>
                  {field.key === "moveInDate" && !!answers.moveInDate && (
                    <Pressable accessibilityRole="button" accessibilityLabel="Clear move-in date" hitSlop={10} onPress={() => setAnswer("moveInDate", "")}>
                      <LText style={styles.clear}>Clear</LText>
                    </Pressable>
                  )}
                </View>
                {field.key === "moveInDate" ? (
                  <DatePicker
                    testID="whatsapp-inquiry-moveInDate"
                    accessibilityLabel={field.label}
                    value={answers.moveInDate ?? ""}
                    minDate={todayIsoDate()}
                    placeholder={answers.moveInDate || field.placeholder}
                    onChange={(date) => setAnswer("moveInDate", date)}
                    disabled={isOpening}
                    fieldStyle={styles.dateField}
                  />
                ) : (
                  <TextInput
                    testID={`whatsapp-inquiry-${field.key}`}
                    accessibilityLabel={field.label}
                    accessibilityLabelledBy={`inquiry-${field.key}-label`}
                    value={answers[field.key] ?? ""}
                    onChangeText={(value) => setAnswer(field.key, value)}
                    placeholder={field.placeholder}
                    returnKeyType="next"
                    onSubmitEditing={() => goTo(step + 1)}
                    placeholderTextColor={Studently.color.inkMuted}
                    editable={!isOpening}
                    style={styles.input}
                  />
                )}
            </View>
          </ScrollView>
          ) : listing ? (
            <View style={styles.previewFrame}>
              <WhatsAppMessagePreview message={message} listing={listing} />
            </View>
          ) : null}
          <View style={styles.actions}>
            {isOffline ? (
              <LText accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.offlineHint}>
                You’re offline. Connect to open WhatsApp.
              </LText>
            ) : error ? (
              <LText accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{error}</LText>
            ) : null}
            <View style={styles.actionRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Skip — message anyway"
                accessibilityHint="Opens WhatsApp without the answers you entered"
                accessibilityState={{ disabled: isOpening || isOffline }}
                disabled={isOpening || isOffline}
                onPress={() => void submit(true)}
                style={({ pressed }) => [styles.button, styles.skip, pressed && styles.skipPressed, (isOpening || isOffline) && styles.disabled]}
              >
                <LText style={styles.skipText}>Skip</LText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={field ? "Next" : isOffline ? "Open WhatsApp, unavailable while offline" : "Open WhatsApp"}
                accessibilityState={{ disabled: primaryDisabled, busy: isOpening }}
                disabled={primaryDisabled}
                onPress={() => {
                  if (!field) {
                    void submit();
                    return;
                  }
                  if (Platform.OS !== "web") {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
                  }
                  goTo(step + 1);
                }}
                style={({ pressed }) => [styles.button, styles.primary, pressed && styles.primaryPressed, primaryDisabled && styles.disabled]}
              >
                {isOpening ? <ActivityIndicator color={Studently.color.surface} /> : !field && <Ionicons name="logo-whatsapp" size={designSize(20)} color={WHATSAPP_GREEN} />}
                <LText style={styles.primaryText}>{isOpening ? "Opening…" : field ? "Next" : "Open WhatsApp"}</LText>
                {field && !isOpening && <Ionicons name="arrow-forward" size={designSize(18)} color={Studently.color.surface} />}
              </Pressable>
            </View>
          </View>
        </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  desktopOverlay: { justifyContent: "center", alignItems: "center", padding: 24 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: Studently.color.overlay },
  backdropHit: { ...StyleSheet.absoluteFill },
  sheetLift: {
    width: "100%",
    flexShrink: 1,
    backgroundColor: Studently.color.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    shadowColor: "#1A1A1A",
    shadowOffset: { width: 0, height: -12 },
    shadowOpacity: 0.22,
    shadowRadius: 28,
    elevation: 24,
    ...(Platform.OS === "web" ? { boxShadow: "0 -12px 40px rgba(26, 26, 26, 0.22)" } : {}),
  },
  sheet: { width: "100%", flexShrink: 1, backgroundColor: Studently.color.surface, overflow: "hidden" },
  questionClip: { flex: 1, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  fullPageClip: { flex: 1 },
  questionSheet: { flexShrink: 0 },
  desktopSheet: { maxWidth: 580, borderRadius: 24, borderWidth: 1, borderColor: Studently.color.border },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: Studently.color.border, alignSelf: "center", marginTop: 10 },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 8, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16 },
  heading: { flex: 1, minWidth: 0, alignSelf: "center" },
  subtitle: { marginTop: 6, fontSize: 14, lineHeight: 20 },
  close: { width: 44, height: 44, justifyContent: "center", alignItems: "center", borderRadius: 22, backgroundColor: Studently.color.surfaceMuted },
  scroll: { flexShrink: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 20, gap: 16 },
  field: { gap: 7 },
  labelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  label: { flexShrink: 1, fontFamily: Studently.type.bodyMedium, fontSize: 14, lineHeight: 21 },
  clear: { fontSize: 14, color: Studently.color.primary, fontFamily: Studently.type.bodySemi },
  input: { minHeight: 48, borderWidth: 1, borderColor: Studently.color.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 12, backgroundColor: Studently.color.surface, color: Studently.color.ink, fontFamily: Studently.type.body, fontSize: 16 },
  dateField: { marginTop: 0, minHeight: 48, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 12 },
  note: { backgroundColor: Studently.color.warningSoft, color: Studently.color.warning, borderRadius: 10, padding: 12, fontSize: 14 },
  fullPage: { flex: 1, borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  previewHeader: { alignItems: "center", paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 },
  previewTitle: { textAlign: "center", fontSize: 19, lineHeight: 25 },
  previewFrame: { flex: 1 },
  error: { color: Studently.color.danger, backgroundColor: Studently.color.dangerSoft, padding: 12, borderRadius: 10, marginBottom: 10 },
  offlineHint: { color: Studently.color.inkMuted, backgroundColor: Studently.color.surfaceMuted, padding: 10, borderRadius: 10, marginBottom: 10, fontSize: 13 },
  actions: { borderTopWidth: 1, borderTopColor: Studently.color.border, paddingHorizontal: 20, paddingTop: 14 },
  actionRow: { flexDirection: "row", gap: 12, width: "100%", maxWidth: 540, alignSelf: "center" },
  button: { minHeight: 50, paddingHorizontal: 8, paddingVertical: 12, borderRadius: 12, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8 },
  primary: { flex: 2, backgroundColor: Studently.color.ink },
  primaryPressed: { opacity: 0.84 },
  primaryText: { flexShrink: 1, color: Studently.color.surface, textAlign: "center", fontFamily: Studently.type.bodySemi, fontSize: 16 },
  disabled: { opacity: 0.65 },
  skip: { flex: 1, borderWidth: 1, borderColor: Studently.color.border },
  skipPressed: { backgroundColor: Studently.color.surfaceMuted },
  skipText: { color: Studently.color.ink, fontFamily: Studently.type.bodySemi, fontSize: 16 },
});
