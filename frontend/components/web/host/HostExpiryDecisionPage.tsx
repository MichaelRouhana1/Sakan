import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { PromotionAction } from "./PromotionAction";
import { Ionicons } from "@expo/vector-icons";
import axios from "axios";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ConnectionErrorState } from "@/components/network/ConnectionErrorState";
import { FormScreenSkeleton } from "@/components/network/SkeletonPulse";
import { HostNotificationPreferences } from "@/components/web/host/HostNotificationPreferences";
import { HOST_LISTINGS_PATH } from "@/constants/hostRoutes";
import { Studently } from "@/constants/theme";
import { safeBack } from "@/lib/safeBack";
import {
  useExpiryDecision,
  useSubmitExpiryDecision,
  type ExpiryDecision,
} from "@/features/listings/useExpiryDecision";
import { useConnectionLoadState } from "@/features/network/useConnectionLoadState";
import { useBreakpoint } from "@/lib/breakpoints";
import { formatFreshUsd } from "@/lib/format";
import { resolveMediaUrl } from "@/lib/mediaUrl";

function apiFailure(error: unknown): { status?: number; message?: string } {
  if (!axios.isAxiosError(error)) return {};
  const message = error.response?.data?.error?.message;
  return {
    status: error.response?.status,
    message: typeof message === "string" ? message : undefined,
  };
}

