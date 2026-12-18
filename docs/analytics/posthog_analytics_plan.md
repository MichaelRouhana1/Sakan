# Studently — PostHog Product Analytics Plan (v1)

> [!IMPORTANT]
> **Plan only — zero code written, zero packages installed.**
> Designed for **PostHog EU Cloud** (`https://eu.i.posthog.com`), Expo SDK `^58.0.0` / React Native `0.88.1` (iOS, Android, Web), and Express (`backend/`), with zero PII and zero cross-app tracking (no ATT required).

---

## 1. SDKs & Expo Compatibility Matrix

### Chosen Packages
Instead of forcing `posthog-react-native` across web or sprinkling SDK calls inside screens, use **three platform-appropriate PostHog packages behind one shared Studently analytics wrapper**:

| Target | Package(s) | Why |
| :--- | :--- | :--- |
| **Native (iOS & Android)** | `posthog-react-native` + pre-bundled Expo peer deps (`expo-file-system`, `expo-application`, `expo-localization`, alongside already-installed `expo-device` & `@react-native-async-storage/async-storage`) + optional `posthog-react-native-session-replay` | Official RN SDK with offline queue persistence via `expo-file-system` / `AsyncStorage`, `optOut()`, feature flags, and native view-level replay masking. |
| **Web (Expo Web)** | `posthog-js` | Cleaner and lighter on web than RN Web shims; gives native DOM session replay, accurate browser UTM/referrer capture, `.ph-no-capture` / `maskAllInputs`, and clean SPA route tracking with Expo Router `usePathname()`. |
| **Backend (Express)** | `posthog-node` | Authoritative server-side events (`listing_published`, `credits_purchase_completed`, `credits_purchase_failed`) that cannot be lost to ad-blockers, flaky mobile networks, or app switching during Whish checkout. |

### Verified Expo `^58.0.0` (`react-native 0.88.1`) Compatibility: Expo Go vs Dev Build

Currently `frontend/package.json` uses `"expo": "^58.0.0"` with `"expo-dev-client": "~58.0.22"` already installed.

| Capability | Expo Go (Current Dev) | Custom Dev Build (`expo-dev-client` / EAS) & Store Builds | Web (`posthog-js`) | Notes |
| :--- | :---: | :---: | :---: | :--- |
| **Custom events (`capture`)** | ✅ Yes | ✅ Yes | ✅ Yes | Pure JS + `AsyncStorage` / `expo-file-system` (pre-bundled in Expo Go). |
| **Identity (`identify` / `reset`)** | ✅ Yes | ✅ Yes | ✅ Yes | Ties anonymous pre-auth funnel to Clerk ID. |
| **Screen views (`screen`)** | ✅ Yes | ✅ Yes | ✅ Yes | Driven manually by Expo Router `usePathname()` inside `_layout.native.tsx` & `_layout.tsx` (more reliable than auto-listeners). |
| **Feature flags / Remote kill switch** | ✅ Yes | ✅ Yes | ✅ Yes | Works over HTTPS in Expo Go and builds. |
| **Opt-out (`optOut` / `optIn`)** | ✅ Yes | ✅ Yes | ✅ Yes | Persisted locally before init and updated live on toggle. |
| **Session Replay** | ❌ **No** | ✅ **Yes** | ✅ **Yes** | `posthog-react-native-session-replay` ships custom native Swift/Kotlin modules not present in Expo Go. Our native wrapper MUST guard replay with `Constants.appOwnership !== "expo"` (and `EXPO_PUBLIC_POSTHOG_REPLAY_ENABLED === "true"`) so Expo Go never crashes. |

---

## 2. Setup: EU Cloud, Env Vars, Shared Wrapper & Kill Switches

### EU Cloud Host
All clients point exclusively to PostHog EU Cloud:
- **Ingestion / API host:** `https://eu.i.posthog.com`
- **Dashboard UI:** `https://eu.posthog.com`

### Environment Variables

**Frontend (`frontend/.env.example` — public project API key ONLY, never personal/private keys):**
```env
EXPO_PUBLIC_POSTHOG_API_KEY=
EXPO_PUBLIC_POSTHOG_HOST=https://eu.i.posthog.com
EXPO_PUBLIC_ANALYTICS_ENABLED=true
EXPO_PUBLIC_POSTHOG_REPLAY_ENABLED=false
```
> Keep `EXPO_PUBLIC_POSTHOG_REPLAY_ENABLED=false` in local `.env` / Expo Go; enable (`true`) in EAS preview/production builds and web production.

**Backend (`backend/.env.example` & validated in [env.ts](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/backend/src/config/env.ts)):**
```env
POSTHOG_API_KEY=
POSTHOG_HOST=https://eu.i.posthog.com
POSTHOG_ENABLED=true
```
> Automatically disabled when `NODE_ENV === "test"` or when `POSTHOG_API_KEY` is blank so CI/test suites never send network traffic.

