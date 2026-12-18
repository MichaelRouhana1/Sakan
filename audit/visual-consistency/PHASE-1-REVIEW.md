# Studently — Phase 1 review

Scope: the Create experience, the approved shared sign-in/sign-up dialog, and the listing contact card, bottom bar and inquiry sheet. [Original audit](VISUAL-CONSISTENCY-AUDIT.md) · [Before/after highlights](phase-1/preview.png) · [Patch](phase-1.patch) · [Pre-existing files](pre-existing-changes.txt).

The backup `backup/before-identity-fixes` points to `449c728a54c7861cc326cee7b88b059d18455aae`, the same as HEAD. No commit. From the repository root, undo **only the nine source changes** with `git apply -R audit/visual-consistency/phase-1.patch`. The reverse dry run passed. The audit, checklist and images stay in place.

## What was verified

- **48 views × 2 widths = 96 side-by-side comparisons.** Each 390 or 1440 link opens a full-resolution pair, before on the left. Raw PNGs: `phase-1/{before,after}/{390,1440}/<same filename>`. Chrome, Expo web, 390 × 844 touch and 1440 × 900 desktop, reduced motion. Metro successfully bundled both Android and iOS; the screenshots are not native device captures.
- Signed-out gate, sign-in and registration forms, public listing and inquiry were opened in the running UI. The additional verification, auth feedback, post-login wizard, credit and listing availability cases use browser-local fixtures with the real components. The wizard header still sees a guest in these preview states; the account controls are not proof of a signed-in session. No account, draft, payment, listing, lead or outbound WhatsApp message was created. No live publish or real verification flow was exercised.
- Checked for horizontal page overflow and measured the changed active primaries: madder `#EA3F4A`, 52px high, 12px radius, including the default 1.1 desktop scale. DM Sans, ink `#1A1A1A`, page `#F9FAFB`. The wizard uses the Housing web header, a compact logo and wordmark on native, a 1600px outer content cap and 32px desktop toolbar/footer gutters; forms stay narrower. Housing heading tokens are 40/46 and 28/34 before desktop zoom. Password visibility now uses Show/Hide. Registration still says **Continue** before email verification.
- The draft loader previously reported “loading” even on a settled failure. It now lets the error view and Retry appear. Compare the failed-load screenshots below. No change to retry requests, auth handlers, eligibility, quote calculations or publishing.
- Frontend `node node_modules/typescript/bin/tsc --noEmit --pretty false`: **136 errors before and after**, identical full diagnostic output; 0 added. `git diff --check` passed. Wizard and auth recovery: 24 passed. WhatsApp helpers: 6 passed using the installed bundler to resolve Expo aliases and web imports. Contact entry wiring: 1 passed.
- Inquiry browser suite: 17/18 passed. The rented 390px case also failed on the pre-change bundle: the test expects Call, while the mobile bar hides both actions. Desktop retains Call. The separate host analytics test expects an outdated “Expires soon” / “Days left” source pattern in untouched `HostListingAnalyticsPage.tsx`. Neither behavior was changed.
- Scope boundary: `LButton`, themes, Housing navigation, admin, editor-shared fields and Phase 2 pages are unchanged. Secondary room-specific actions in `ListingDetailRooms` still open the updated inquiry. The existing mobile **Your role** tiles overlap in the empty review fixture, before and after. The responsible `CreateStepContact` is also used by Edit Listing; it was not changed. White on the required madder is approximately 3.96:1, below 4.5:1 for ordinary text. The locked shared colors were retained.

## Manual review

Unchecked boxes are the review list, not a claim of untested or failed behavior. Check each item at **both 390 mobile and 1440 desktop** unless marked otherwise. Check native equivalents on iOS/Android, especially safe areas, keyboard, Back and screen reader focus. Use a test account and sandbox for any state-changing action. Route IDs below are placeholders except the example listing.

### Create — `/create`

