type Flow = "matcher" | "post_signup_campus";
type Step = "type" | "budget" | "location" | "gender" | "power" | "wifi" | "campus_prompt";
type Method = "email_otp" | "google" | "apple" | "facebook" | "unknown";
type Mode = "list" | "map";
type Role = "renter" | "poster";
type Place = "apartment" | "building" | null;

export type AnalyticsEvents = {
  onboarding_started: { flow: "matcher"; entry_source: "hero_cta" | "fab" | "search_guide" | "footer" | "resume"; starting_step_index: number };
  onboarding_step_viewed: { flow: Flow; step_index: number; step_id: Step };
  onboarding_step_completed: { flow: "matcher"; step_index: number; step_id: Step; skipped: boolean; selection_bucket: string | null };
  onboarding_completed: { flow: "matcher"; steps_completed: number; has_location: boolean; location_kind: "area" | "campus" | "none"; max_budget_usd: number | null; listing_type: string | null };
  onboarding_abandoned: { flow: Flow; last_step_index: number; last_step_id: Step; reason: "close_button" | "backdrop" | "skip_now" };
  auth_screen_viewed: { mode: "sign_in" | "sign_up"; trigger: "save_listing" | "profile" | "create_listing" | "campus_prompt" | "matcher" | "direct" };
  auth_signup_started: { method: Method };
  auth_signup_otp_viewed: { method: "email_otp" };
  auth_signup_completed: { method: Method; trigger: string; role: Role };
  auth_signin_completed: { method: Method; role: Role };
  auth_password_reset_started: Record<string, never>;
  auth_password_reset_completed: Record<string, never>;
  auth_abandoned: { mode: "sign_in" | "sign_up"; last_step: "credentials" | "email" | "verify"; had_error: boolean };
  campus_set: { campus_id: string; institution_slug: string | null; source: "post_signup_modal" | "profile_settings"; is_change: boolean };
  search_performed: { is_first_search: boolean; mode: Mode; source: "search_bar" | "home_area_tile" | "home_uni_tile" | "matcher_apply" | "recent_search" | "push_digest" | "filters" | "direct"; has_text_query: boolean; location_kind: "area" | "campus" | "street" | "hood" | "university" | "none"; location_id: string | null; campus_id: string | null; institution_slug: string | null; areas_count: number; active_filter_count: number; sort: string; results_count: number };
  search_filters_opened: { mode: Mode; surface: "drawer" | "sheet" | "dialog" };
  search_filters_used: { mode: Mode; active_filter_count: number; changed_filters: string[]; min_rent_usd: number | null; max_rent_usd: number | null; listing_types: string[]; electricity: string[]; water: string[]; wifi_included: boolean; students_only: boolean; gender_restrictions: string[]; areas_count: number; university_slugs_count: number };
  listing_viewed: { listing_id: string; listing_type: string; area: string | null; monthly_rent_usd: number; availability: string; is_featured: boolean; source: "search" | "map" | "home" | "saved" | "push" | "deep_link" | "direct" };
  listing_saved: { listing_id: string; listing_type: string; area: string | null; monthly_rent_usd: number; saved_count_after: number; is_first_save: boolean };
  listing_unsaved: { listing_id: string; saved_count_after: number };
  whatsapp_contact_tapped: { listing_id: string; surface: "bottom_bar" | "contact_card" | "room_row" | "web_sidebar"; can_contact: boolean; availability: string };
  whatsapp_contact_handoff: { listing_id: string; filled_optional_fields: number; skipped_questions: boolean; has_move_in_date: boolean };
  notification_soft_ask_shown: { trigger: "saved_listing" | "campus_selected" | "post_publish_landlord"; dismiss_count_prior: number };
  notification_soft_ask_accepted: { trigger: "saved_listing" | "campus_selected" | "post_publish_landlord"; os_permission_result: "granted" | "denied" | "undetermined" };
  notification_soft_ask_declined: { trigger: "saved_listing" | "campus_selected" | "post_publish_landlord"; dismiss_count_after: number };
  notification_preference_changed: { setting_key: "savedPriceDropPushEnabled" | "savedAvailabilityPushEnabled" | "campusDigestPushEnabled" | "areaAlertsPushEnabled" | "expiryPushEnabled" | "expiryEmailEnabled"; enabled: boolean };
  landlord_wizard_started: { entry_mode: "new" | "resume_draft" | "existing_place"; initial_screen: string };
  landlord_wizard_step_viewed: { screen: string; step_index: number; place_kind: Place; units_count: number };
  landlord_wizard_step_completed: { screen: string; step_index: number; place_kind: Place; units_count: number; photos_count?: number };
  landlord_wizard_step_blocked: { screen: string; error_fields: string[] };
  landlord_wizard_publish_submitted: { place_kind: Exclude<Place, null>; units_count: number; expected_credits_total: number; has_sufficient_credits: boolean };
  listing_publish_failed: { reason_code: "insufficient_credits" | "validation" | "conflict" | "network" | "server" };
};