### One Shared Wrapper (Screens Never Import PostHog Directly)
Matches Studently's existing `.ts` / `.native.ts` / `.web.ts` split (like `NotificationBootstrap` and `SquishSwitch`):

- `frontend/features/analytics/events.ts` — Strongly typed discriminated union / event-to-props map for **every** allowed event + forbidden-key compile-time guard so PII fields (`email`, `phone`, `whatsappNumber`, `message`, `name`) cannot even compile.
- `frontend/features/analytics/sanitize.ts` — Runtime key blocklist (`email`, `phone`, `whatsapp`, `password`, `token`, `otp`, `code`, `message`, `fullName`, `address`) + error-swallowing guard so analytics can never crash UI flows.
- `frontend/features/analytics/analytics.ts` / `.native.ts` / `.web.ts` — Exports one clean interface:
  - `initAnalytics()`
  - `track(event, props)`
  - `screen(name, props?)`
  - `identifyUser(clerkId, personProps)`
  - `resetUser()`
  - `setAnalyticsOptOut(optOut: boolean)` / `isAnalyticsOptedOut()`
- `frontend/features/analytics/useScreenTracking.ts` — Hook mounted once inside `RootLayoutNav` in [app/_layout.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/app/_layout.tsx) and [app/_layout.native.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/app/_layout.native.tsx) using `usePathname()`, normalizing dynamic routes (e.g., `/listing/[id]` with `listing_id` in properties rather than creating thousands of unique route names, and skipping `/admin*`).
- `backend/src/lib/analytics.ts` — Singleton `PostHog` client (`host: env.POSTHOG_HOST`, `flushAt: 20`, `flushInterval: 10_000`, `enable: Boolean(env.POSTHOG_API_KEY) && env.POSTHOG_ENABLED && env.NODE_ENV !== "test"`), exposing `captureServerEvent(clerkId, event, props)` and `shutdownAnalytics()` called on `SIGTERM`/`SIGINT` in `backend/src/index.ts`.

### Three-Layer Kill Switch
1. **Build/runtime env switch:** Set `EXPO_PUBLIC_ANALYTICS_ENABLED=false` (or empty API key) / `POSTHOG_ENABLED=false` → all calls become instant synchronous no-ops.
2. **Remote PostHog switch (no app release needed):** Feature flag / remote config `analytics_replay_enabled` (disables mobile/web replay remotely in seconds if battery, performance, or quota spikes) + PostHog Project Ingestion controls on `eu.posthog.com`.
3. **User privacy opt-out switch:** Stored locally (`@studently/analytics_opt_out`), calling PostHog `optOut()` and short-circuiting `track`/`screen`/`identify`.

---

## 3. Identity Lifecycle (Clerk ID Only — Zero Split Identities)

> [!CAUTION]
> **Critical identity rule verified from Studently's codebase:**
> Studently has **two** user IDs:
> 1. `users.id` — internal Postgres UUID (`GET /api/users/me` returns this as `user.id`, and `req.user.id` in Express).
> 2. **Clerk User ID** (`user_...`) — `clerkUser.id` on frontend ([AuthSessionProvider.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/features/auth/AuthSessionProvider.tsx)) and `req.user.clerkId` / `users.clerkId` on backend ([auth.ts](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/backend/src/middleware/auth.ts), [users.ts](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/backend/src/db/schema/users.ts)).
>
> **PostHog `distinctId` MUST ALWAYS be the Clerk User ID (`user_...`), NEVER Postgres `users.id`.** In [credits.service.ts](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/backend/src/modules/credits/credits.service.ts) where Whish settlement callbacks only receive `tx.userId` (Postgres UUID), look up `users.clerkId` before capturing the event so frontend and backend events merge onto one PostHog person profile.

### Lifecycle Flow
1. **Cold start / guest browsing:** PostHog generates and persists an anonymous `distinct_id` (UUID in `AsyncStorage` / `localStorage`). Pre-auth browsing, `MatcherSheet` onboarding, searches, views, and `auth_screen_viewed` attach to this anonymous ID. (`person_profiles: "identified_only"` avoids creating noisy Postgres person records in PostHog until sign-in.)
2. **Sign-in / Sign-up ([AuthSessionProvider.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/features/auth/AuthSessionProvider.tsx)):** Once both `clerkUser?.id` and `me` (`GET /api/users/me`) resolve, call:
   ```ts
   identifyUser(clerkUser.id, {
     role: me.role === "poster" ? "landlord" : "student",
     campus_id: me.campusId ?? null,
     has_campus: Boolean(me.campusId),
     locale: deviceLocale,
     app_platform: Platform.OS, // "ios" | "android" | "web"
   });
   ```
   PostHog automatically aliases the pre-auth anonymous ID into `clerkUser.id`, preserving onboarding/search attribution before login! *(Also expose `clerkId` on `User` in [frontend/types/user.ts](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/types/user.ts) for consistency.)*
