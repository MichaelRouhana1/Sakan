import { useEffect, useRef } from "react";
import type { BrowseFiltersValue } from "@/lib/browseFiltersValue";
import type { AnalyticsEvents } from "./events";
import { track } from "./analytics";

let searched = false;
export type SearchSource = AnalyticsEvents["search_performed"]["source"];
export function filterCount(f: BrowseFiltersValue) {
  return [Boolean(f.q), Boolean(f.city || f.placeId || f.locationId || f.areas.length || f.governorates.length || f.districts.length), Boolean(f.campusId || f.institutionSlug || f.universitySlugs.length), f.electricity.length > 0, f.water.length > 0, f.wifiIncluded, f.studentsOnly, f.listingTypes.length > 0, f.genderRestrictions.length > 0, f.minRentUsd != null || f.maxRentUsd != null].filter(Boolean).length;
}
export function trackFilterUse(previous: BrowseFiltersValue, next: BrowseFiltersValue, mode: "list" | "map") {
  const keys = ["minRentUsd", "maxRentUsd", "listingTypes", "electricity", "water", "wifiIncluded", "studentsOnly", "genderRestrictions", "areas", "campusId", "universitySlugs", "locationId"] as const;
  const changed = keys.filter(k => JSON.stringify(previous[k]) !== JSON.stringify(next[k]));
  if (!changed.length) return;
  track("search_filters_used", { mode, active_filter_count: filterCount(next), changed_filters: [...changed], min_rent_usd: next.minRentUsd, max_rent_usd: next.maxRentUsd, listing_types: next.listingTypes, electricity: next.electricity, water: next.water, wifi_included: next.wifiIncluded, students_only: next.studentsOnly, gender_restrictions: next.genderRestrictions, areas_count: next.areas.length, university_slugs_count: next.universitySlugs.length });
}
export function useBrowseAnalytics({ filters, current, mode, sort, source, revision, count, fetching, visible, filtersOpen, surface }: {
  filters: BrowseFiltersValue; current: BrowseFiltersValue; mode: "list" | "map"; sort: string;
  source: React.RefObject<SearchSource>; revision: number; count: number | undefined; fetching: boolean;
  visible: boolean; filtersOpen: boolean; surface: "sheet" | "dialog";
}) {
  const last = useRef("");
  const open = useRef(false);
  useEffect(() => {
    if (visible && filtersOpen && !open.current) track("search_filters_opened", { mode, surface });
    open.current = filtersOpen;
  }, [visible, filtersOpen, mode, surface]);
  useEffect(() => {
    if (!visible || fetching || count == null || JSON.stringify(filters) !== JSON.stringify(current)) return;
    const key = JSON.stringify([filters, mode, sort, revision]); // Local deduplication only.
    if (last.current === key) return;
    last.current = key;
    const kind = filters.locationKind ?? (filters.campusId ? "campus" : filters.institutionSlug || filters.universitySlugs.length ? "university" : filters.areas.length || filters.city ? "area" : "none");
    track("search_performed", { is_first_search: !searched, mode, source: source.current, has_text_query: Boolean(filters.q?.trim()), location_kind: kind, location_id: filters.locationId, campus_id: filters.campusId, institution_slug: filters.institutionSlug, areas_count: filters.areas.length, active_filter_count: filterCount(filters), sort, results_count: count });
    searched = true;
  }, [filters, current, mode, sort, source, revision, count, fetching, visible]);
}