- [ ] Signed out: [390](phase-1/comparisons/390/wizard-gate.png) · [1440](phase-1/comparisons/1440/wizard-gate.png). One red Studently wordmark, Housing account menu, Sign in to continue and Back to Studently. Open and dismiss the dialog. Check the header and scale control do not duplicate.
- [ ] Entry points: `/create?new=1` for a fresh place, `/create?draftId=:draftId` to resume, `/create?placeId=:placeId` for an existing place. From `/hosting/listing` try Add listing and resume a draft. Existing-place mode skips shared steps and starts at layout; verify the shared-place summary, first Back behavior and locked fields.
- [ ] Every signed-in step: persistent Housing header, Save & exit, Saved/Saving/failed status, visible title, Back and progress strip, no overlapping footer, and a single primary action. Check browser Back, Android Back, narrow keyboard, scrolling, focus after Next, reduced motion and desktop 1.0/1.1. Exercise the development 1/2 selectors where available.
- [ ] 1. Place intro — [390](phase-1/comparisons/390/wizard-place-intro.png) · [1440](phase-1/comparisons/1440/wizard-place-intro.png). Poster/video, title and Next; Back saves and exits.
- [ ] 2. Place type — [390](phase-1/comparisons/390/wizard-place-type.png) · [1440](phase-1/comparisons/1440/wizard-place-type.png). Apartment vs building, selected state and Next.
- [ ] 3. Location — [390](phase-1/comparisons/390/wizard-location.png) · [1440](phase-1/comparisons/1440/wizard-location.png). Address, map pin, campus, missing results, delayed or unavailable map.
- [ ] 4. Utilities — [390](phase-1/comparisons/390/wizard-utilities.png) · [1440](phase-1/comparisons/1440/wizard-utilities.png). Building access, power, water and amenities. Check selected, unselected and dependent fields.
- [ ] 5. Rules — [390](phase-1/comparisons/390/wizard-rules.png) · [1440](phase-1/comparisons/1440/wizard-rules.png). Shared rules, restrictions and long copy.
- [ ] 6. Unit intro — [390](phase-1/comparisons/390/wizard-unit-intro.png) · [1440](phase-1/comparisons/1440/wizard-unit-intro.png). Second illustration, step transition and Back.
- [ ] 7. Layout — [390](phase-1/comparisons/390/wizard-layout.png) · [1440](phase-1/comparisons/1440/wizard-layout.png). Entire place, private and shared room, bed availability, property type and furnishing.
- [ ] 8. Photos — [390](phase-1/comparisons/390/wizard-photos.png) · [1440](phase-1/comparisons/1440/wizard-photos.png). Room vs shared building galleries, examples, picker/crop, reorder, cover, caption, delete, upload progress/failure/retry and Scroll down cue.
- [ ] 9. Rent — [390](phase-1/comparisons/390/wizard-rent.png) · [1440](phase-1/comparisons/1440/wizard-rent.png). Rent basis, deposit, terms, dates, invalid numbers and keyboard.
- [ ] 10. Copy — [390](phase-1/comparisons/390/wizard-copy.png) · [1440](phase-1/comparisons/1440/wizard-copy.png). Required title, description, long/Arabic text and limits.
- [ ] 11. Card — [390](phase-1/comparisons/390/wizard-card.png) · [1440](phase-1/comparisons/1440/wizard-card.png). Search-sized preview, badge ordering, Finish unit vs Save unit after editing.
- [ ] 12. Another unit — [390](phase-1/comparisons/390/wizard-another.png) · [1440](phase-1/comparisons/1440/wizard-another.png). Copy without photos, start blank, return to layout, 20-unit limit, Done — review units fits.
- [ ] 13. Review — [390](phase-1/comparisons/390/wizard-review.png) · [1440](phase-1/comparisons/1440/wizard-review.png). Add/edit, unit counts, contact role, contact name, phone validation, primary number and WhatsApp switch. Compare alternate review [390](phase-1/comparisons/390/wizard-review-alt.png) · [1440](phase-1/comparisons/1440/wizard-review-alt.png).
- [ ] Remove unit dialog — [390](phase-1/comparisons/390/wizard-remove.png) · [1440](phase-1/comparisons/1440/wizard-remove.png). Keep, Escape, focus return, destructive Remove and last-unit removal.
- [ ] Cost and balance — [390](phase-1/comparisons/390/wizard-review-cost.png) · [1440](phase-1/comparisons/1440/wizard-review-cost.png); alternate [390](phase-1/comparisons/390/wizard-cost-alt.png) · [1440](phase-1/comparisons/1440/wizard-cost-alt.png). Verify one vs many units, quote loading and Publish vs Publish all.
- [ ] 14. Success — [390](phase-1/comparisons/390/wizard-success.png) · [1440](phase-1/comparisons/1440/wizard-success.png). Published count, credits, push prompt, optional promotion, Your listings and Back return to hosting.