3. **Campus or role update:** Re-call `identifyUser(clerkUser.id, { role, campus_id, has_campus })` right after `setCampus` or `first publish` promotes `renter -> poster`.
4. **Sign-out (`AuthSessionProvider.logout()`):** Call `resetUser()` (`posthog.reset()`) right alongside `clearSession()` and `queryClient.clear()`, generating a clean new anonymous ID so another account on the same device never merges with the previous user.

**Zero PII allowed in `identify()` or event properties:** Never pass `email`, `phone`, `whatsappNumber`, `firstName`, `lastName`, `imageUrl`, or free-text bio/inquiry notes.

---

## 4. Event Catalog (`snake_case`: `object_action`)

Every event below will live in `frontend/features/analytics/events.ts` (client) or `backend/src/lib/analytics.ts` (server). Global super-properties (`app_platform`, `app_version`, `release_channel`, `is_authenticated`) are attached automatically by the wrapper.

### A. Onboarding ("Find my place" Matcher & Post-Signup Campus Prompt)
Studently allows guest browsing on cold start ([app/index.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/app/index.tsx)), with guided student onboarding happening in [MatcherSheet.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/matcher/MatcherSheet.tsx) (`QUESTIONS` in [questions.ts](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/features/matcher/questions.ts): `type` → `budget` → `location` → `gender` → `power` → `wifi`) and post-signup campus selection in [AppHomeScreen.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/home/AppHomeScreen.tsx).

| Event Name | Source & Hook Point | Properties (No PII) |
| :--- | :--- | :--- |
| `onboarding_started` | Client · `MatcherSheet.tsx` open / `find.tsx` | `flow`: `'matcher'`, `entry_source`: `'hero_cta' \| 'fab' \| 'search_guide' \| 'footer' \| 'resume'`, `starting_step_index`: `number` |
| `onboarding_step_viewed` | Client · `MatcherSheet.tsx` step change & `AppHomeScreen.tsx` `!user.campusId` modal | `flow`: `'matcher' \| 'post_signup_campus'`, `step_index`: `0..5`, `step_id`: `'type' \| 'budget' \| 'location' \| 'gender' \| 'power' \| 'wifi' \| 'campus_prompt'` |
| `onboarding_step_completed` | Client · `MatcherSheet.tsx` step advance | `flow`: `'matcher'`, `step_index`: `0..5`, `step_id`: `'type' \| 'budget' \| 'location' \| 'gender' \| 'power' \| 'wifi'`, `skipped`: `boolean`, `selection_bucket` (enum/count only, e.g. `'private_room'`, `'budget_300_500'`, `'campus'`, `'girls_only'`) |
| `onboarding_completed` | Client · `MatcherSheet.tsx` `onApply` | `flow`: `'matcher'`, `steps_completed`: `number`, `has_location`: `boolean`, `location_kind`: `'area' \| 'campus' \| 'none'`, `max_budget_usd`: `number \| null`, `listing_type`: `string \| null` |
| `onboarding_abandoned` | Client · `MatcherSheet.tsx` close before finish / `AppHomeScreen` dismiss | `flow`: `'matcher' \| 'post_signup_campus'`, `last_step_index`: `number`, `last_step_id`: `string`, `reason`: `'close_button' \| 'backdrop' \| 'skip_now'` |

### B. Authentication (Login / Sign-Up Drop-Off)
Hooked into [StudentlyAuthModal.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/auth/StudentlyAuthModal.tsx) (`signInStep`, `signUpStep`, OAuth vs Email+OTP) and [AuthSessionProvider.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/features/auth/AuthSessionProvider.tsx).

| Event Name | Source & Hook Point | Properties (No PII) |
| :--- | :--- | :--- |
| `auth_screen_viewed` | Client · `StudentlyAuthModal.tsx` open & `CreationWizard.tsx` auth gate | `mode`: `'sign_in' \| 'sign_up'`, `trigger`: `'save_listing' \| 'profile' \| 'create_listing' \| 'campus_prompt' \| 'matcher' \| 'direct'` |
| `auth_signup_started` | Client · `StudentlyAuthModal.tsx` submit email / tap OAuth in Sign-Up mode | `method`: `'email_otp' \| 'google' \| 'apple' \| 'facebook'` |
| `auth_signup_otp_viewed` | Client · `StudentlyAuthModal.tsx` `signUpStep === 'verify'` | `method`: `'email_otp'` *(pins exact drop-off at 6-digit Clerk code)* |
| `auth_signup_completed` | Client · `AuthSessionProvider.tsx` first sync when Clerk user is newly created (`createdAt` recent / new DB user flag from `POST /api/users/sync`) | `method`: `'email_otp' \| 'google' \| 'apple' \| 'facebook' \| 'unknown'`, `trigger`: `string`, `role`: `'renter' \| 'poster'` |
| `auth_signin_completed` | Client · `AuthSessionProvider.tsx` sync for existing user | `method`: `string`, `role`: `'renter' \| 'poster'` |
| `auth_abandoned` | Client · `StudentlyAuthModal.tsx` close before completion | `mode`: `'sign_in' \| 'sign_up'`, `last_step`: `'credentials' \| 'email' \| 'verify'`, `had_error`: `boolean` |

