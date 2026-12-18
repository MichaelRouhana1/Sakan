import { useEffect, useRef } from "react";
import type { Listing } from "@/types/listing";
import { track } from "./analytics";
import type { AnalyticsEvents } from "./events";

type ListingSource = AnalyticsEvents["listing_viewed"]["source"];
let navigation: { id: string; source: ListingSource; at: number } | null = null;
export function markListingSource(id: string, source: ListingSource) {
  navigation = { id, source, at: Date.now() };
}

export function useListingAnalytics(listing: Listing | undefined) {
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!listing || last.current === listing.id) return;
    last.current = listing.id;
    const source = navigation?.id === listing.id && Date.now() - navigation.at < 30000 ? navigation.source : "direct";
    track("listing_viewed", { listing_id: listing.id, listing_type: listing.listingType, area: listing.area || null, monthly_rent_usd: listing.monthlyRentUsd, availability: listing.availability ?? "unknown", is_featured: Boolean(listing.isFeatured), source });
  }, [listing]);
}
