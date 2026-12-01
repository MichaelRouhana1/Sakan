import { Ionicons } from "@expo/vector-icons";
import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  DMSans_700Bold,
} from "@expo-google-fonts/dm-sans";
import { useFonts } from "expo-font";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import axios from "axios";
import { LButton } from "@/components/lister/Button";
import { LText } from "@/components/lister/Typography";
import { ConnectionErrorState } from "@/components/network/ConnectionErrorState";
import { MaintenanceReadOnlyNotice } from "@/components/network/MaintenanceNotice";
import { FormScreenSkeleton } from "@/components/network/SkeletonPulse";
import { DraftRestoreBanner } from "@/components/forms/DraftRestoreBanner";
import { NETWORK_COPY } from "@/features/network/networkConfig";
import { useNetwork } from "@/features/network/NetworkProvider";
import { useServiceStatus } from "@/features/network/ServiceStatusProvider";
import { useConnectionLoadState } from "@/features/network/useConnectionLoadState";
import { formatDraftAge } from "@/lib/formDraftStorage";
import { classifyRequestError } from "@/lib/networkError";
import { isMaintenanceModeError } from "@/lib/serviceStatusBridge";
import { CreateStepAmenities } from "@/components/listings/create/CreateStepAmenities";
import { CreateStepContact } from "@/components/listings/create/CreateStepContact";
import { CreateStepCopy } from "@/components/listings/create/CreateStepCopy";
import { CreateStepLocation } from "@/components/listings/create/CreateStepLocation";
import { CreateStepPhotos } from "@/components/listings/create/CreateStepPhotos";
import { CreateStepPricing } from "@/components/listings/create/CreateStepPricing";
import { CreateStepReview } from "@/components/listings/create/CreateStepReview";
import { CreateStepRules } from "@/components/listings/create/CreateStepRules";
import { CreateStepSpecs } from "@/components/listings/create/CreateStepSpecs";
import { CreateStepType } from "@/components/listings/create/CreateStepType";
import {
  PhotoDragScrollContext,
  usePhotoDragScrollController,
} from "@/components/listings/photoDragScroll";
import { HOST_LISTINGS_PATH } from "@/constants/hostRoutes";
import { LISTING_FORM_SECTIONS } from "@/constants/listingWizard";
import { Lister } from "@/constants/listerTheme";
import { openNewCreateListing } from "@/features/auth/useEnsureSession";
import { useListingForm } from "@/features/listings/forms/ListingFormContext";
import type { CreateListingDraft } from "@/features/listings/create/draft";
import { listingFormIssues } from "@/features/listings/create/validators";
import { useEditListingMeta } from "@/features/listings/edit/EditListingProvider";
import { applyLockedBaseline } from "@/features/listings/edit/mapListingToDraft";
import { premiumClaimsChanged } from "@/features/listings/edit/premiumUtilityClaims";
import { useArchiveListing } from "@/features/listings/useArchiveListing";
import { useUpdateListing } from "@/features/listings/useUpdateListing";
import {
  EditPanelDismiss,
  EditPanelHeader,
  UnitLockedChip,
} from "@/components/listings/edit/EditPanelHeader";
import { chipLabel, SectionPills } from "@/components/listings/edit/SectionPills";
import type { HostEditSection } from "@/constants/hostRoutes";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { safeBack } from "@/lib/safeBack";

const SECTIONS = [
  CreateStepType,
  CreateStepLocation,
  CreateStepSpecs,
  CreateStepAmenities,
  CreateStepRules,
  CreateStepPhotos,
  CreateStepPricing,
  CreateStepCopy,
  CreateStepContact,
  CreateStepReview,
];

type Props = {
  listingId: string;
  /** Page is the native screen. Panel is the host listings drawer. */
  layout?: "page" | "panel";
  onClose?: () => void;
  /** Scroll to photos, rent, or the pin when opened from a host next step. */
  initialSection?: HostEditSection | null;
};