### Wizard recovery and edge cases — same `/create` routes

- [ ] Auth/draft skeleton [390](phase-1/comparisons/390/wizard-loading.png) · [1440](phase-1/comparisons/1440/wizard-loading.png); failed load [390](phase-1/comparisons/390/wizard-load-error.png) · [1440](phase-1/comparisons/1440/wizard-load-error.png). Check timeout, server Retry, offline Refresh, client error Retry loading draft, Back and reconnect.
- [ ] Autosave error [390](phase-1/comparisons/390/wizard-save-error.png) · [1440](phase-1/comparisons/1440/wizard-save-error.png). Retry, Save & exit failure, resume newer server/device copy, continue/start over, changes elsewhere Reload/Dismiss, degraded and read-only maintenance states.
- [ ] No selection [390](phase-1/comparisons/390/wizard-empty.png) · [1440](phase-1/comparisons/1440/wizard-empty.png); validation [390](phase-1/comparisons/390/wizard-invalid.png) · [1440](phase-1/comparisons/1440/wizard-invalid.png). Next shows readable errors, correct and proceed.
- [ ] No photos [390](phase-1/comparisons/390/wizard-no-photos.png) · [1440](phase-1/comparisons/1440/wizard-no-photos.png); no units [390](phase-1/comparisons/390/wizard-no-units.png) · [1440](phase-1/comparisons/1440/wizard-no-units.png). Check disabled actions, unit incompleteness and recovery.
- [ ] Insufficient credits [390](phase-1/comparisons/390/wizard-quote-short.png) · [1440](phase-1/comparisons/1440/wizard-quote-short.png). Buy credits saves first, opens `/hosting/credits` with draft return, then refreshes the balance. Do not pay during visual review.
- [ ] Failed quote [390](phase-1/comparisons/390/wizard-quote-error.png) · [1440](phase-1/comparisons/1440/wizard-quote-error.png). Retry credit total; Publish disabled until valid.
- [ ] Busy [390](phase-1/comparisons/390/wizard-publishing.png) · [1440](phase-1/comparisons/1440/wizard-publishing.png); unconfirmed publish [390](phase-1/comparisons/390/wizard-pending.png) · [1440](phase-1/comparisons/1440/wizard-pending.png). Spinner, locked fields, server error, Retry publishing, no double submit.

### Auth dialog — states at every entry point below

