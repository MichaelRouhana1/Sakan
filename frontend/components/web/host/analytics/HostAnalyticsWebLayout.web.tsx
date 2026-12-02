import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Link, type Href } from "expo-router";
import { useEffect, useState, type CSSProperties } from "react";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { hostListingStatus } from "@/components/web/host/hostListingStatus";
import { hostListingAnalyticsPath } from "@/constants/hostRoutes";
import type { HostAnalyticsListing, HostAnalyticsTotals } from "@/features/listings/hostAnalytics";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import {
  hostAnalyticsViewDefinition,
  type HostAnalyticsWebProps,
} from "../HostAnalyticsPage";
import {
  formatAnalyticsAvgViews,
  formatAnalyticsDaysLeft,
  formatAnalyticsViews,
} from "./hostAnalyticsFormat";
import "./HostAnalyticsWebLayout.css";

const STORAGE_KEY = "studently.hostAnalyticsLayout";
const layouts = ["1", "2"] as const;
type Layout = (typeof layouts)[number];

function getListingTitle(listing: HostAnalyticsListing) {
  return listing.title?.trim() || listing.area || "Untitled listing";
}

function ViewsComparison({ listings }: { listings: HostAnalyticsListing[] }) {
  const topListings = [...listings].sort((a, b) => b.viewCount - a.viewCount).slice(0, 4);
  const maxViews = topListings[0]?.viewCount || 1;

  return (
    <section className="ha-chart" aria-labelledby="ha-chart-title">
      <div className="ha-chart-heading">
        <h2 id="ha-chart-title">Most viewed listings</h2>
        <span>Lifetime views</span>
      </div>
      <ul className="ha-bars" role="list">
        {topListings.map((listing) => {
          const title = getListingTitle(listing);
          const views = formatAnalyticsViews(listing.viewCount);
          return (
            <li key={listing.id}>
              <Link
                className="ha-bar-link"
                href={hostListingAnalyticsPath(listing.id) as Href}
                aria-label={`${title}, ${views} ${listing.viewCount === 1 ? "view" : "views"}`}
              >
                <span className="ha-bar-name" title={title}>{title}</span>
                <span className="ha-bar-value">{views}</span>
                <span className="ha-bar-track" aria-hidden="true">
                  <span style={{ width: `${(listing.viewCount / maxViews) * 100}%` }} />
                </span>
                <span className="ha-bar-arrow" aria-hidden="true">
                  <Ionicons name="arrow-forward" size={15} color="currentColor" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function PortfolioOverview({ totals }: { totals: HostAnalyticsTotals }) {
  return (
    <section className="ha-overview" aria-labelledby="ha-overview-title">
      <h2 id="ha-overview-title">Overview</h2>
      <dl className="ha-metrics">
        <div className="ha-metric ha-metric-total">
          <dt>Total views</dt>
          <dd>{formatAnalyticsViews(totals.totalViews)}</dd>
        </div>
        <div className="ha-metric">
          <dt>Live listings</dt>
          <dd>{formatAnalyticsViews(totals.liveCount)}</dd>
        </div>
        <div className={`ha-metric${totals.endingIn7Days > 0 ? " ha-metric-warning" : ""}`}>
          <dt>Ending in 7 days</dt>
          <dd>{formatAnalyticsViews(totals.endingIn7Days)}</dd>
        </div>
        {totals.avgViewsPerLive != null && (
          <div className="ha-metric">
            <dt>Avg. views per live listing</dt>
            <dd>{formatAnalyticsAvgViews(totals.avgViewsPerLive)}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}

function ListingPerformance({ listings }: { listings: HostAnalyticsListing[] }) {
  return (
    <section className="ha-listings" aria-labelledby="ha-listings-title">
      <div className="ha-listings-heading">
        <h2 id="ha-listings-title">Your listings</h2>
        <span>{formatAnalyticsViews(listings.length)} {listings.length === 1 ? "listing" : "listings"}</span>
      </div>
      <div className="ha-listings-table">
        <div className="ha-listings-columns ha-listings-grid" aria-hidden="true">
          <span>Listing</span>
          <span>Status</span>
          <span>Views</span>
          <span>Days left</span>
        </div>
        <ul className="ha-listings-rows" role="list">
          {listings.map((listing) => {
            const title = getListingTitle(listing);
            const cover = resolveMediaUrl(listing.coverUrl);
            const status = hostListingStatus(listing);
            const statusLabel = status.tone === "live" ? "Live" : status.label;
            const days = formatAnalyticsDaysLeft(listing.daysLeft);
            return (
              <li key={listing.id}>
                <Link
                  className="ha-listings-link ha-listings-grid"
                  href={hostListingAnalyticsPath(listing.id) as Href}
                >
                  <span className="ha-listing-identity">
                    <span className="ha-listing-thumb" aria-hidden="true">
                      {cover ? (
                        <Image source={{ uri: cover }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
                      ) : (
                        <Ionicons name="home-outline" size={19} color="currentColor" />
                      )}
                    </span>
                    <span className="ha-listing-name">
                      <strong>{title}</strong>
                      {listing.area && <span>{listing.area}</span>}
                    </span>
                  </span>
                  <span className={`ha-listing-status ha-listing-status--${status.tone}`}>{statusLabel}</span>
                  <span className="ha-listing-views">
                    {formatAnalyticsViews(listing.viewCount)} <span className="ha-views-unit">views</span>
                  </span>
                  <span className="ha-listing-days">{days === statusLabel ? "—" : days}</span>
                  <span className="ha-listing-arrow" aria-hidden="true">
                    <Ionicons name="chevron-forward" size={17} color="currentColor" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

export function HostAnalyticsWebLayout({
  classic,
  compact,
  unavailable,
  empty,
  listings,
  totals,
  refreshing,
}: HostAnalyticsWebProps) {
  const { scale } = useDesktopDesign();
  const [layout, setLayout] = useState<Layout>("2");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "1" || saved === "2") setLayout(saved);
    } catch {
      // The toggle still works when browser storage is disabled.
    }
  }, []);

  function selectLayout(next: Layout) {
    setLayout(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Keep the current selection in memory.
    }
  }

  return (
    <div
      className={`ha-web${compact ? " ha-web--compact" : ""}`}
      style={{ "--ha-scale": scale } as CSSProperties}
    >
      <div className="ha-switch-anchor">
        <div className="ha-switch" role="group" aria-label="Analytics layout">
          <span aria-hidden="true">Layout</span>
          {layouts.map((option) => (
            <button
              key={option}
              type="button"
              aria-label={option === "1" ? "Layout 1, original" : "Layout 2, redesigned"}
              aria-pressed={option === layout}
              onClick={() => selectLayout(option)}
            >
              {option}
            </button>
          ))}
        </div>
      </div>
      {layout === "1" ? classic : (
        <div className="ha-page">
          <header className="ha-heading">
            <h1>Analytics</h1>
            <p>{hostAnalyticsViewDefinition}</p>
          </header>
          {unavailable ?? (
            <>
              {(listings.length > 0 || totals) && (
                <div className={`ha-summary${listings.length > 0 && totals ? " ha-summary--split" : ""}`}>
                  {listings.length > 0 && <ViewsComparison listings={listings} />}
                  {totals && <PortfolioOverview totals={totals} />}
                </div>
              )}
              {listings.length > 0 ? <ListingPerformance listings={listings} /> : (
                <div className="ha-empty">{empty}</div>
              )}
            </>
          )}
          {refreshing && <p className="ha-refresh" role="status">Refreshing…</p>}
        </div>
      )}
    </div>
  );
}