type ForbiddenKey = "email" | "phone" | "whatsapp" | "whatsappNumber" | "password" | "token" | "otp" | "code" | "message" | "fullName" | "name" | "address" | "q";
export type NoPII<T> = T & { [K in ForbiddenKey]?: never };
export type EventName = keyof AnalyticsEvents;

// Runtime allowlist also protects calls from untyped JavaScript and future changes.
export const eventKeys: { [K in EventName]: readonly (keyof AnalyticsEvents[K])[] } = {
  onboarding_started: ["flow", "entry_source", "starting_step_index"],
  onboarding_step_viewed: ["flow", "step_index", "step_id"],
  onboarding_step_completed: ["flow", "step_index", "step_id", "skipped", "selection_bucket"],
  onboarding_completed: ["flow", "steps_completed", "has_location", "location_kind", "max_budget_usd", "listing_type"],
  onboarding_abandoned: ["flow", "last_step_index", "last_step_id", "reason"],
  auth_screen_viewed: ["mode", "trigger"], auth_signup_started: ["method"], auth_signup_otp_viewed: ["method"],
  auth_signup_completed: ["method", "trigger", "role"], auth_signin_completed: ["method", "role"],
  auth_password_reset_started: [], auth_password_reset_completed: [],
  auth_abandoned: ["mode", "last_step", "had_error"], campus_set: ["campus_id", "institution_slug", "source", "is_change"],
  search_performed: ["is_first_search", "mode", "source", "has_text_query", "location_kind", "location_id", "campus_id", "institution_slug", "areas_count", "active_filter_count", "sort", "results_count"],
  search_filters_opened: ["mode", "surface"],
  search_filters_used: ["mode", "active_filter_count", "changed_filters", "min_rent_usd", "max_rent_usd", "listing_types", "electricity", "water", "wifi_included", "students_only", "gender_restrictions", "areas_count", "university_slugs_count"],
  listing_viewed: ["listing_id", "listing_type", "area", "monthly_rent_usd", "availability", "is_featured", "source"],
  listing_saved: ["listing_id", "listing_type", "area", "monthly_rent_usd", "saved_count_after", "is_first_save"],
  listing_unsaved: ["listing_id", "saved_count_after"], whatsapp_contact_tapped: ["listing_id", "surface", "can_contact", "availability"],
  whatsapp_contact_handoff: ["listing_id", "filled_optional_fields", "skipped_questions", "has_move_in_date"],
  notification_soft_ask_shown: ["trigger", "dismiss_count_prior"], notification_soft_ask_accepted: ["trigger", "os_permission_result"],
  notification_soft_ask_declined: ["trigger", "dismiss_count_after"], notification_preference_changed: ["setting_key", "enabled"],
  landlord_wizard_started: ["entry_mode", "initial_screen"], landlord_wizard_step_viewed: ["screen", "step_index", "place_kind", "units_count"],
  landlord_wizard_step_completed: ["screen", "step_index", "place_kind", "units_count", "photos_count"],
  landlord_wizard_step_blocked: ["screen", "error_fields"], landlord_wizard_publish_submitted: ["place_kind", "units_count", "expected_credits_total", "has_sufficient_credits"],
  listing_publish_failed: ["reason_code"],
};