### C. Campus Selection
Hooked into post-signup campus modal in [AppHomeScreen.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/home/AppHomeScreen.tsx), [MobileProfileScreen.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/profile/MobileProfileScreen.tsx), and [ProfileWeb.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/web/ProfileWeb.tsx).

| Event Name | Source & Hook Point | Properties (No PII) |
| :--- | :--- | :--- |
| `campus_set` | Client · mutation `onSuccess` on `PATCH /api/users/me/campus` | `campus_id`: `string`, `institution_slug`: `string \| null`, `source`: `'post_signup_modal' \| 'profile_settings'`, `is_change`: `boolean` |

### D. Search, Filters, Listing Views, Saves & WhatsApp Contact
Hooked into [AppSearchScreen.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/search/AppSearchScreen.tsx), [FindBrowse.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/web/FindBrowse.tsx), [BrowseFiltersPanel.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/listings/BrowseFiltersPanel.tsx), [FindFiltersDialog.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/web/FindFiltersDialog.tsx), [ListingDetailMobile.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/listings/detail/ListingDetailMobile.tsx), [ListingDetailWeb.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/web/ListingDetailWeb.tsx), [useSavedListings.ts](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/features/saved/useSavedListings.ts), and [useWhatsAppInquiry.ts](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/features/listings/useWhatsAppInquiry.ts).

| Event Name | Source & Hook Point | Properties (No PII) |
| :--- | :--- | :--- |
| `search_performed` | Client · when search results settle on initial search submit or source navigation (deduped per submit/filter change, not every keystroke) | `is_first_search`: `boolean`, `mode`: `'list' \| 'map'`, `source`: `'search_bar' \| 'home_area_tile' \| 'home_uni_tile' \| 'matcher_apply' \| 'recent_search' \| 'push_digest' \| 'filters' \| 'direct'`, `has_text_query`: `boolean`, `location_kind`: `'area' \| 'campus' \| 'street' \| 'hood' \| 'university' \| 'none'`, `campus_id`: `string \| null`, `institution_slug`: `string \| null`, `areas_count`: `number`, `active_filter_count`: `number`, `sort`: `string`, `results_count`: `number` |
| `search_filters_opened` | Client · `BrowseFiltersPanel` / `FindFiltersDialog` open | `mode`: `'list' \| 'map'`, `surface`: `'drawer' \| 'sheet' \| 'dialog'` |
| `search_filters_used` | Client · `onApply` / filter pill toggle | `mode`: `'list' \| 'map'`, `active_filter_count`: `number`, `changed_filters`: `string[]` (e.g. `['budget','electricity','wifiIncluded']`), `min_rent_usd`: `number \| null`, `max_rent_usd`: `number \| null`, `listing_types`: `string[]`, `electricity`: `string[]`, `water`: `string[]`, `wifi_included`: `boolean`, `students_only`: `boolean`, `gender_restrictions`: `string[]`, `areas_count`: `number`, `university_slugs_count`: `number` |
| `listing_viewed` | Client · `ListingDetailMobile` / `ListingDetailWeb` once listing data resolves | `listing_id`: `string`, `listing_type`: `string`, `area`: `string \| null`, `monthly_rent_usd`: `number`, `availability`: `string`, `is_featured`: `boolean`, `source`: `'search' \| 'map' \| 'home' \| 'saved' \| 'push' \| 'deep_link' \| 'direct'` |
| `listing_saved` | Client · `useToggleSaved` optimistic add (`isSaved -> true`) | `listing_id`: `string`, `listing_type`: `string`, `area`: `string \| null`, `monthly_rent_usd`: `number`, `saved_count_after`: `number`, `is_first_save`: `boolean` |
| `listing_unsaved` | Client · `useToggleSaved` remove (`isSaved -> false`) | `listing_id`: `string`, `saved_count_after`: `number` |
| `whatsapp_contact_tapped` | Client · `useWhatsAppInquiry.open()` (user taps WhatsApp CTA) | `listing_id`: `string`, `surface`: `'bottom_bar' \| 'contact_card' \| 'room_row' \| 'web_sidebar'`, `can_contact`: `boolean`, `availability`: `string` |
| `whatsapp_contact_handoff` | Client · `useWhatsAppInquiry.handoffWhatsApp()` (opens `wa.me` / `whatsapp://` right as `recordListingContactTap` runs) | `listing_id`: `string`, `filled_optional_fields`: `number`, `skipped_questions`: `boolean`, `has_move_in_date`: `boolean` *(boolean/count ONLY — never inquiry text, move-in date string, or phone number)* |

