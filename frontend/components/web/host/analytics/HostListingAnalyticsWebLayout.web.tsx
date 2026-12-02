import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { ListingAvailabilityControl } from "@/components/listings/ListingAvailabilityControl";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import {
  isExpiringSoon,
  isPastExpiry,
  offersRenewal,
  type HostListingStatusTone,
} from "@/components/web/host/hostListingStatus";
import type { HostListingAnalyticsWebProps } from "../HostListingAnalyticsPage";
import {
  dismissSilenceTip,
  dismissedSilenceAction,
  SILENCE_COPY,
  silenceDiagnosis,
  silenceEditSection,
  type SilenceAction,
} from "@/features/listings/silenceDiagnosis";
import { useHostAnalytics } from "@/features/listings/useHostAnalytics";
import { usePriceGuideState } from "@/features/listings/usePriceGuide";
import { useListingPromotions, usePromotionOptions } from "@/features/promotions/usePromotions";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import type { Listing, PriceBasis, SpaceType } from "@/types/listing";
import type { PromotionCampaign } from "@/types/promotions";
import {
  formatAnalyticsAvgViews,
  formatAnalyticsDate,
  formatAnalyticsViews,
} from "./hostAnalyticsFormat";
import "./HostListingAnalyticsWebLayout.css";

const EMPTY_COMP = {
  area: "",
  spaceType: "entire_place" as const,
  propertyType: "apartment" as const,
  bedrooms: 0,
  priceBasis: "per_unit_month" as const,
};