export function HostExpiryDecisionPage({ listingId }: { listingId: string }) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const router = useRouter();
  const params = useLocalSearchParams<{ choice?: string; cycle?: string }>();
  const auth = useAuthSession();
  const compact = useBreakpoint() !== "desktop" || Platform.OS !== "web";
  const query = useExpiryDecision(listingId, auth.isSignedIn);
  const decide = useSubmitExpiryDecision(listingId);
  const hostHome = (Platform.OS === "web" ? HOST_LISTINGS_PATH : "/(poster)/(tabs)") as never;
  const [showImprove, setShowImprove] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const hasSession = auth.isSignedIn || auth.hasClerkSession;
  const statusCode = apiFailure(query.error).status;
  const isClientAuthOrMissing = statusCode === 404 || statusCode === 403;
  const connection = useConnectionLoadState({
    enabled: hasSession,
    isLoading: auth.isLoading || (auth.isSignedIn && query.isLoading) || (auth.hasClerkSession && !auth.isSignedIn),
    isError: query.isError && !isClientAuthOrMissing,
    error: query.error,
    fetchStatus: !auth.isSignedIn && auth.hasClerkSession ? "paused" : query.fetchStatus,
    hasData: Boolean(query.data),
    onRetry: async () => {
      if (!auth.isSignedIn && auth.hasClerkSession) {
        await auth.syncWithBackend().catch(() => null);
      }
      await query.refetch();
    },
  });

  if (!hasSession && !auth.isLoading) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>This listing isn’t available here</Text>
        <Text style={styles.errorBody}>Only the listing owner can open its expiry decision.</Text>
        <ActionButton label="Back to listings" onPress={() => safeBack(hostHome)} />
      </View>
    );
  }
  if (connection.phase === "skeleton" || (auth.isLoading && !hasSession)) {
    return (
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.page, compact && styles.pageCompact]}>
          <FormScreenSkeleton rows={3} />
        </View>
      </ScrollView>
    );
  }
  if (
    connection.phase === "offline_error" ||
    connection.phase === "server_error"
  ) {
    return (
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.page, compact && styles.pageCompact]}>
          <ConnectionErrorState
            variant={
              connection.phase === "offline_error" ? "offline" : "server_error"
            }
            onAction={() => void connection.handleRetry()}
          />
        </View>
      </ScrollView>
    );
  }
  if (connection.phase === "client_error" || !query.data) {
    const message = apiFailure(query.error).message ?? "Couldn’t load this renewal.";
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>Couldn’t open this renewal</Text>
        <Text style={styles.errorBody}>{message}</Text>
        <ActionButton label="Back to listings" onPress={() => router.replace(HOST_LISTINGS_PATH as never)} />
      </View>
    );
  }

  const data = query.data;
  const finalOutcome = data.outcome && data.outcome !== "unknown" ? data.outcome : null;
  const liveAhead = data.listing.status === "active" &&
    new Date(data.cycleExpiresAt).getTime() > Date.now() + 3 * 24 * 60 * 60 * 1000;
  const approachingExpiry = data.listing.status === "active" &&
    new Date(data.cycleExpiresAt).getTime() > Date.now() && !liveAhead;
  const resolvedOutcome = finalOutcome;
  const cover = resolveMediaUrl(data.listing.coverUrl ?? data.listing.photos[0]?.url ?? null);
  const busy = decide.isPending;

  function doRenew() {
    router.push(`/hosting/listing/${listingId}/renew` as never);
  }

  async function choose(decision: ExpiryDecision) {
    setNotice(null);
    try {
      await decide.mutateAsync({ cycleExpiresAt: data.cycleExpiresAt, decision });
      if (decision === "still_available") {
        setNotice("Thanks — confirmed still available. No credit was spent.");
      } else if (decision === "improve") {
        setShowImprove(true);
      } else {
        setNotice(decision === "rented" ? "Thanks — marked as rented." : "Listing taken down.");
      }
    } catch {
      setNotice("Couldn’t save that decision. Please try again.");
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={[styles.page, compact && styles.pageCompact]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to listings"
          onPress={() => safeBack(hostHome)}
          style={styles.back}
        >
          <Ionicons name="arrow-back" size={designSize(18)} color={Studently.color.ink} />
          <Text style={styles.backText}>Your listings</Text>
        </Pressable>

        <View style={[styles.hero, compact && styles.heroCompact]}>
          <View style={[styles.media, compact && styles.mediaCompact]}>
            {cover ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" /> : (
              <View style={styles.placeholder}><Ionicons name="image-outline" size={designSize(32)} color={Studently.color.inkFaint} /></View>
            )}
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.eyebrow}>{data.listing.status === "archived" ? "Off browse" : approachingExpiry ? "Expires soon" : "Expiry check-in"}</Text>
            <Text style={styles.headline}>{resolvedOutcome ? outcomeTitle(resolvedOutcome) : liveAhead ? "Listing is live" : approachingExpiry ? "Still available?" : "Was it rented?"}</Text>
            <Text style={styles.lede}>
              {resolvedOutcome
                ? "This listing cycle is resolved. Its history stays saved for you and the Studently team."
                : liveAhead
                  ? `This listing is active until ${new Date(data.cycleExpiresAt).toLocaleDateString()}. You can renew now or confirm availability.`
                : approachingExpiry
                  ? `It expires ${new Date(data.cycleExpiresAt).toLocaleDateString()}. Renew it now or tell us what changed.`
                : "Tell us what happened. Checking availability spends no credit. Auto-renew, if enabled, runs separately in the final hour before expiry."}
            </Text>
            <View style={styles.listingMeta}>
              <Text style={styles.listingTitle} numberOfLines={2}>{data.listing.title || data.listing.area}</Text>
              <Text style={styles.listingSub}>{data.listing.area} · {formatFreshUsd(data.listing.monthlyRentUsd)}</Text>
            </View>
          </View>
        </View>

        {params.cycle && params.cycle !== data.cycleExpiresAt ? <Text style={styles.errorBody}>This notification is from an older cycle. These are your current unit details.</Text> : null}
        {params.choice && (!params.cycle || params.cycle === data.cycleExpiresAt) ? <Text style={styles.sectionBody}>Please confirm your choice below. Opening this link does not change your unit.</Text> : null}
        {notice ? <View style={styles.notice}><Text style={styles.noticeText}>{notice}</Text></View> : null}

        {resolvedOutcome ? (
          <View style={styles.resolvedCard}>
            <Ionicons name="checkmark-circle" size={designSize(28)} color={Studently.color.primary} />
            <View style={styles.flex}>
              <Text style={styles.cardTitle}>{resolvedOutcome ? outcomeTitle(resolvedOutcome) : "Listing is live"}</Text>
              <Text style={styles.cardBody}>
                {resolvedOutcome
                  ? `Recorded ${data.outcomeAt ? new Date(data.outcomeAt).toLocaleDateString() : "for this cycle"}.`
                  : `Expires ${new Date(data.cycleExpiresAt).toLocaleDateString()}.`}
              </Text>
            </View>
            <ActionButton label="Back to listings" onPress={() => safeBack(hostHome)} small />
          </View>
        ) : (
          <View style={[styles.contentGrid, compact && styles.contentGridCompact]}>
            <View style={styles.actionsCard}>
              <Text style={styles.sectionTitle}>{approachingExpiry ? "Choose what to do" : "Choose what happened"}</Text>
              <Text style={styles.sectionBody}>{approachingExpiry ? "Renew before expiry to keep the listing live." : "The listing is hidden at expiry until you renew it."}</Text>
              <View style={styles.actionStack}>
                <DecisionButton icon="checkmark-circle-outline" label="Yes, still available" detail="Confirms availability. No credit spent." primary onPress={() => void choose("still_available")} disabled={busy} />
                <DecisionButton icon="key-outline" label="Rented" detail="Mark rented and turn off auto-renew" onPress={() => void choose("rented")} disabled={busy} />
                <DecisionButton icon="refresh" label="Renew" detail="Review the new date and confirm 1 post credit" onPress={doRenew} disabled={busy} />
                <DecisionButton icon="archive-outline" label="Archive / take down" detail="Keep the listing saved but hidden" quiet onPress={() => void choose("archive")} disabled={busy} />
              </View>
              {busy ? <ActivityIndicator color={Studently.color.primary} style={styles.busy} /> : null}
            </View>

            <View style={styles.checklistCard}>
              <View style={styles.checklistHeading}>
                <Text style={styles.sectionTitle}>Listing health</Text>
                <View style={styles.scorePill}><Text style={styles.scoreText}>{data.checklist.filter((item) => item.complete).length}/{data.checklist.length} ready</Text></View>
              </View>
              {data.checklist.map((item) => (
                <View key={item.id} style={styles.checkRow}>
                  <Ionicons name={item.complete ? "checkmark-circle" : "alert-circle-outline"} size={designSize(20)} color={item.complete ? Studently.color.primary : Studently.color.warning} />
                  <Text style={styles.checkText}>{item.label}</Text>
                </View>
              ))}
              {(showImprove || data.intent === "improve") ? (
                <View style={styles.editNote}>
                  <Text style={styles.editNoteTitle}>Editing tools are not available from this screen yet.</Text>
                  <Text style={styles.editNoteBody}>Use this checklist before renewing. Your improvement intent has been saved for follow-up.</Text>
                </View>
              ) : null}
              {data.priceGuide ? (
                <Text style={styles.priceGuide}>Based on {data.priceGuide.n} comparable live listings · median {formatFreshUsd(data.priceGuide.medianUsd)}</Text>
              ) : null}
            </View>
          </View>
        )}

        {data.promotionRecommendation?.eligible && <PromotionAction listingId={listingId} label="Views but few WhatsApp taps? Consider a short Bump" />}
        <View style={styles.preferences}><HostNotificationPreferences compact={compact} /></View>
      </View>
    </ScrollView>
  );
}