export function EditListingScreen({
  listingId,
  layout = "page",
  onClose,
  initialSection = null,
}: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const [fontsLoaded] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
  });
  const insets = useSafeAreaInsets();
  const { isOnline, reportOfflineFailure } = useNetwork();
  const { isMaintenance } = useServiceStatus();
  const meta = useEditListingMeta();
  const connection = useConnectionLoadState({
    isLoading: meta.loading,
    isError: meta.isError,
    error: meta.error,
    fetchStatus: meta.fetchStatus,
    hasData: meta.hasData,
    onRetry: () => meta.refetch(),
    claimPersistentToast: layout === "page",
  });
  const { draft, setShowValidation } = useListingForm();
  const update = useUpdateListing(listingId);
  const archive = useArchiveListing();
  const reduced = useReducedMotion();
  const scrollRef = useRef<ScrollView>(null);
  const dragScroll = usePhotoDragScrollController(scrollRef);
  const offsets = useRef<Record<string, number>>({});
  const heights = useRef<Record<string, number>>({});
  const activeRef = useRef(LISTING_FORM_SECTIONS[0].id);
  const scrollingTo = useRef<string | null>(null);
  const scrollY = useRef(0);
  const maxScroll = useRef(Number.POSITIVE_INFINITY);
  const jumpToken = useRef(0);
  const userDragging = useRef(false);
  const [active, setActive] = useState<string>(LISTING_FORM_SECTIONS[0].id);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [needsDisclaimer, setNeedsDisclaimer] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [claimBaseline, setClaimBaseline] = useState<CreateListingDraft | null>(
    null,
  );

  useEffect(() => {
    if (meta.baseline && !claimBaseline) setClaimBaseline(meta.baseline);
  }, [meta.baseline, claimBaseline]);

  useEffect(() => {
    if (!initialSection || !fontsLoaded || meta.loading) return;
    let frames = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const attempt = () => {
      frames += 1;
      if (offsets.current[initialSection] != null) {
        jumpTo(initialSection);
        return;
      }
      if (frames < 30) timer = setTimeout(attempt, 50);
    };
    timer = setTimeout(attempt, 50);
    return () => {
      if (timer != null) clearTimeout(timer);
    };
    // jumpTo reads layout refs. Re-running it on every render would fight the scroll spy.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSection, listingId, fontsLoaded, meta.loading]);

  function syncActive(id: string) {
    if (activeRef.current === id) return;
    activeRef.current = id;
    setActive(id);
  }

  function destinationFor(id: string) {
    const raw = Math.max(0, (offsets.current[id] ?? 0) - 8);
    return Math.min(raw, maxScroll.current);
  }

  function jumpTo(id: string) {
    const y = destinationFor(id);
    const token = ++jumpToken.current;
    syncActive(id);
    if (Math.abs(scrollY.current - y) <= 2) {
      scrollingTo.current = null;
      return;
    }
    // Hold the clicked pill until the scroll actually arrives. Releasing early
    // lets the spy select the section just above the target, then correct itself.
    scrollingTo.current = id;
    scrollRef.current?.scrollTo({ y, animated: !reduced });
    setTimeout(() => {
      if (jumpToken.current === token && scrollingTo.current === id) {
        scrollingTo.current = null;
      }
    }, 1400);
  }

  function sectionAt(y: number, native: NativeScrollEvent): string {
    const { contentSize, layoutMeasurement } = native;
    const maxScroll = Math.max(0, contentSize.height - layoutMeasurement.height);
    const atEnd = maxScroll > 0 && y >= maxScroll - 4;
    if (atEnd) return LISTING_FORM_SECTIONS[LISTING_FORM_SECTIONS.length - 1].id;
    const marker = y + 28;
    let next = LISTING_FORM_SECTIONS[0].id;
    for (const step of LISTING_FORM_SECTIONS) {
      const top = offsets.current[step.id];
      if (top != null && top <= marker) next = step.id;
    }
    return next;
  }

  function onFormScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const y = event.nativeEvent.contentOffset.y;
    const { contentSize, layoutMeasurement } = event.nativeEvent;
    scrollY.current = y;
    if (layoutMeasurement.height > 0) {
      maxScroll.current = Math.max(0, contentSize.height - layoutMeasurement.height);
    }
    const pending = scrollingTo.current;
    if (pending) {
      if (Math.abs(y - destinationFor(pending)) > 2) return;
      scrollingTo.current = null;
      return;
    }
    syncActive(sectionAt(y, event.nativeEvent));
  }

  function leave() {
    if (onClose) {
      onClose();
      return;
    }
    if (Platform.OS === "web") {
      router.replace(HOST_LISTINGS_PATH as never);
      return;
    }
    safeBack("/(poster)/(tabs)" as never);
  }

  async function save(acknowledged = false) {
    if (isMaintenance) return;
    setSaved(false);
    const issues = listingFormIssues(draft);
    if (issues.length > 0) {
      setShowValidation(true);
      setNeedsDisclaimer(false);
      setError(issues[0]?.messages[0] ?? "Check the highlighted fields.");
      jumpTo(LISTING_FORM_SECTIONS[issues[0].step].id);
      return;
    }
    const payload =
      meta.structuralLocked && meta.baseline
        ? applyLockedBaseline(draft, meta.baseline)
        : draft;
    if (
      claimBaseline &&
      premiumClaimsChanged(claimBaseline, payload) &&
      !acknowledged
    ) {
      setNeedsDisclaimer(true);
      setError(null);
      return;
    }
    setNeedsDisclaimer(false);
    setError(null);
    try {
      await update.mutateAsync(payload);
      await meta.clearLocalDraft();
      meta.markSavedBaseline(payload);
      setClaimBaseline(payload);
      setSaved(true);
    } catch (err) {
      if (isMaintenanceModeError(err)) {
        setError(null);
        return;
      }
      const kind = classifyRequestError(err, isOnline);
      if (kind === "offline" || kind === "server_error") {
        reportOfflineFailure({
          force: true,
          message:
            kind === "offline"
              ? NETWORK_COPY.toastOffline
              : NETWORK_COPY.toastServer,
          onRetry: () => {
            void save(acknowledged);
          },
        });
        setError(
          kind === "offline"
            ? NETWORK_COPY.toastOffline
            : NETWORK_COPY.toastServer,
        );
        return;
      }
      if (axios.isAxiosError(err)) {
        const code = err.response?.data?.error?.code;
        const message = err.response?.data?.error?.message;
        if (code === "STRUCTURAL_FIELDS_LOCKED") {
          setError(
            message ??
              "Structural fields are locked. Need a different unit? Archive this listing and post again.",
          );
          return;
        }
        setError(message ?? "Could not save. Check the form and try again.");
        return;
      }
      setError(err instanceof Error ? err.message : "Could not save.");
    }
  }

  async function archiveAndRepost() {
    try {
      await archive.mutateAsync(listingId);
      openNewCreateListing(router);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not archive.");
    }
  }

  const panel = layout === "panel";

  if (!fontsLoaded || connection.phase === "skeleton") {
    return (
      <View style={[styles.screen, panel && styles.screenPanel]}>
        {panel ? <EditPanelDismiss onClose={leave} /> : null}
        <ScrollView contentContainerStyle={styles.skeletonScroll}>
          <FormScreenSkeleton rows={4} />
        </ScrollView>
      </View>
    );
  }

  if (
    connection.phase === "offline_error" ||
    connection.phase === "server_error"
  ) {
    return (
      <View style={[styles.screen, panel && styles.screenPanel]}>
        {panel ? <EditPanelDismiss onClose={leave} /> : null}
        <ScrollView contentContainerStyle={styles.skeletonScroll}>
          <ConnectionErrorState
            compact={panel}
            variant={
              connection.phase === "offline_error" ? "offline" : "server_error"
            }
            onAction={() => void connection.handleRetry()}
          />
        </ScrollView>
      </View>
    );
  }

  if (connection.phase === "client_error" || meta.missing || meta.forbidden) {
    return (
      <View style={[styles.screen, panel && styles.screenPanel]}>
        {panel ? <EditPanelDismiss onClose={leave} /> : null}
        <View style={[styles.center, panel && styles.panelMessage]}>
          <LText variant="title">Listing not found</LText>
          <LButton label="Back to listings" variant="secondary" onPress={leave} style={styles.gap} />
        </View>
      </View>
    );
  }

  if (meta.notLive) {
    return (
      <View style={[styles.screen, panel && styles.screenPanel]}>
        {panel ? <EditPanelDismiss onClose={leave} /> : null}
        <View style={[styles.center, panel && styles.panelMessage]}>
          <LText variant="title">Only live listings can be edited here</LText>
          <LText variant="body" tone="muted" style={styles.centerCopy}>
            Finish a draft in the create flow, or archive a rented unit and post it again.
          </LText>
          <LButton label="Back to listings" variant="secondary" onPress={leave} />
        </View>
      </View>
    );
  }
  const statusLine = error
    ? error
    : needsDisclaimer
      ? "Inaccurate utility claims can get this listing removed without a refund."
      : saved
        ? "Saved. No post credit used."
        : "Doesn't use a post credit.";

  return (
    <View
      style={[
        styles.screen,
        panel && styles.screenPanel,
        { paddingTop: panel ? 0 : Platform.OS === "web" ? 12 : insets.top },
      ]}
    >
      {panel ? (
        <EditPanelHeader
          structuralOpen={!meta.structuralLocked}
          tone={
            error ? "error" : needsDisclaimer ? "disclaimer" : saved ? "saved" : "idle"
          }
          message={statusLine}
          pending={update.isPending}
          saveDisabled={isMaintenance}
          confirmArchive={confirmArchive}
          archivePending={archive.isPending}
          onRequestArchive={() => setConfirmArchive(true)}
          onArchive={() => void archiveAndRepost()}
          onClose={leave}
          onSave={() => void save(needsDisclaimer)}
        />
      ) : (
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to listings"
            onPress={leave}
            style={({ pressed, hovered }) => [
              styles.back,
              hovered && styles.backHover,
              pressed && styles.backPressed,
            ]}
          >
            <Ionicons name="chevron-back" size={designSize(20)} color={Lister.color.ink} />
          </Pressable>
          <View style={styles.topCopy}>
            <LText variant="caption" tone="muted">
              Edit listing
            </LText>
            <LText variant="subtitle" numberOfLines={1} style={styles.headerTitle}>
              {meta.title}
            </LText>
            <LText
              variant="caption"
              tone={error ? "danger" : "muted"}
              numberOfLines={error ? 2 : 1}
            >
              {statusLine}
            </LText>
          </View>
          {meta.structuralLocked ? (
            <UnitLockedChip
              confirmArchive={confirmArchive}
              archivePending={archive.isPending}
              onRequestArchive={() => setConfirmArchive(true)}
              onArchive={() => void archiveAndRepost()}
            />
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              isMaintenance
                ? "Saving is paused during maintenance"
                : needsDisclaimer
                  ? "Confirm and save listing"
                  : "Save changes"
            }
            accessibilityState={{ disabled: update.isPending || isMaintenance }}
            disabled={update.isPending || isMaintenance}
            onPress={() => void save(needsDisclaimer)}
            style={({ pressed, hovered }) => [
              styles.saveBtn,
              hovered && !update.isPending && !isMaintenance && styles.saveBtnHover,
              pressed && !isMaintenance && styles.saveBtnPressed,
              (update.isPending || isMaintenance) && styles.saveBtnBusy,
            ]}
          >
            {update.isPending ? (
              <ActivityIndicator color={Lister.color.surface} size="small" />
            ) : (
              <LText variant="caption" style={styles.saveLabel}>
                {needsDisclaimer ? "Confirm" : "Save"}
              </LText>
            )}
          </Pressable>
        </View>
      )}

      {!meta.structuralLocked && !panel ? (
        <View style={styles.openBanner}>
          <Ionicons name="time-outline" size={designSize(18)} color={Lister.color.primary} />
          <LText variant="caption" style={styles.openCopy}>
            First day after publish: you can still correct the floor, beds, or pin. After that, those fields lock to this unit.
          </LText>
        </View>
      ) : null}

      <SectionPills activeId={active} onSelect={jumpTo} />

      <PhotoDragScrollContext.Provider value={dragScroll.api}>
      <ScrollView
        ref={dragScroll.scrollRef}
        style={styles.formScroll}
        contentContainerStyle={panel ? styles.scrollPanel : styles.scroll}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onLayout={dragScroll.measureViewport}
        onContentSizeChange={dragScroll.onContentSizeChange}
        onTouchStart={() => {
          userDragging.current = true;
        }}
        onTouchEnd={() => {
          userDragging.current = false;
        }}
        onTouchCancel={() => {
          userDragging.current = false;
        }}
        onScrollBeginDrag={() => {
          // Web fires this when a programmatic smooth scroll stops, which was
          // dropping the lock a moment early and selecting the section above.
          if (!userDragging.current) return;
          scrollingTo.current = null;
        }}
        onScroll={(event) => {
          dragScroll.onScroll(event);
          onFormScroll(event);
        }}
      >
        {isMaintenance ? (
          <View style={{ paddingHorizontal: panel ? 20 : 16, paddingTop: 12 }}>
            <MaintenanceReadOnlyNotice />
          </View>
        ) : null}
        {meta.pendingLocalDraft ? (
          <View style={{ paddingHorizontal: panel ? 20 : 16, paddingTop: 12 }}>
            <DraftRestoreBanner
              subtitle={`We saved your unsaved edits (${formatDraftAge(meta.pendingLocalDraft.savedAt)}).`}
              onContinue={meta.continueLocalDraft}
              onStartOver={meta.discardLocalDraft}
            />
          </View>
        ) : null}
        {LISTING_FORM_SECTIONS.map((step, index) => {
          const Step = SECTIONS[index];
          return (
            <View
              key={step.id}
              nativeID={`edit-${step.id}`}
              onLayout={(event) => {
                offsets.current[step.id] = event.nativeEvent.layout.y;
                heights.current[step.id] = event.nativeEvent.layout.height;
              }}
              style={[styles.section, panel && styles.sectionPanel]}
            >
              <LText variant="title" style={[styles.sectionTitle, panel && styles.sectionTitlePanel]}>
                {chipLabel(step.id)}
              </LText>
              <LText variant="caption" tone="muted" style={styles.sectionSub}>
                {step.subtitle}
              </LText>
              <Step />
            </View>
          );
        })}
      </ScrollView>
      </PhotoDragScrollContext.Provider>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  screen: {
    flex: 1,
    minHeight: 0,
    backgroundColor: Lister.color.bg,
  },
  screenPanel: {
    height: "100%",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: Lister.color.bg,
    gap: 12,
  },
  centerCopy: {
    textAlign: "center",
    maxWidth: 420,
  },
  panelMessage: {
    justifyContent: "flex-start",
    paddingTop: 28,
    alignItems: "flex-start",
    paddingHorizontal: 20,
  },
  gap: { marginTop: 8 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
    zIndex: 8,
  },
  back: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Lister.color.bg,
    cursor: "pointer",
  },
  backHover: {
    backgroundColor: Lister.color.primaryMist,
  },
  backPressed: {
    opacity: 0.7,
  },
  topCopy: { flex: 1, minWidth: 0 },
  headerTitle: {
    fontFamily: Lister.type.display,
  },
  openBanner: {
    marginHorizontal: 16,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Lister.radius.md,
    backgroundColor: Lister.color.primaryMist,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },
  openCopy: { flex: 1 },
  formScroll: {
    flex: 1,
    minHeight: 0,
  },
  scroll: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    gap: 16,
    maxWidth: 860,
    width: "100%",
    alignSelf: "center",
  },
  scrollPanel: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 40,
    gap: 12,
    width: "100%",
  },
  section: {
    backgroundColor: Lister.color.surface,
    borderRadius: Lister.radius.lg,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Lister.color.border,
    gap: 8,
  },
  sectionTitle: {
    fontFamily: Lister.type.display,
    fontSize: 22,
    lineHeight: 28,
  },
  sectionTitlePanel: {
    fontSize: 20,
    lineHeight: 26,
  },
  sectionPanel: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  sectionSub: { marginBottom: 2 },
  saveBtn: {
    height: 34,
    minWidth: 72,
    marginTop: 2,
    paddingHorizontal: 16,
    borderRadius: Lister.radius.pill,
    backgroundColor: Lister.color.primary,
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
  },
  saveBtnHover: {
    backgroundColor: Lister.color.primaryDeep,
  },
  saveBtnPressed: {
    opacity: 0.88,
  },
  saveBtnBusy: {
    opacity: 0.6,
  },
  saveLabel: {
    color: Lister.color.surface,
    fontFamily: Lister.type.bodySemi,
  },
  skeletonScroll: {
    flexGrow: 1,
    padding: 20,
  },
});