- [ ] Empty [390](phase-1/comparisons/390/sign-in-empty.png) · [1440](phase-1/comparisons/1440/sign-in-empty.png); ready [390](phase-1/comparisons/390/sign-in.png) · [1440](phase-1/comparisons/1440/sign-in.png). Check disabled/active Sign in, Show/Hide, last provider, Google/Apple/Facebook, cancellation and return to initiating page.
- [ ] Sign up [390](phase-1/comparisons/390/sign-up.png) · [1440](phase-1/comparisons/1440/sign-up.png); scrolled Continue [390](phase-1/comparisons/390/sign-up-continue.png) · [1440](phase-1/comparisons/1440/sign-up-continue.png). Password strength, mismatch, keyboard, scrolling, switching modes and dismissal.
- [ ] Sign-in verification [390](phase-1/comparisons/390/verify-in.png) · [1440](phase-1/comparisons/1440/verify-in.png); registration verification [390](phase-1/comparisons/390/verify-up.png) · [1440](phase-1/comparisons/1440/verify-up.png). Verify email, six digits, invalid/rejected/expired/locked code, resend, Back and success.
- [ ] Busy [390](phase-1/comparisons/390/auth-loading.png) · [1440](phase-1/comparisons/1440/auth-loading.png); error [390](phase-1/comparisons/390/auth-error.png) · [1440](phase-1/comparisons/1440/auth-error.png); offline [390](phase-1/comparisons/390/auth-offline.png) · [1440](phase-1/comparisons/1440/auth-offline.png). No duplicate submission, field errors, server recovery, empty skeleton vs retained input, toast/retry, missing-provider fallback, backdrop, close and Android Back.

### All 12 auth-dialog consumers

Check the same dialog, correct context title, close/focus return and signed-in continuation. These are call sites, not 12 separately redesigned pages. Check the menu only where the responsive header exposes it.

- [ ] `StudentlyHomePage` — `/` web: top and scrolled `HomeNav` / `WebTopNav`, Login or sign up, Profile, Shortlist, Become a host or Switch to hosting when offered; Live chat tile, footer Help and Sign in.
- [ ] `AppHomeScreen` — `/` native: Become a host / Switch to hosting and Live Chat in support.
- [ ] `WebTopNav` — `/`, `/search`, `/saved`, `/profile`, `/create`, `/listing/:id` with full Housing header. Guest menu Login or sign up, Profile, Shortlist and hosting action. Also check `/search?areas=NoSuchAreaZZZ` and the header after leaving `/search?guide=1`.
- [ ] `WebProfileMenu` — Campus and Host web menus: Login or sign up, Profile, Shortlist. Test `/campus`, `/campus/calendar`, `/campus/calculator`, `/campus/schedule`, `/campus/benefits`, `/campus/benefits/:id`; `/host-profile`, `/hosting/listing`, `/hosting/listing?edit=:id`, `/hosting/analytics`, `/hosting/credits`, `/hosting/listing/:id/analytics`, `/hosting/listing/:id/edit`, `/hosting/listing/:id/outcome`, `/hosting/listing/:id/promote` and `/hosting/listing/:id/renew`. Where access is gated, check the shell or redirect rather than bypassing it.
- [ ] `ProfileWeb` — `/profile` and `/host-profile`: Sign in, campus tile, Shortlist, renter Become a host/Switch to hosting. Host Switch to renting returns directly.
- [ ] `MobileProfileScreen` — native `/profile` and `/host-profile`: Sign in or create account, My campus, Personal information, Shortlist & saved, Notifications, and renter hosting pill.
- [ ] `SavedWeb` — web `/saved`: Sign in on the guest empty state. Check loading, signed-in empty, populated, offline and failed fetch.
- [ ] `app/(renter)/(tabs)/saved.tsx` — native `/saved`: guest CTA, loading, empty, populated and retry.
- [ ] `BenefitRedeemPanel` — `/campus/benefits/:id`: Sign in to unlock, then code or partner link.
- [ ] `SchedulePage` — `/campus/schedule`: Sign in to open your weekly class schedule; Calendar link stays independent.
- [ ] `CreationWizard` — `/create` and its resume/new/existing-place links: Sign in to continue and return to the same draft.
- [ ] Root `saveAuthPrompt` — guest hearts and sign-in-required responses via `useToggleSaved`: home cards (web/native), `/search` list/grid and map carousel/pin cards, `/saved` cards, mobile and desktop `/listing/:id` including transition overlays, other interactive listing cards such as host analytics previews, and saved-toast undo after session expiry. Check loading and maintenance do not spuriously open auth. The noninteractive wizard card preview should not open it.