### E. Notifications Soft-Ask & Preferences (Native)
Hooked into [NotificationSoftAskSheet.native.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/notifications/NotificationSoftAskSheet.native.tsx), [LandlordPostPublishPushCard.native.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/notifications/LandlordPostPublishPushCard.native.tsx), and [MobileProfileScreen.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/profile/MobileProfileScreen.tsx) Notifications sheet.

| Event Name | Source & Hook Point | Properties (No PII) |
| :--- | :--- | :--- |
| `notification_soft_ask_shown` | Client (Native) · sheet/card becomes visible | `trigger`: `'saved_listing' \| 'campus_selected' \| 'post_publish_landlord'`, `dismiss_count_prior`: `number` |
| `notification_soft_ask_accepted` | Client (Native) · user taps `"Turn on"`, resolved after OS prompt | `trigger`: `'saved_listing' \| 'campus_selected' \| 'post_publish_landlord'`, `os_permission_result`: `'granted' \| 'denied' \| 'undetermined'` |
| `notification_soft_ask_declined` | Client (Native) · user taps `"Not now"` / dismiss | `trigger`: `'saved_listing' \| 'campus_selected' \| 'post_publish_landlord'`, `dismiss_count_after`: `number` |
| `notification_preference_changed` | Client (Native) · `PATCH /api/users/me/notification-preferences` | `setting_key`: `'savedPriceDropPushEnabled' \| 'savedAvailabilityPushEnabled' \| 'campusDigestPushEnabled' \| 'areaAlertsPushEnabled' \| 'expiryPushEnabled' \| 'expiryEmailEnabled'`, `enabled`: `boolean` |

### F. Landlord Creation Wizard & Publish
Hooked into [CreationWizard.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/listings/create/CreationWizard.tsx) (`Screen` union in [v2/model.ts](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/features/listings/create/v2/model.ts)) and **server-side** in [unit-publish.service.ts](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/backend/src/modules/listings/unit-publish.service.ts).

| Event Name | Source & Hook Point | Properties (No PII) |
| :--- | :--- | :--- |
| `landlord_wizard_started` | Client · `CreationWizard.tsx` mount after auth | `entry_mode`: `'new' \| 'resume_draft' \| 'existing_place'`, `initial_screen`: `'place-intro' \| ...` |
| `landlord_wizard_step_viewed` | Client · `CreationWizard.tsx` `screen` transition (`useEffect([screen])`) | `screen`: `'place-intro' \| 'place-type' \| 'location' \| 'utilities' \| 'rules' \| 'unit-intro' \| 'layout' \| 'photos' \| 'rent' \| 'copy' \| 'card' \| 'another' \| 'review' \| 'success'`, `step_index`: `number`, `place_kind`: `'apartment' \| 'building' \| null`, `units_count`: `number` |
| `landlord_wizard_step_completed` | Client · Next/Continue press passes validation | `screen`: `string`, `step_index`: `number`, `place_kind`: `'apartment' \| 'building' \| null`, `units_count`: `number`, `photos_count`: `number` (on `'photos'`) |
| `landlord_wizard_step_blocked` | Client · validation error stops step transition | `screen`: `string`, `error_fields`: `string[]` (field keys only, e.g. `['photos', 'monthlyRentUsd']`) |
| `landlord_wizard_publish_submitted` | Client · Publish button pressed on `'review'` | `place_kind`: `'apartment' \| 'building'`, `units_count`: `number`, `expected_credits_total`: `number`, `has_sufficient_credits`: `boolean` |
| `listing_published` | **Server** · [unit-publish.service.ts](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/backend/src/modules/listings/unit-publish.service.ts) after DB tx commit (`captureServerEvent` using `req.user.clerkId`) | `place_id`: `string`, `listing_ids`: `string[]`, `units_count`: `number`, `credits_spent`: `number`, `place_kind`: `'apartment' \| 'building'`, `from_draft`: `boolean` |
| `listing_publish_failed` | Client / Server · publish rejected | `reason_code`: `'insufficient_credits' \| 'validation' \| 'conflict' \| 'network' \| 'server'` |

### G. Whish Credits Purchase
Hooked into [useWhishCheckout.ts](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/features/credits/useWhishCheckout.ts) / [useCreatePurchase.ts](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/features/credits/useCreatePurchase.ts) and **server-side** in [credits.service.ts](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/backend/src/modules/credits/credits.service.ts).

