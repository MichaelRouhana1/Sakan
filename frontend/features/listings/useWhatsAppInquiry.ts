import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatWizardDate } from "@/components/listings/create/dateValue";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import { useFormDraft } from "@/features/forms/useFormDraft";
import { NETWORK_COPY } from "@/features/network/networkConfig";
import { useNetwork } from "@/features/network/NetworkProvider";
import { openWhatsAppUrl } from "@/lib/openWhatsAppUrl";
import { handoffWhatsApp } from "@/lib/whatsappHandoff";
import {
  buildWhatsAppListingMessage,
  buildWhatsAppListingUrl,
  hasUsableWhatsAppPhone,
  listingAllowsWhatsApp,
  type WhatsAppInquiryAnswers,
} from "@/lib/whatsapp";
import { recordListingContactTap } from "@/features/listings/recordListingContactTap";
import type { Listing } from "@/types/listing";
import { Platform } from "react-native";
import { track } from "@/features/analytics/analytics";

function hasInquiryText(answers: WhatsAppInquiryAnswers): boolean {
  return Boolean(
    answers.moveInDate?.trim() ||
      answers.household?.trim() ||
      answers.rentAcceptance?.trim(),
  );
}

export function useWhatsAppInquiry(listing?: Listing) {
  const { session } = useAuthSession();
  const { isOffline, reportOfflineFailure } = useNetwork();
  const [activeListingId, setActiveListingId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<WhatsAppInquiryAnswers>({});
  const [isOpening, setIsOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const opening = useRef(false);
  const canContact = Boolean(
    listing && listingAllowsWhatsApp(listing.availability) &&
    hasUsableWhatsAppPhone(listing.whatsappNumber),
  );
  const visible = canContact && activeListingId !== null && activeListingId === listing?.id;
  const isDirty = useMemo(() => hasInquiryText(answers), [answers]);
  const localDraft = useFormDraft<WhatsAppInquiryAnswers>({
    userId: session?.userId,
    formId: `whatsapp-inquiry:${listing?.id ?? "none"}`,
    enabled: Boolean(visible && listing?.id),
    value: answers,
    isDirty,
    isRestorable: (saved) => hasInquiryText(saved),
    onRestore: (saved) => setAnswers(saved),
    onDiscard: () => setAnswers({}),
  });

  const close = useCallback(() => {
    generation.current += 1;
    opening.current = false;
    setActiveListingId(null);
    setAnswers({});
    setError(null);
    setIsOpening(false);
  }, []);

  useEffect(() => {
    close();
  }, [listing?.id, canContact, close]);

  useEffect(() => () => { generation.current += 1; }, []);

  const open = () => {
    if (listing) track("whatsapp_contact_tapped", { listing_id: listing.id, surface: Platform.OS === "web" ? "web_sidebar" : "bottom_bar", can_contact: canContact, availability: listing.availability ?? "unknown" });
    if (!listing || !canContact || visible) return;
    generation.current += 1;
    opening.current = false;
    setAnswers({});
    setError(null);
    setIsOpening(false);
    setActiveListingId(listing.id);
  };

  const params = listing ? {
    listingId: listing.id,
    listingTitle: listing.title?.trim() || listing.pbsaBuildingName?.trim() || listing.area,
    answers: {
      ...answers,
      moveInDate: formatWizardDate(answers.moveInDate ?? "") || answers.moveInDate,
    },
  } : null;

  const submit = async (skip = false) => {
    if (!listing || !params || !canContact || !visible) { close(); return; }
    if (isOffline) {
      setError(NETWORK_COPY.toastOffline);
      reportOfflineFailure({
        force: true,
        message: NETWORK_COPY.toastOffline,
      });
      return;
    }
    if (opening.current) return;
    opening.current = true;
    setIsOpening(true);
    setError(null);
    const current = generation.current;
    const url = buildWhatsAppListingUrl({
      ...params,
      phone: listing.whatsappNumber!,
      answers: skip ? undefined : params.answers,
    });
    try {
      await handoffWhatsApp(url, listing.id, openWhatsAppUrl, recordListingContactTap);
      track("whatsapp_contact_handoff", { listing_id: listing.id, filled_optional_fields: skip ? 0 : Object.values(answers).filter(v => typeof v === "string" && v.trim()).length, skipped_questions: skip, has_move_in_date: !skip && Boolean(answers.moveInDate?.trim()) });
      await localDraft.clearSavedDraft();
      if (current === generation.current) close();
    } catch {
      if (current === generation.current) {
        opening.current = false;
        setIsOpening(false);
        setError("Couldn’t open WhatsApp. Allow pop-ups if prompted, then try again.");
      }
    }
  };

  return {
    listing,
    open, close, visible, answers, isOpening, error, submit,
    pendingDraft: localDraft.pendingDraft,
    continueDraft: localDraft.continueDraft,
    startOverDraft: localDraft.startOver,
    underOffer: listing?.availability === "pending",
    message: params ? buildWhatsAppListingMessage(params) : "",
    setAnswer: (field: keyof WhatsAppInquiryAnswers, value: string) => {
      setAnswers((current) => ({ ...current, [field]: value }));
    },
  };
}

export type WhatsAppInquiryController = ReturnType<typeof useWhatsAppInquiry>;