### Listing and inquiry

Example: `/listing/22222222-4b15-4a0b-9a80-b1155570d101`. Repeat for renter and poster web routes, mobile overlay, direct link, native detail and around 900px where the layout switches. `ListingDetailWeb` uses `ListingContactCard`; `ListingDetailMobile` uses `ListingDetailBottomBar`; both open `WhatsAppInquirySheet`.

- [ ] Available [390](phase-1/comparisons/390/listing.png) · [1440](phase-1/comparisons/1440/listing.png). The button reads **WhatsApp**, with the white icon on madder. Call stays secondary. Check rent and safe-area clearance, share/save/report, long title, long rent, scroll and sticky rail. Check initial skeleton, missing/removed/unavailable listing, failed request, no image, cached offline, disabled WhatsApp and reconnect.
- [ ] Call only [390](phase-1/comparisons/390/listing-call.png) · [1440](phase-1/comparisons/1440/listing-call.png); no valid contact [390](phase-1/comparisons/390/listing-empty.png) · [1440](phase-1/comparisons/1440/listing-empty.png). Valid phone without WhatsApp uses the primary Call button; no phone leaves an inert placeholder.
- [ ] Rented [390](phase-1/comparisons/390/listing-rented.png) · [1440](phase-1/comparisons/1440/listing-rented.png). No WhatsApp; note existing Call discrepancy above. Check pending/under offer, multi-unit per-bed/room pricing, room-card inquiry entry and transition to rented with the sheet open.
- [ ] 1. Move-in [390](phase-1/comparisons/390/inquiry-1.png) · [1440](phase-1/comparisons/1440/inquiry-1.png); calendar [390](phase-1/comparisons/390/inquiry-calendar.png) · [1440](phase-1/comparisons/1440/inquiry-calendar.png). Leave blank, change month, select and clear a date. Next is madder with the arrow on the right. Skip stays outlined.
- [ ] 2. Household [390](phase-1/comparisons/390/inquiry-2.png) · [1440](phase-1/comparisons/1440/inquiry-2.png). Who is moving in, optional entry, keyboard, long and mixed-language text, Back retains answers.
- [ ] 3. Rent [390](phase-1/comparisons/390/inquiry-3.png) · [1440](phase-1/comparisons/1440/inquiry-3.png). Rent acceptance or question, blank answer, Next and Back.
- [ ] Preview [390](phase-1/comparisons/390/inquiry-preview.png) · [1440](phase-1/comparisons/1440/inquiry-preview.png). Listing and text wrap, no empty answer labels, correct listing link, Previous question, Open WhatsApp and Skip aligned. **Skip starts handoff immediately**, without the answers. Use mocked handoff for both actions.
- [ ] All steps: close, backdrop, Escape, focus trap and return, keyboard, reopen resets, offline, opening spinner, blocked handoff retains answers, retry tracks only one successful handoff. No contact tracking for navigation, Call or Share.

## Changed files

**+289 / −506**, including the inquiry test so its button names match the visible labels.

- `auth/StudentlyAuthModal.tsx` +20 / −49
- `listings/create/CreateFooter.tsx` +9 / −46
- `listings/create/CreateStepPublishReview.tsx` +68 / −130
- `listings/create/CreationWizard.tsx` +105 / −87
- `listings/create/CreationWizardStage.tsx` +3 / −3
- `listings/create/StepIntro.tsx` +4 / −4
- `listings/detail/ListingContactCard.tsx` +30 / −63
- `listings/detail/ListingDetailBottomBar.tsx` +31 / −92
- `listings/detail/WhatsAppInquirySheet.tsx` +17 / −30
- `frontend/tests/whatsapp-inquiry.spec.ts` +2 / −2

New review artifacts only, outside the patch: `pre-existing-changes.txt`, `phase-1.patch`, this file, `phase-1/preview.png`, 192 raw PNGs and 96 comparisons. All original audit files remain separate. Phase 2 is on hold.