function outcomeTitle(outcome: "rented" | "renewed" | "archived") {
  if (outcome === "rented") return "Marked as rented";
  if (outcome === "renewed") return "Listing renewed";
  return "Listing archived";
}

function DecisionButton(props: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  detail: string;
  primary?: boolean;
  quiet?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${props.label}. ${props.detail}`}
      disabled={props.disabled}
      onPress={props.onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [styles.decision, props.primary && styles.decisionPrimary, props.quiet && styles.decisionQuiet, focused && styles.focusRing, pressed && styles.pressed, props.disabled && styles.disabled]}
    >
      <View style={[styles.decisionIcon, props.primary && styles.decisionIconPrimary]}><Ionicons name={props.icon} size={designSize(20)} color={props.primary ? "#FFFFFF" : Studently.color.primary} /></View>
      <View style={styles.flex}><Text style={[styles.decisionLabel, props.primary && styles.decisionLabelPrimary]}>{props.label}</Text><Text style={[styles.decisionDetail, props.primary && styles.decisionDetailPrimary]}>{props.detail}</Text></View>
      <Ionicons name="chevron-forward" size={designSize(18)} color={props.primary ? "#FFFFFF" : Studently.color.inkMuted} />
    </Pressable>
  );
}

function ActionButton({ label, onPress, small = false }: { label: string; onPress: () => void; small?: boolean }) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const [focused, setFocused] = useState(false);
  return <Pressable accessibilityRole="button" onPress={onPress} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={({ pressed }) => [styles.button, small && styles.buttonSmall, focused && styles.focusRing, pressed && styles.pressed]}><Text style={styles.buttonText}>{label}</Text></Pressable>;
}

const baseStyles = StyleSheet.create({
  scroll: { flexGrow: 1, backgroundColor: Studently.color.bg, paddingBottom: 56 },
  page: { width: "100%", maxWidth: 1100, alignSelf: "center", paddingHorizontal: 36, paddingTop: 28 },
  pageCompact: { paddingHorizontal: 18, paddingTop: 18 },
  center: { flex: 1, minHeight: 420, alignItems: "center", justifyContent: "center", padding: 24, gap: 12, backgroundColor: Studently.color.bg },
  errorTitle: { fontFamily: Studently.type.bodyBold, fontSize: 22, color: Studently.color.ink, textAlign: "center" },
  errorBody: { fontFamily: Studently.type.body, fontSize: 15, color: Studently.color.inkMuted, textAlign: "center" },
  back: { flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start", paddingVertical: 8, marginBottom: 18, cursor: "pointer" },
  backText: { fontFamily: Studently.type.bodySemi, fontSize: 14, color: Studently.color.ink },
  hero: { flexDirection: "row", gap: 28, alignItems: "stretch", padding: 22, borderRadius: 24, backgroundColor: Studently.color.primaryDeep, overflow: "hidden" },
  heroCompact: { flexDirection: "column", padding: 16, gap: 18 },
  media: { width: 280, minHeight: 210, borderRadius: 17, overflow: "hidden", backgroundColor: Studently.color.bgWash },
  mediaCompact: { width: "100%", minHeight: 200 },
  placeholder: { flex: 1, alignItems: "center", justifyContent: "center" },
  heroCopy: { flex: 1, justifyContent: "center", gap: 8 },
  eyebrow: { fontFamily: Studently.type.bodyBold, fontSize: 11, letterSpacing: 1.7, textTransform: "uppercase", color: Studently.color.primarySoft },
  headline: { fontFamily: Studently.type.display, fontSize: 38, lineHeight: 44, letterSpacing: -0.7, color: "#FFFFFF" },
  lede: { fontFamily: Studently.type.body, fontSize: 15, lineHeight: 22, color: "#D7DEE9", maxWidth: 560 },
  listingMeta: { marginTop: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.16)", gap: 3 },
  listingTitle: { fontFamily: Studently.type.bodySemi, fontSize: 15, color: "#FFFFFF" },
  listingSub: { fontFamily: Studently.type.body, fontSize: 13, color: "#C5CDD8" },
  notice: { marginTop: 16, borderRadius: 12, backgroundColor: Studently.color.primaryMist, padding: 13 },
  noticeText: { fontFamily: Studently.type.bodyMedium, fontSize: 14, color: Studently.color.ink },
  contentGrid: { flexDirection: "row", gap: 20, alignItems: "flex-start", marginTop: 22 },
  contentGridCompact: { flexDirection: "column" },
  actionsCard: { flex: 1.1, width: "100%", borderRadius: 20, borderWidth: 1, borderColor: Studently.color.border, backgroundColor: Studently.color.surface, padding: 20 },
  checklistCard: { flex: 0.9, width: "100%", borderRadius: 20, borderWidth: 1, borderColor: Studently.color.border, backgroundColor: Studently.color.surface, padding: 20, gap: 13 },
  sectionTitle: { fontFamily: Studently.type.bodyBold, fontSize: 19, color: Studently.color.ink },
  sectionBody: { fontFamily: Studently.type.body, fontSize: 14, lineHeight: 20, color: Studently.color.inkMuted, marginTop: 4 },
  actionStack: { gap: 10, marginTop: 18 },
  decision: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 14, borderWidth: 1, borderColor: Studently.color.border, backgroundColor: Studently.color.surfaceMuted, cursor: "pointer" },
  decisionPrimary: { backgroundColor: Studently.color.primary, borderColor: Studently.color.primary },
  decisionQuiet: { backgroundColor: "transparent", borderColor: "transparent" },
  decisionIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: Studently.color.primaryMist },
  decisionIconPrimary: { backgroundColor: "rgba(255,255,255,0.17)" },
  decisionLabel: { fontFamily: Studently.type.bodySemi, fontSize: 15, color: Studently.color.ink },
  decisionLabelPrimary: { color: "#FFFFFF" },
  decisionDetail: { fontFamily: Studently.type.body, fontSize: 12, lineHeight: 17, color: Studently.color.inkMuted, marginTop: 2 },
  decisionDetailPrimary: { color: "#E8EEF6" },
  flex: { flex: 1 },
  pressed: { opacity: 0.82 },
  focusRing: { outlineWidth: 3, outlineColor: Studently.color.primarySoft, outlineOffset: 2 },
  disabled: { opacity: 0.55 },
  busy: { marginTop: 14 },
  checklistHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 4 },
  scorePill: { borderRadius: 999, backgroundColor: Studently.color.primaryMist, paddingHorizontal: 10, paddingVertical: 5 },
  scoreText: { fontFamily: Studently.type.bodySemi, fontSize: 11, color: Studently.color.primaryDeep },
  checkRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  checkText: { flex: 1, fontFamily: Studently.type.bodyMedium, fontSize: 14, lineHeight: 20, color: Studently.color.ink },
  editNote: { marginTop: 4, borderRadius: 12, backgroundColor: Studently.color.warningSoft, padding: 12, gap: 4 },
  editNoteTitle: { fontFamily: Studently.type.bodySemi, fontSize: 13, color: Studently.color.ink },
  editNoteBody: { fontFamily: Studently.type.body, fontSize: 12, lineHeight: 17, color: Studently.color.inkMuted },
  priceGuide: { fontFamily: Studently.type.body, fontSize: 12, lineHeight: 17, color: Studently.color.inkMuted },
  resolvedCard: { marginTop: 22, flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 18, borderWidth: 1, borderColor: Studently.color.border, backgroundColor: Studently.color.surface, padding: 18 },
  cardTitle: { fontFamily: Studently.type.bodyBold, fontSize: 16, color: Studently.color.ink },
  cardBody: { fontFamily: Studently.type.body, fontSize: 13, color: Studently.color.inkMuted, marginTop: 2 },
  button: { alignSelf: "flex-start", marginTop: 14, borderRadius: 10, backgroundColor: Studently.color.primary, paddingHorizontal: 18, paddingVertical: 12, cursor: "pointer" },
  buttonSmall: { marginTop: 0, paddingVertical: 9, paddingHorizontal: 13 },
  buttonText: { fontFamily: Studently.type.bodySemi, fontSize: 14, color: "#FFFFFF" },
  preferences: { marginTop: 24 },
});