| Event Name | Source & Hook Point | Properties (No PII) |
| :--- | :--- | :--- |
| `credits_purchase_started` | Client · `useWhishCheckout.ts` when Whish checkout initiates | `pack_id`: `string \| null`, `bundle_type`: `string \| null`, `catalog_version`: `string \| null`, `channel`: `'whish'`, `entry_source`: `'wizard_review' \| 'promote' \| 'renew' \| 'credits_wallet'` |
| `credits_purchase_completed` | **Server** · `credits.service.ts` `settleByTransaction` when outcome = `'approved'` *(resolves `users.clerkId`)* | `pack_id`: `string \| null`, `bundle_type`: `string \| null`, `credits_granted`: `number`, `amount_usd`: `number`, `channel`: `'whish'`, `currency`: `'USD'` |
| `credits_purchase_failed` | **Server** · `credits.service.ts` `settleByTransaction` when outcome = `'rejected'` / failed | `pack_id`: `string \| null`, `channel`: `'whish'`, `reason`: `string` |

---

## 5. Day-1 PostHog Funnels

### Funnel 1: Student Onboarding → Signup → Campus → First Activation (Primary Goal)
Built as an ordered PostHog Funnel (`30-day` conversion window, split by `app_platform` & `campus_id`):
1. `Application Opened` *(or first `search_performed` / `$screen`)* — Entry into Studently
2. `auth_screen_viewed` — Reached Login / Sign-Up modal
3. `auth_signup_completed` — Finished Clerk sign-up *(check breakdown of `auth_signup_started` → `auth_signup_otp_viewed` → `auth_signup_completed` to spot OTP abandonment)*
4. `campus_set` — Selected university campus
5. `search_performed` — Ran first search *(filterable with `is_first_search = true`)*
6. `listing_viewed` — Opened a listing detail page
7. **Activation Goal (two companion funnels):**
   - **Save Goal:** `listing_saved`
   - **Lead Goal:** `whatsapp_contact_tapped` → `whatsapp_contact_handoff`

### Funnel 2: Guided "Find my place" Matcher Drop-Off
Built directly from `onboarding_step_viewed` filtered by `flow = 'matcher'` and step breakdown (`step_id`):
1. `onboarding_started`
2. `onboarding_step_viewed` (`step_id = 'type'`)
3. `onboarding_step_viewed` (`step_id = 'budget'`)
4. `onboarding_step_viewed` (`step_id = 'location'`)
5. `onboarding_step_viewed` (`step_id = 'gender'`)
6. `onboarding_step_viewed` (`step_id = 'power'`)
7. `onboarding_step_viewed` (`step_id = 'wifi'`)
8. `onboarding_completed`
9. `search_performed` (`source = 'matcher_apply'`)

### Funnel 3: Landlord Creation Wizard → Published
Ordered funnel on `landlord_wizard_step_viewed` (filtering `screen` for each canonical step) ending at the authoritative server event:
1. `landlord_wizard_started`
2. `landlord_wizard_step_viewed` (`screen = 'place-type'`) → `'location'` → `'utilities'` → `'rules'` → `'layout'` → `'photos'` → `'rent'` → `'copy'` → `'card'` → `'another'` → `'review'`
3. `landlord_wizard_publish_submitted`
4. `listing_published` *(server-verified)*

### Funnel 4: Landlord Whish Credits Top-Up Conversion
1. `credits_purchase_started`
2. `credits_purchase_completed` *(server-verified; companion breakdown by `credits_purchase_failed` reason)*

### Funnel 5: Push Notification Opt-In Conversion (Native)
1. `notification_soft_ask_shown` *(breakdown by `trigger`: `saved_listing`, `campus_selected`, `post_publish_landlord`)*
2. `notification_soft_ask_accepted` (`os_permission_result = 'granted'`)

---

## 6. Privacy, Session Replay Masking, Opt-Out, App Store & ATT

### Session Replay Masking Rules
- **Web (`posthog-js`):**
  ```ts
  session_recording: {
    maskAllInputs: true,          // masks EVERY <input> / <textarea> (emails, passwords, OTPs, phones, inquiries)
    maskTextSelector: ".ph-mask", // extra opt-in masking class
    blockClass: "ph-no-capture",  // completely blacks out sensitive subtrees
  }
  ```
- **Native Dev/Prod Builds (`posthog-react-native` + `posthog-react-native-session-replay`):**
  ```ts
  enableSessionReplay: canEnableNativeReplay(), // false in Expo Go or when opted out
  sessionReplayConfig: {
    maskAllTextInputs: true,
    maskAllSandboxedViews: true,
    maskAllImages: false, // keep listing photos visible unless marked sensitive
  }
  ```