function leadTotal(value: number | null | undefined): number {
  if (value == null || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

function sentenceCase(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed.replace(/(^|[.!?]\s+)([a-z])/g, (_, prefix: string, ch: string) => `${prefix}${ch.toUpperCase()}`);
}

function compDraft(place: Listing) {
  const bedrooms = place.bedrooms;
  if (
    !place.area ||
    !place.spaceType ||
    !place.propertyType ||
    !place.priceBasis ||
    bedrooms == null ||
    !Number.isInteger(bedrooms)
  ) {
    return null;
  }
  return {
    area: place.area,
    spaceType: place.spaceType,
    propertyType: place.propertyType,
    bedrooms,
    priceBasis: place.priceBasis,
  };
}

function hasPin(place: Listing): boolean {
  return (
    place.lat != null &&
    place.lng != null &&
    Number.isFinite(place.lat) &&
    Number.isFinite(place.lng)
  );
}

function isBoosted(until: string | null): boolean {
  if (!until) return false;
  const time = new Date(until).getTime();
  return Number.isFinite(time) && time > Date.now();
}

function formatSpaceLabel(spaceType?: SpaceType, listingType?: Listing["listingType"]): string | null {
  if (spaceType === "private_room" || listingType === "private_room") return "Private room";
  if (spaceType === "shared_room" || listingType === "shared_dorm_bed") return "Shared room";
  if (listingType === "studio") return "Studio";
  if (listingType === "pbsa_building") return "Student residence";
  if (spaceType === "entire_place" || listingType === "entire_apartment") return "Entire place";
  return null;
}

function formatRent(rentUsd: number | undefined, basis?: PriceBasis): string | null {
  if (rentUsd == null || !Number.isFinite(rentUsd)) return null;
  const amount = `$${Math.round(rentUsd).toLocaleString("en-US")}`;
  if (basis === "per_bed_month") return `${amount}/bed`;
  if (basis === "per_room_month") return `${amount}/room`;
  return `${amount}/mo`;
}

function formatRemainingShort(daysLeft: number | null, expired: boolean): string {
  if (expired) return "Expired";
  if (daysLeft == null) return "—";
  if (daysLeft < 0) return "Expired";
  if (daysLeft === 0) return "Today";
  if (daysLeft === 1) return "1 day";
  return `${daysLeft} days`;
}

function conciseStatusLabel(status: { label: string; tone: HostListingStatusTone }): string {
  if (status.tone === "live") return "Live";
  return status.label;
}

function formatTapRate(views: number, leads: number): string {
  if (views <= 0) return "No views yet";
  if (leads <= 0) return "0% tap rate";
  const pct = (leads / views) * 100;
  return `${pct < 1 ? pct.toFixed(1) : Math.round(pct * 10) / 10}% tap rate`;
}

function lifecycleProgress(publishedAt: string | null, expiresAt: string | null) {
  if (!publishedAt || !expiresAt) return null;
  const start = new Date(publishedAt).getTime();
  const end = new Date(expiresAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  const now = Date.now();
  const totalDays = Math.max(1, Math.round((end - start) / 86_400_000));
  const elapsedMs = Math.max(0, Math.min(end - start, now - start));
  const elapsedDays = Math.min(totalDays, Math.max(1, Math.ceil(elapsedMs / 86_400_000)));
  const percent = Math.max(4, Math.min(100, Math.round((elapsedMs / (end - start)) * 100)));
  return { totalDays, elapsedDays, percent };
}

function actionIcon(action: SilenceAction): keyof typeof Ionicons.glyphMap {
  switch (action) {
    case "add_photos":
      return "images-outline";
    case "review_price":
      return "pricetag-outline";
    case "boost":
      return "trending-up-outline";
    case "share":
      return "share-social-outline";
    case "check_place":
      return "location-outline";
    case "wait_peak":
      return "time-outline";
  }
}

function collectSpecChips(place: Listing | null): string[] {
  if (!place) return [];
  const chips: string[] = [];
  if (place.electricity === "generator_24_7" || place.electricity === "solar" || place.powerHours === "always") {
    chips.push("24/7 Power");
  }
  if (place.water === "state_well_24_7") {
    chips.push("24/7 Water");
  }
  if (place.wifiIncluded) {
    chips.push(place.routerUps ? "Wi-Fi + UPS" : "Wi-Fi included");
  }
  if (place.targetAudience === "students_only") {
    chips.push("Students only");
  }
  if (place.furnishingType === "furnished") {
    chips.push("Furnished");
  }
  if (place.bedrooms != null && place.bedrooms > 0) {
    chips.push(`${place.bedrooms} ${place.bedrooms === 1 ? "bed" : "beds"}`);
  }
  return chips;
}

function promotionSummaryTitle(campaign: PromotionCampaign): string {
  const kind = campaign.type === "featured" ? "Featured placement" : "Daily Bump";
  if (campaign.status === "queued") return `${kind} queued`;
  if (campaign.status === "paused") return `${kind} paused`;
  return `${kind} active`;
}

function LeadsInfoPopover() {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const popoverId = useId();
  const open = hovered || pinned;

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setPinned(false);
        setHovered(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setPinned(false);
        setHovered(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <span
      ref={wrapRef}
      className="hla-info-wrap"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        className="hla-info-trigger"
        aria-label="How WhatsApp leads are counted"
        aria-expanded={open}
        aria-controls={popoverId}
        onClick={() => setPinned((prev) => !prev)}
      >
        i
      </button>
      {open && (
        <span id={popoverId} role="tooltip" className="hla-popover">
          Leads = taps on contact WhatsApp. Not the same as a reply.
        </span>
      )}
    </span>
  );
}

export function HostListingAnalyticsWebLayout({
  listingId,
  listing,
  cardListing,
  compact,
  refreshing,
  unavailable,
  status,
  canViewPublic,
  onBack,
  onViewPublic,
  onEdit,
  onPromote,
  onRenew,
}: HostListingAnalyticsWebProps) {
  const { scale } = useDesktopDesign();
  const [dismissedAction, setDismissedAction] = useState<SilenceAction | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedHeroLink, setCopiedHeroLink] = useState(false);

  const portfolio = useHostAnalytics(Boolean(listing));
  const promotionOptions = usePromotionOptions(listingId, Boolean(listing));
  const listingPromotions = useListingPromotions(listingId);

  const draft = useMemo(() => (cardListing ? compDraft(cardListing) : null), [cardListing]);
  const comps = usePriceGuideState(draft ?? EMPTY_COMP, {
    excludeListingId: cardListing?.id,
    enabled: Boolean(cardListing && draft),
  });

  useEffect(() => {
    if (!cardListing) {
      setDismissedAction(null);
      return;
    }
    setDismissedAction(dismissedSilenceAction(cardListing.id));
  }, [cardListing]);

  const title = listing?.title?.trim() || listing?.area || "Listing analytics";
  const coverUrl = resolveMediaUrl(listing?.coverUrl ?? cardListing?.coverUrl ?? cardListing?.photos?.[0]?.url ?? null);
  const photoCount = cardListing?.photos?.length ?? 0;
  const leads = leadTotal(listing?.leadCount);
  const views = listing?.viewCount ?? 0;
  const isLive = listing?.status === "active";
  const expired = listing ? isPastExpiry(listing.expiresAt) : false;
  const endingSoon = listing ? isExpiringSoon(listing.expiresAt) : false;
  const showDaysCard = Boolean(isLive && listing?.expiresAt);
  const canRenew = listing ? offersRenewal({ ...listing, availability: cardListing?.availability }) : false;

  const activeCampaign = useMemo(() => {
    if (promotionOptions.data?.currentCampaign) return promotionOptions.data.currentCampaign;
    const rows = listingPromotions.data ?? [];
    return rows.find((c) => c.status === "active" || c.status === "queued" || c.status === "paused") ?? null;
  }, [promotionOptions.data?.currentCampaign, listingPromotions.data]);

  const portfolioContext = useMemo(() => {
    const allListings = portfolio.data?.listings ?? [];
    const totals = portfolio.data?.totals;
    if (!listing || allListings.length < 2 || !totals) return null;
    const sorted = [...allListings].sort((a, b) => b.viewCount - a.viewCount);
    const rank = sorted.findIndex((item) => item.id === listing.id) + 1;
    const sharePct = totals.totalViews > 0 ? Math.round((views / totals.totalViews) * 100) : 0;
    const avg = totals.avgViewsPerLive ?? null;
    let avgCompare: string | null = null;
    if (avg != null && avg > 0) {
      const ratio = views / avg;
      if (ratio >= 1.15) avgCompare = `${ratio.toFixed(1)}× your live avg`;
      else if (ratio <= 0.85) avgCompare = `Below ${formatAnalyticsAvgViews(avg)} live avg`;
      else avgCompare = `On par with ${formatAnalyticsAvgViews(avg)} avg`;
    }
    return {
      rank: rank > 0 ? rank : null,
      totalListings: allListings.length,
      totalViews: totals.totalViews,
      sharePct,
      avgCompare,
    };
  }, [portfolio.data, listing, views]);

  const diagnosisAction: SilenceAction | null = useMemo(() => {
    if (!listing || !cardListing) return null;
    const needsComps = isLive && leads <= 0 && views > 0 && photoCount >= 3 && draft != null;
    const next = silenceDiagnosis({
      live: isLive,
      viewCount: views,
      leadCount: leads,
      photoCount,
      hasPin: hasPin(cardListing),
      rentUsd: Number.isFinite(cardListing.monthlyRentUsd) ? cardListing.monthlyRentUsd : null,
      compHighUsd: comps.guide?.highUsd ?? null,
      compsReady: !needsComps || comps.ready,
      boosted: Boolean(activeCampaign) || isBoosted(cardListing.boostedUntil),
      boostSpendAvailable: Boolean(promotionOptions.data?.eligible),
    });
    if (!next || dismissedAction === next) return null;
    return next;
  }, [
    listing,
    cardListing,
    isLive,
    leads,
    views,
    photoCount,
    draft,
    comps.guide?.highUsd,
    comps.ready,
    activeCampaign,
    promotionOptions.data?.eligible,
    dismissedAction,
  ]);

  async function copyPublicLink(source: "hero" | "action") {
    const path = `/listing/${listingId}`;
    const url = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    try {
      await Clipboard.setStringAsync(url);
      if (source === "hero") {
        setCopiedHeroLink(true);
        window.setTimeout(() => setCopiedHeroLink(false), 2200);
      } else {
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 2200);
      }
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  }

  function handleDiagnosisPrimary(action: SilenceAction) {
    if (!cardListing) return;
    const section = silenceEditSection(action, { photoCount });
    if (section) {
      onEdit(section);
      return;
    }
    if (action === "boost") {
      onPromote("bump_3");
      return;
    }
    if (action === "share") {
      void copyPublicLink("action");
      return;
    }
    dismissSilenceTip(cardListing.id, action);
    setDismissedAction(action);
  }

  const spaceLabel = formatSpaceLabel(cardListing?.spaceType, cardListing?.listingType);
  const rentLabel = formatRent(cardListing?.monthlyRentUsd, cardListing?.priceBasis);
  const campusLabel = cardListing?.primaryCampusName || cardListing?.nearestCampusName || null;
  const specChips = useMemo(() => collectSpecChips(cardListing), [cardListing]);
  const windowProgress = listing ? lifecycleProgress(listing.publishedAt, listing.expiresAt) : null;
  const tapRatePct = views > 0 ? Math.min(100, Math.round((leads / views) * 100)) : 0;

  return (
    <div
      className={`hla-web${compact ? " hla-web--compact" : ""}`}
      style={{ "--hla-scale": scale } as CSSProperties}
    >
      <div className="hla-page">
        {/* Breadcrumb */}
        <nav className="hla-breadcrumb" aria-label="Breadcrumb">
          <button type="button" className="hla-back-btn" onClick={onBack}>
            <Ionicons name="arrow-back" size={16} color="currentColor" />
            <span>Analytics</span>
          </button>
          {listing && (
            <>
              <span className="hla-breadcrumb-sep" aria-hidden="true">/</span>
              <span className="hla-breadcrumb-current" title={title}>{title}</span>
            </>
          )}
        </nav>

        {unavailable ? (
          <div className="hla-unavailable">{unavailable}</div>
        ) : listing && status ? (
          <>
            {/* Listing Identity & Action Header */}
            <header className="hla-hero">
              <div className="hla-identity">
                <div className="hla-thumb" aria-hidden="true">
                  {coverUrl ? (
                    <Image
                      source={{ uri: coverUrl }}
                      style={{ width: "100%", height: "100%" }}
                      contentFit="cover"
                    />
                  ) : (
                    <Ionicons name="home-outline" size={24} color="currentColor" />
                  )}
                  {photoCount > 0 && (
                    <span className="hla-thumb-count">
                      <Ionicons name="camera-outline" size={11} color="#FFFFFF" />
                      {photoCount}
                    </span>
                  )}
                </div>

                <div className="hla-identity-copy">
                  <h1 className="hla-title">{title}</h1>
                  <div className="hla-meta-strip">
                    <span className={`hla-status-badge hla-status-badge--${status.tone}`}>
                      {conciseStatusLabel(status)}
                    </span>
                    {rentLabel && <span className="hla-meta-item hla-meta-price">{rentLabel}</span>}
                    {listing.area && (
                      <span className="hla-meta-item">
                        <Ionicons name="location-outline" size={14} color="currentColor" />
                        {listing.area}
                      </span>
                    )}
                    {campusLabel && (
                      <span className="hla-meta-item">
                        <Ionicons name="school-outline" size={14} color="currentColor" />
                        Near {campusLabel}
                      </span>
                    )}
                    {spaceLabel && <span className="hla-meta-item">{spaceLabel}</span>}
                  </div>
                </div>
              </div>

              <div className="hla-hero-actions">
                <button
                  type="button"
                  className="hla-btn"
                  onClick={() => onEdit()}
                >
                  <Ionicons name="create-outline" size={16} color="currentColor" />
                  <span>Edit listing</span>
                </button>
                {canViewPublic && (
                  <button
                    type="button"
                    className="hla-btn"
                    onClick={onViewPublic}
                  >
                    <span>View listing</span>
                    <Ionicons name="open-outline" size={15} color="currentColor" />
                  </button>
                )}
                {canViewPublic && (
                  <button
                    type="button"
                    className="hla-btn hla-btn--ghost"
                    aria-label="Copy listing link"
                    onClick={() => void copyPublicLink("hero")}
                  >
                    <Ionicons
                      name={copiedHeroLink ? "checkmark-outline" : "link-outline"}
                      size={16}
                      color="currentColor"
                    />
                    <span>{copiedHeroLink ? "Copied" : "Copy link"}</span>
                  </button>
                )}
                {canRenew && (expired || endingSoon) ? (
                  <button
                    type="button"
                    className="hla-btn hla-btn--primary"
                    onClick={onRenew}
                  >
                    <Ionicons name="refresh-outline" size={16} color="currentColor" />
                    <span>Renew listing</span>
                  </button>
                ) : isLive ? (
                  <button
                    type="button"
                    className={`hla-btn ${diagnosisAction ? "hla-btn--ink" : "hla-btn--primary"}`}
                    onClick={() => onPromote()}
                  >
                    <Ionicons name="trending-up-outline" size={16} color="currentColor" />
                    <span>{activeCampaign ? "Manage promotion" : "Promote"}</span>
                  </button>
                ) : null}
              </div>
            </header>

            {/* Asymmetric 2-Column Workspace */}
            <div className="hla-grid">
              {/* Left Column: Performance, Recommended Next Step, Readiness */}
              <div className="hla-col">
                {/* Performance Ledger */}
                <section className="hla-panel" aria-label="Listing performance">
                  <div className={`hla-kpi-grid${showDaysCard ? "" : " hla-kpi-grid--two"}`}>
                    <div className="hla-kpi-cell hla-kpi-cell--primary">
                      <div className="hla-kpi-label-row">
                        <span className="hla-kpi-icon" aria-hidden="true">
                          <Ionicons name="eye-outline" size={17} color="currentColor" />
                        </span>
                        <span>Views</span>
                      </div>
                      <div className="hla-kpi-value">{formatAnalyticsViews(views)}</div>
                      <div className="hla-kpi-detail">
                        {portfolioContext?.avgCompare ? (
                          <strong>{portfolioContext.avgCompare}</strong>
                        ) : (
                          "Lifetime listing opens"
                        )}
                      </div>
                    </div>

                    <div className="hla-kpi-cell">
                      <div className="hla-kpi-label-row">
                        <span className="hla-kpi-icon" aria-hidden="true">
                          <Ionicons name="chatbubble-ellipses-outline" size={17} color="currentColor" />
                        </span>
                        <span>WhatsApp leads</span>
                        <LeadsInfoPopover />
                      </div>
                      <div className="hla-kpi-value">{formatAnalyticsViews(leads)}</div>
                      <div className="hla-kpi-detail">{formatTapRate(views, leads)}</div>
                    </div>

                    {showDaysCard && (
                      <div
                        className={`hla-kpi-cell${expired || endingSoon ? " hla-kpi-cell--warning" : ""}`}
                      >
                        <div className="hla-kpi-label-row">
                          <span className="hla-kpi-icon" aria-hidden="true">
                            <Ionicons
                              name={expired || endingSoon ? "alarm-outline" : "time-outline"}
                              size={17}
                              color="currentColor"
                            />
                          </span>
                          <span>{expired ? "Expired" : endingSoon ? "Expiring soon" : "Time remaining"}</span>
                        </div>
                        <div className="hla-kpi-value">
                          {formatRemainingShort(listing.daysLeft, expired)}
                        </div>
                        <div className="hla-kpi-detail">
                          {expired ? "Ended " : "Ends "}
                          <strong>{formatAnalyticsDate(listing.expiresAt)}</strong>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Visual Engagement & Portfolio Share Band */}
                  {(views > 0 || portfolioContext) && (
                    <div className="hla-insights-band">
                      <div className="hla-bar-block">
                        <div className="hla-bar-header">
                          <span className="hla-bar-label">Views to WhatsApp taps</span>
                          <span className="hla-bar-stat">
                            {formatAnalyticsViews(leads)} / {formatAnalyticsViews(views)}
                          </span>
                        </div>
                        <div className="hla-track" aria-hidden="true">
                          <div
                            className="hla-track-fill"
                            style={{ width: `${leads > 0 ? Math.max(4, tapRatePct) : 0}%` }}
                          />
                        </div>
                        <span className="hla-bar-caption">
                          {leads > 0
                            ? `${formatTapRate(views, leads)} from visitors who opened this listing.`
                            : views > 0
                              ? "Visitors are opening this listing, but none have tapped WhatsApp yet."
                              : "Tap conversion appears once renters view this listing."}
                        </span>
                      </div>

                      {portfolioContext && portfolioContext.totalViews > 0 && (
                        <div className="hla-bar-block">
                          <div className="hla-bar-header">
                            <span className="hla-bar-label">Share of your portfolio views</span>
                            <span className="hla-bar-stat">
                              {portfolioContext.sharePct}%
                              {portfolioContext.rank ? ` · #${portfolioContext.rank} of ${portfolioContext.totalListings}` : ""}
                            </span>
                          </div>
                          <div className="hla-track" aria-hidden="true">
                            <div
                              className="hla-track-fill hla-track-fill--ink"
                              style={{ width: `${Math.max(portfolioContext.sharePct, views > 0 ? 4 : 0)}%` }}
                            />
                          </div>
                          <span className="hla-bar-caption">
                            {formatAnalyticsViews(views)} of {formatAnalyticsViews(portfolioContext.totalViews)} total views across your listings.
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="hla-ledger-footnote">
                    <span>
                      Views count when someone opens the listing. Search appearances aren’t counted yet.
                    </span>
                    <span className="hla-footnote-tag">
                      <Ionicons name="bar-chart-outline" size={13} color="currentColor" />
                      Daily breakdown coming later
                    </span>
                  </div>
                </section>

                {/* Recommended Action (Silence Diagnosis) */}
                {diagnosisAction && (
                  <section
                    className={`hla-action-panel${diagnosisAction === "boost" || diagnosisAction === "add_photos" || diagnosisAction === "review_price" ? " hla-action-panel--accent" : ""}`}
                    aria-labelledby="hla-diagnosis-title"
                  >
                    <div className="hla-action-icon" aria-hidden="true">
                      <Ionicons name={actionIcon(diagnosisAction)} size={20} color="currentColor" />
                    </div>
                    <div className="hla-action-body">
                      <h2 id="hla-diagnosis-title">
                        {sentenceCase(SILENCE_COPY[diagnosisAction].title)}
                      </h2>
                      <p>{sentenceCase(SILENCE_COPY[diagnosisAction].body)}</p>
                      <div className="hla-action-buttons">
                        <button
                          type="button"
                          className="hla-btn hla-btn--primary"
                          onClick={() => handleDiagnosisPrimary(diagnosisAction)}
                        >
                          {diagnosisAction === "share" && copiedLink
                            ? "Link copied"
                            : sentenceCase(SILENCE_COPY[diagnosisAction].cta)}
                        </button>
                        {diagnosisAction === "boost" && (
                          <button
                            type="button"
                            className="hla-btn"
                            onClick={() => onEdit("photos")}
                          >
                            Review listing photos
                          </button>
                        )}
                      </div>
                    </div>
                  </section>
                )}

                {/* Listing Readiness & Details */}
                {cardListing && (
                  <section className="hla-panel" aria-labelledby="hla-health-title">
                    <div className="hla-panel-header">
                      <h2 id="hla-health-title">Listing readiness</h2>
                      <span className="hla-panel-sub">Quick checks that affect student taps</span>
                    </div>

                    <ul className="hla-health-list" role="list">
                      <li className="hla-health-row">
                        <div className="hla-health-left">
                          <span
                            className={`hla-health-dot${photoCount < 3 ? " hla-health-dot--warn" : ""}`}
                            aria-hidden="true"
                          >
                            <Ionicons
                              name={photoCount >= 3 ? "checkmark" : "alert"}
                              size={14}
                              color="currentColor"
                            />
                          </span>
                          <div className="hla-health-text">
                            <span className="hla-health-title">
                              {photoCount === 0
                                ? "No photos uploaded"
                                : `${photoCount} ${photoCount === 1 ? "photo" : "photos"}`}
                            </span>
                            <span className="hla-health-desc">
                              {photoCount >= 3
                                ? "Clear, bright room and building photos help students trust the space."
                                : "Add at least 3 clear photos so students know what the unit looks like."}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="hla-health-action"
                          onClick={() => onEdit("photos")}
                        >
                          Edit photos
                        </button>
                      </li>

                      <li className="hla-health-row">
                        <div className="hla-health-left">
                          <span
                            className={`hla-health-dot${!hasPin(cardListing) ? " hla-health-dot--warn" : ""}`}
                            aria-hidden="true"
                          >
                            <Ionicons
                              name={hasPin(cardListing) ? "checkmark" : "alert"}
                              size={14}
                              color="currentColor"
                            />
                          </span>
                          <div className="hla-health-text">
                            <span className="hla-health-title">
                              {hasPin(cardListing) ? "Map pin placed" : "Map pin missing"}
                            </span>
                            <span className="hla-health-desc">
                              {hasPin(cardListing)
                                ? `Shown in ${listing.area}${campusLabel ? ` near ${campusLabel}` : ""}.`
                                : "Set a map location so students searching near campus can find your listing."}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="hla-health-action"
                          onClick={() => onEdit("location")}
                        >
                          Edit location
                        </button>
                      </li>

                      <li className="hla-health-row">
                        <div className="hla-health-left">
                          <span
                            className={`hla-health-dot${
                              comps.guide && cardListing.monthlyRentUsd > comps.guide.highUsd
                                ? " hla-health-dot--warn"
                                : comps.guide
                                  ? ""
                                  : " hla-health-dot--neutral"
                            }`}
                            aria-hidden="true"
                          >
                            <Ionicons
                              name={
                                comps.guide && cardListing.monthlyRentUsd > comps.guide.highUsd
                                  ? "alert"
                                  : comps.guide
                                    ? "checkmark"
                                    : "pricetag-outline"
                              }
                              size={14}
                              color="currentColor"
                            />
                          </span>
                          <div className="hla-health-text">
                            <span className="hla-health-title">
                              Rent: {rentLabel ?? "Not set"}
                            </span>
                            <span className="hla-health-desc">
                              {comps.guide
                                ? cardListing.monthlyRentUsd > comps.guide.highUsd
                                  ? `Above most live comps in ${cardListing.area} ($${comps.guide.lowUsd.toLocaleString("en-US")}–$${comps.guide.highUsd.toLocaleString("en-US")}).`
                                  : `Within live ${cardListing.area} range ($${comps.guide.lowUsd.toLocaleString("en-US")}–$${comps.guide.highUsd.toLocaleString("en-US")}, median $${comps.guide.medianUsd.toLocaleString("en-US")}).`
                                : "Update monthly rent or included utilities anytime."}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="hla-health-action"
                          onClick={() => onEdit("pricing")}
                        >
                          Edit pricing
                        </button>
                      </li>
                    </ul>

                    {specChips.length > 0 && (
                      <div className="hla-specs-strip" aria-label="Listing highlights">
                        {specChips.map((chip) => (
                          <span key={chip} className="hla-spec-chip">{chip}</span>
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </div>

              {/* Right Column: Lifecycle Timeline, Promotion Status, Availability */}
              <aside className="hla-col" aria-label="Listing operations">
                {/* Listing Timeline */}
                <section className="hla-panel" aria-labelledby="hla-timeline-title">
                  <div className="hla-panel-header">
                    <h2 id="hla-timeline-title">Listing timeline</h2>
                    {windowProgress && isLive ? (
                      <span className="hla-panel-sub">{windowProgress.totalDays}-day window</span>
                    ) : null}
                  </div>
                  <div className="hla-panel-body">
                    {windowProgress && isLive && (
                      <div className="hla-window-block">
                        <div className="hla-window-row">
                          <strong>
                            {expired
                              ? "Listing window ended"
                              : `Day ${windowProgress.elapsedDays} of ${windowProgress.totalDays}`}
                          </strong>
                          <span>{formatRemainingShort(listing.daysLeft, expired)}</span>
                        </div>
                        <div className="hla-track" aria-hidden="true">
                          <div
                            className={`hla-track-fill${
                              expired
                                ? " hla-track-fill--danger"
                                : endingSoon
                                  ? " hla-track-fill--warning"
                                  : ""
                            }`}
                            style={{ width: `${windowProgress.percent}%` }}
                          />
                        </div>
                      </div>
                    )}

                    <dl className="hla-dl">
                      <div className="hla-dl-row">
                        <dt>
                          <Ionicons name="calendar-outline" size={15} color="currentColor" />
                          <span>Expires</span>
                        </dt>
                        <dd className={expired || endingSoon ? "hla-warn" : undefined}>
                          {formatAnalyticsDate(listing.expiresAt)}
                        </dd>
                      </div>
                      <div className="hla-dl-row">
                        <dt>
                          <Ionicons name="checkmark-circle-outline" size={15} color="currentColor" />
                          <span>Published</span>
                        </dt>
                        <dd className={!listing.publishedAt ? "hla-muted" : undefined}>
                          {listing.publishedAt
                            ? formatAnalyticsDate(listing.publishedAt)
                            : "Not published"}
                        </dd>
                      </div>
                      <div className="hla-dl-row">
                        <dt>
                          <Ionicons name="add-circle-outline" size={15} color="currentColor" />
                          <span>Created</span>
                        </dt>
                        <dd>{formatAnalyticsDate(listing.createdAt)}</dd>
                      </div>
                      {listing.updatedAt &&
                        formatAnalyticsDate(listing.updatedAt) !== formatAnalyticsDate(listing.createdAt) && (
                          <div className="hla-dl-row">
                            <dt>
                              <Ionicons name="sync-outline" size={15} color="currentColor" />
                              <span>Updated</span>
                            </dt>
                            <dd>{formatAnalyticsDate(listing.updatedAt)}</dd>
                          </div>
                        )}
                    </dl>

                    {canRenew && (
                      <button
                        type="button"
                        className={`hla-btn hla-btn--full${expired || endingSoon ? " hla-btn--primary" : ""}`}
                        onClick={onRenew}
                      >
                        <Ionicons name="refresh-outline" size={16} color="currentColor" />
                        <span>Renew listing</span>
                      </button>
                    )}
                  </div>
                </section>

                {/* Promotion Status */}
                <section className="hla-panel" aria-labelledby="hla-promo-title">
                  <div className="hla-panel-header">
                    <h2 id="hla-promo-title">Promotion</h2>
                    {promotionOptions.data && (
                      <span className="hla-panel-sub">
                        {promotionOptions.data.balanceCredits} {promotionOptions.data.balanceCredits === 1 ? "credit" : "credits"}
                      </span>
                    )}
                  </div>
                  <div className="hla-panel-body">
                    <div className="hla-promo-card">
                      {activeCampaign ? (
                        <div className="hla-promo-summary hla-promo-summary--active">
                          <div className="hla-promo-meta">
                            <strong>{promotionSummaryTitle(activeCampaign)}</strong>
                            <span>
                              {activeCampaign.endsAt
                                ? `Ends ${formatAnalyticsDate(activeCampaign.endsAt)}`
                                : activeCampaign.marketLabel || "Scheduled campaign"}
                            </span>
                          </div>
                          <Ionicons name="trending-up" size={18} color="var(--sk-primary)" />
                        </div>
                      ) : (
                        <div className="hla-promo-summary">
                          <div className="hla-promo-meta">
                            <strong>No active promotion</strong>
                            <span>
                              {promotionOptions.data?.eligible
                                ? "Eligible for Featured or Daily Bump"
                                : promotionOptions.data?.reasons?.[0] || "Organic placement only"}
                            </span>
                          </div>
                          <Ionicons name="megaphone-outline" size={18} color="var(--sk-muted)" />
                        </div>
                      )}

                      <p className="hla-promo-note">
                        Promotions lift visibility in area and campus results. Placement cannot promise renters.
                      </p>

                      <button
                        type="button"
                        className="hla-btn hla-btn--full"
                        onClick={() => onPromote()}
                      >
                        <Ionicons name="sparkles-outline" size={16} color="currentColor" />
                        <span>{activeCampaign ? "Manage promotion" : "See promotion options"}</span>
                      </button>
                    </div>
                  </div>
                </section>

                {/* Availability & Occupancy */}
                {isLive && cardListing && (
                  <section className="hla-panel" aria-labelledby="hla-availability-title">
                    <div className="hla-panel-header">
                      <h2 id="hla-availability-title">Availability</h2>
                      <span className="hla-panel-sub">Controls search visibility</span>
                    </div>
                    <div className="hla-panel-body">
                      <div className="hla-inventory-wrap">
                        <ListingAvailabilityControl
                          listingId={listing.id}
                          availability={cardListing.availability}
                        />
                      </div>
                    </div>
                  </section>
                )}
              </aside>
            </div>
          </>
        ) : null}

        {refreshing && (
          <p className="hla-refresh" role="status">
            Refreshing…
          </p>
        )}
      </div>
    </div>
  );
}