- **Sensitive Screens / Subtrees Explicitly Masked (`ph-no-capture` / `PostHogMaskView`):**
  1. [StudentlyAuthModal.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/auth/StudentlyAuthModal.tsx) — Email, password, 6-digit OTP verification inputs.
  2. [PersonalInfoModal.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/profile/PersonalInfoModal.tsx) & [DeviceHistoryMobileSection.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/profile/DeviceHistoryMobileSection.tsx) — Account contact details & device history.
  3. [CreateStepContact.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/listings/create/CreateStepContact.tsx) / phone fields — Landlord WhatsApp phone numbers.
  4. [WhatsAppInquirySheet.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/listings/detail/WhatsAppInquirySheet.tsx) & [WhatsAppMessagePreview.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/listings/detail/WhatsAppMessagePreview.tsx) — Student message draft & landlord number.
  5. Whish external checkout / promotion wallet balances (`/hosting/listing/[id]/...`).
  6. `/admin*` routes — **Do not capture replay or analytics on Admin routes.**

### Strict Event Payload Rules
- Never log raw message text, WhatsApp phone numbers, emails, names, passwords, Clerk tokens, or exact device GPS coordinates.
- For `search_performed`, log `has_text_query: boolean` and structured `location_id` / `campus_id` **without** logging arbitrary free-text `q` strings (prevents leaking phone numbers or names if someone pastes them into search, and also simplifies App Store Privacy disclosure).

### User Opt-Out Toggle (Profile Settings)
Add a **`"Share usage analytics"`** `SquishSwitch` + 1-line subtitle (*"Helps us fix confusing steps and improve search. Never includes your messages, phone, or email."*) in:
- **Mobile:** `"Privacy & data"` sheet in [MobileProfileScreen.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/profile/MobileProfileScreen.tsx) (right alongside the existing `PrivacyItem` rows).
- **Web:** `"Privacy"` section in [ProfileWeb.tsx](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/web/ProfileWeb.tsx).

Behavior:
- Stored locally under `@studently/analytics_opt_out` (`AsyncStorage` / `localStorage`) so it works **signed out** and before network calls on cold launch.
- When toggled **off**: immediately calls `posthog.optOut()`, disables replay capture, and skips all subsequent `track()`/`screen()`/`identifyUser()` calls.

### Privacy Policy Additions (Before Shipping)
Add a **"Product Analytics"** subsection covering:
1. **Provider & Hosting:** PostHog (EU Cloud infrastructure — data stored in the EU).
2. **Data Collected:** Pseudonymous account identifier (Clerk user ID when signed in, random app-instance ID when signed out), in-app interactions (onboarding progress, searches/filter selections, saves, wizard steps, purchase status), coarse device metadata (OS, app version, device model), and — when enabled on production builds — masked visual session recordings where all text inputs, passwords, contact numbers, and chat previews are hidden.
3. **What We Never Collect in Analytics:** No emails, phone numbers, messages, passwords, payment card details, or cross-app tracking data. Studently never sells data or shares analytics with ad networks.
4. **Your Choice:** How to opt out at any time in **Profile → Privacy & data → Share usage analytics**.

### Apple App Store Privacy Labels & ATT Confirmation
- **App Tracking Transparency (ATT): NOT REQUIRED.**
  - Studently uses PostHog purely as **first-party product analytics** with no ad SDKs, no IDFA access, and zero tracking across other companies' apps or websites. Do **not** add `NSUserTrackingUsageDescription` or an ATT prompt.
- **App Store Connect Privacy Questionnaire:**
  - *Data Used to Track You:* **No / None**.
  - *Data Linked to You* (because signed-in events use Clerk User ID, and select **Analytics** / **App Functionality** — NOT Third-Party Advertising):
    1. **Identifiers → User ID** (Analytics)
    2. **Usage Data → Product Interaction** (Analytics)
    3. **Diagnostics → Other Diagnostic Data** *(if session replay is enabled in native production builds; Analytics / App Functionality)*
  - *(Verify **Google Play Data Safety** at release too: disclose `App interactions` + `Device or other IDs`, encrypted in transit, optional opt-out, not shared with advertisers.)*
  - *(Run an EAS prebuild check on `PrivacyInfo.xcprivacy` so any required-reason APIs used by `AsyncStorage` / `expo-file-system` / `posthog-react-native` are declared cleanly in `app.config.js`.)*

---

## 7. What Stays in Studently Admin / Backend vs What Moves to PostHog

Verified directly in the codebase:

| Existing Module / File | Current State | Decision | Why |
| :--- | :--- | :--- | :--- |
| [listing-activity.service.ts](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/backend/src/modules/listing-activity/listing-activity.service.ts) (`listing_activity_events`, `view_count`, `contact_tap_count`, `promotion_campaigns`) | Real Postgres tracking used by `POST /api/listings/:id/view` & `/contact-tap` | **STAYS in Backend** | Powers landlord dashboards (`GET /api/listings/mine/analytics`, `/api/listings/:id/analytics`, `/api/promotions/:id/analytics`) and promoted listing attribution. Client-side PostHog cannot replace billing/host ROI truth because ad-blockers or user opt-outs affect PostHog. |
| [admin.service.ts](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/backend/src/modules/admin/admin.service.ts) (`overview()` + verification/reports/transactions) | Real Postgres operational queries | **STAYS in Backend** | Moderation queue, pending Whish approvals, open listing reports, active listing totals, and trust/safety audit logs belong in the admin console. |
| [analyticsSource.ts](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/admin-neu/analytics/analyticsSource.ts) (`/admin/analytics` "User Trends") | **100% Mock (`mockStore.ts`)** — code comment notes *"No DAU / MAU / session / lastActive events"* | **MOVE TO POSTHOG (Redundant)** | Do **not** build custom Postgres DAU/MAU/cohort/retention tables. Use PostHog EU Trends & Retention dashboards instead (optionally link out or hide this mock screen later). |
| [conversionSource.ts](file:///c:/Users/ERGOS/OneDrive/Desktop/Sakan-git/frontend/components/admin-neu/conversion/conversionSource.ts) (`/admin/conversion` "Listing Conversion Funnel") | **Mock Store** — code comment notes *"no lastStepId / wizard event log"* | **MOVE TO POSTHOG (Redundant)** | Wizard step funnel and drop-off analysis belong in PostHog (`landlord_wizard_step_viewed` / `listing_published`). Only keep `creation_drafts` reminder tooling if you ever want outbound landlord draft nudges inside admin. |

---

## 8. Monthly Event & Replay Volume vs PostHog Free Tier

**PostHog Free Tier Baseline:** **1,000,000 events / month** and **5,000 session recordings / month** (soft billing controls available in EU Cloud).

### Assumptions
- Typical active user averages **~3.5 sessions / month** (~18 events/session on average across browsing, screen views, filters, detail opens, and occasional saves/WhatsApp/onboarding): **~63 events / MAU / month**.
- Landlords are ~5–10% of MAU (~40 events per active wizard/publish/credits session, fewer total sessions).

| Metric | 500 MAU | 5,000 MAU | Free Tier Limit | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Estimated Sessions / month** | ~1,750 | ~17,500 | — | — |
| **Estimated Events / month** | **~32,000 – 40,000** (~3–4% of limit) | **~320,000 – 400,000** (~32–40% of limit) | **1,000,000** | ✅ Comfortably **Free** at both 500 and 5,000 MAU |
| **Session Recordings @ 100% capture** | **~1,400 – 1,750** | ~14,000 – 17,500 | **5,000** | ⚠️ OK at 500 MAU, **3× over limit at 5,000 MAU** |
| **Session Recordings with Smart Sampling** *(see below)* | ~1,400 – 1,750 (100% early on) | **~3,500 – 4,400** (~25% sample or `<5s` bounce skipped) | **5,000** | ✅ Stays **Free** even at 5,000 MAU |

### Practical Quota Guardrails
1. **Never sample events** — keep **100% of custom events** (`320K–400K` at 5,000 MAU still leaves ~60% headroom under 1M).
2. **Keep `autocapture: false` on web and RN** — rely on our explicit event catalog + Expo Router `screen()` tracking instead of noisy generic click/layout autocapture, which cuts junk events by 3–5×.
3. **Configure Session Replay throttling cleanly:**
   - Start at **100% recording** while under ~1,000 MAU so you can watch every onboarding/wizard drop-off.
   - Above ~1,000 MAU, drop Web/Native replay sampling to **20–25%** (`sampleRate` in PostHog Project Settings → Replay, remote-controlled without an app update) and skip sub-5s bounces (`minimumDurationMilliseconds: 5000`).

---

## Open Decisions Before Building

1. **Web Search Keyword (`q`):** Confirm you agree with logging `has_text_query: boolean` + structured `location_id` / `campus_id` (recommended for clean privacy + cleaner App Store Search History handling), OR tell me if you want raw search keywords `q` tracked too.
2. **Analytics Opt-Out Persistence:** Start with **device-local opt-out** (`AsyncStorage` / `localStorage`, zero DB migration needed in v1), OR also sync an `analyticsOptOut` boolean onto `users` in Postgres later?
3. **Admin Mock Charts (`/admin/analytics` & `/admin/conversion`):** Leave them untouched for now, replace them with a simple `"Open PostHog EU"` link card once live, or keep `conversion` only for real `creation_drafts` stalled-draft reminders?
