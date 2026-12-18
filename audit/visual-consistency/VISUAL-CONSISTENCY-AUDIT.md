# Studently visual consistency audit

Signed-out Expo web, madder palette (the default). Each screen was shot at **390×844** and **1440×900**. No app code was changed.

The contact sheet is [contact-sheet.png](contact-sheet.png) in this folder. Screenshot files are under [screens/390](screens/390) and [screens/1440](screens/1440).

The intended system, written in `frontend/design-system/campus/DESIGN.md` and `frontend/constants/brandPalette.ts`, is one brand: page `#F9FAFB`, white surfaces, madder `#EA3F4A`, ink `#1A1A1A`, DM Sans, Ionicons. Most of Housing, Campus, and Host already sit on that system. The pages that feel like a different app are the ones that swap the wordmark, the primary button, or the whole chrome.

The desktop header control labeled **Scale: 1.0 / 1.1** is dev-only (`DesktopScaleToggle`, hidden when `__DEV__` is false). It is in these shots because the audit server ran in development. It is not a shipped control.

Signed-out limits: the create wizard stops on its sign-in gate, Whish pack buttons did not render because the credit catalog returned an error, and `/admin` stops on the staff gate. Those interiors are described from code below.

## Families

**1. Housing desktop.** White 70px bar, red “Studently” wordmark, sentence-case links, underline for “Become a host”, red circle search, gray pills, page `#F9FAFB`, DM Sans. Home, search, listing, saved, profile.

**2. Housing mobile.** Same red and DM Sans, with a glass tab dock (Search / Saved / Profile) and a different home: lowercase “studently” on a photo, headline “Save Big on Student Accommodation” at 22px. Search, saved, and profile share a compact header.

**3. Campus.** “Studently Campus” wordmark, text links (Tuition, Schedule, Calendar, Benefits), underlined current section. Desktop home is a photo of the arcade. Calendar and benefits add red blocks and ticket stubs. At 390px, `/campus` redirects to the calculator, and the dock becomes Calculator / Calendar / Schedule / Benefits.

**4. Host workspace.** Red “Studently” wordmark, pink selected rail or bottom tabs (Listings, Analytics, Credits, Profile), tracked red eyebrows, red pills, DM Sans. Listings, credits, analytics, promote.

These four can share one rulebook. The breaks are below.

## Odd ones out

| Screen | Why it feels like another app |
|---|---|
| Create wizard (`/create`) | Wordmark is lowercase **studently.** with a red period, in warm stone `#242321`. No Housing nav. Titles are 42px. Body copy is `#6B6460`, a warm gray the rest of the app does not use. |
| Sign-in / sign-up modal | Primary button is charcoal `#18181B`, radius 10, height 44. Social buttons are white with a zinc border `#E4E4E7`. Overlay is slate `rgba(15, 23, 42, 0.45)`. The rest of the app’s primary buttons are madder. |
| WhatsApp inquiry | “Next” is ink black, the same idea as the auth button. “Skip” is a white outline. |
| Listing, two WhatsApp buttons | Desktop contact card: white outline, green glyph, radius 12. Mobile footer: black pill, green glyph. Same action, two buttons. |
| Mobile home vs desktop home | Different headline, different wordmark casing, different hero type size (22px vs 56px). |
| Find my place (`/search?guide=1`) | Full-screen chat on a pink grid, gray bubbles, robot avatar. No Housing header. |
| 404 | Expo template. System font, centered, link `#2e78b7`. No wordmark, no madder, no DM Sans. |
| Connection error (“Retry”) | Gray fill `#F3F4F6` / pressed `#E6E8EC`, radius 10. Sits in the middle of otherwise on-brand Host and Promote pages. Promote also adds a beige banner. |
| Map pins | Pin fill `#C23B2E`. Brand red is `#EA3F4A`. |
| Credits page atmosphere | Copy and the red eyebrow match Host. The decorative orb behind the packs is the old ocean blue `#2F6FED` at low opacity. Shadow color in the shared helper defaults to ocean ink `#121826`. |
| Host profile (`/host-profile`) | Host rail wrapped around the student profile (“Browse as yourself”, shortlist, campus). The pink “S” avatar in the host header and the black “S” monogram on the page are two account marks. |
| Admin interior | Not reachable signed out. Source is a second brand: Figtree + Outfit, clay `#e4e9f0`, moss `#2f6b63`, ochre `#9a6424`, ember `#a33b32`, Lucide, pill radius 999. The 403 gate itself uses madder and looks like Housing. |

## Screen inventory

Routes are the web URLs. Mobile and desktop often swap components inside the same route.

| Screen | URL | Component | 390 | 1440 |
|---|---|---|---|---|
| Home | `/` | `AppHomeScreen` below 1024; `StudentlyHomePage` at desktop | [390](screens/390/home.png) | [1440](screens/1440/home.png) |
| Search | `/search` | `AppSearchScreen` / `FindBrowse` | [390](screens/390/search.png) | [1440](screens/1440/search.png) |
| Search, unknown area | `/search?areas=NoSuchAreaZZZ` | same + `WebEmptyState` | [390](screens/390/search-empty.png) | [1440](screens/1440/search-empty.png) |
| Find my place | `/search?guide=1` | matcher sheet | [390](screens/390/search-guide.png) | [1440](screens/1440/search-guide.png) |
| Listing | `/listing/:id` | `ListingDetailMobile` below 900; `ListingDetailWeb` above | [390](screens/390/listing.png) | [1440](screens/1440/listing.png) |
| Saved | `/saved` | `SavedWeb` | [390](screens/390/saved.png) | [1440](screens/1440/saved.png) |
| Profile | `/profile` | `ProfileWeb` (compact under 768) | [390](screens/390/profile.png) | [1440](screens/1440/profile.png) |
| Campus home | `/campus` | `CampusHomePage`; at ≤767 redirects to calculator | [390](screens/390/campus.png) | [1440](screens/1440/campus.png) |
| Tuition calculator | `/campus/calculator` | `TuitionCalculatorPage` | [390](screens/390/calculator.png) | [1440](screens/1440/calculator.png) |
| Academic calendar | `/campus/calendar` | `AcademicCalendarPage` | [390](screens/390/calendar.png) | [1440](screens/1440/calendar.png) |
| Class schedule | `/campus/schedule` | `SchedulePage` | [390](screens/390/schedule.png) | [1440](screens/1440/schedule.png) |
| Benefits | `/campus/benefits` | `StudentBenefitsPage` | [390](screens/390/benefits.png) | [1440](screens/1440/benefits.png) |
| Benefit detail | `/campus/benefits/:id` | `BenefitDetailPage` | [390](screens/390/benefit-detail.png) | [1440](screens/1440/benefit-detail.png) |
| Host listings | `/hosting/listing` | `HostListingsWorkspace` in `HostWebShell` | [390](screens/390/host-listings.png) | [1440](screens/1440/host-listings.png) |
| Credits / Whish | `/hosting/credits` | `HostCreditsPage` | [390](screens/390/host-credits.png) | [1440](screens/1440/host-credits.png) |
| Host analytics | `/hosting/analytics` | host analytics layout | [390](screens/390/host-analytics.png) | [1440](screens/1440/host-analytics.png) |
| Promote | `/hosting/listing/:id/promote` | `HostPromotionPage` | [390](screens/390/host-promote.png) | [1440](screens/1440/host-promote.png) |
| Create wizard | `/create` | `CreationWizard` | [390](screens/390/wizard.png) | [1440](screens/1440/wizard.png) |
| Host profile | `/host-profile` | `ProfileWeb` inside `HostWebShell` | [390](screens/390/host-profile.png) | [1440](screens/1440/host-profile.png) |
| Not found | any unknown path | `app/+not-found.tsx` | [390](screens/390/not-found.png) | [1440](screens/1440/not-found.png) |
| Admin gate | `/admin/users` | `AdminAccessGuard` | [390](screens/390/admin-users.png) | [1440](screens/1440/admin-users.png) |
| Sign in | modal | `StudentlyAuthModal` | [390](screens/390/auth-modal.png) | [1440](screens/1440/auth-modal.png) |
| Sign up | modal | same | — | [1440](screens/1440/auth-signup.png) |
| Filters | search dialog | `FindFiltersDialog` | — | [1440](screens/1440/filters-dialog.png) |
| WhatsApp inquiry | listing modal | `WhatsAppInquirySheet` | [390](screens/390/whatsapp-sheet.png) | [1440](screens/1440/whatsapp-sheet.png) |
| Report listing | listing dialog | `ReportListingDialog` | [390](screens/390/report-dialog.png) | [1440](screens/1440/report-dialog.png) |

Also in the product, reviewed in code, not opened signed-out: wizard steps after auth, Whish checkout confirmation, notification settings, personal-info modal, new-semester modal, course drawer, photo crop, admin tables. Native phone tabs (iOS SF Symbols / Android liquid-glass bar) follow the same madder accent as the web dock.

`/?__devCrash=1` did not stay on the crash screen in this session; the capture matches home. The crash layout is `CrashFallbackScreen`: DM Sans, page `#F9FAFB`, hairline `#E2E8F0`, primary button ink `#1A1A1A` radius 10, secondary gray `#F3F4F6`.

## What each screen actually uses

Type is DM Sans unless the row says otherwise. “Madder” means `#EA3F4A`. Ink is `#1A1A1A`. Page ground on the tokenized screens is `#F9FAFB`.

| Screen | Color | Type | Buttons | Cards / chrome | Copy |
|---|---|---|---|---|---|
| Home, 390 | Photo hero, white sheet, madder search circle, ink “Areas” pill | Wordmark 28/800 “studently”. Headline 22/800 white. Body 15. | Outline white pills (Campus, Become a host), radius 20. Search circle madder. | Area cards radius 18 (`Lister.radius.lg`), light shadow. Glass dock. | Title case slogan. Sentence body. |
| Home, 1440 | Photo hero, white bar over it, madder search circle | Wordmark “Studently” bold, red on white. Headline 56/700, tracking −1.4, white. | “Become a host” is an underline, no fill. | Content max 1400, horizontal pad 24. Nav height 70. | “Student foyers in Lebanon.” Sentence case. Footer heads uppercase 12px. |
| Search, 390 | White, madder search circle, gold featured stroke | Card title ~16/700. Price madder. | Filter chips radius ~999, gray fill. | Listing cards radius 16. | Sentence case. “Featured”, “From $480/month”. |
| Search, 1440 | White nav, border `#E2E8F0`, icon ink `#334155` | Nav brand red, 22px bold. | Filter pills gray; active pill red outline. “Clear location” madder fill. | 3-column cards + map. Sidebar labels uppercase. | English title with Arabic alias in the desktop suggest row. |
| Search empty | Pink icon ring `#FDECEE`, madder pin | Empty title ~24/600. Body muted `#5E5A55`. | `LButton` madder, radius 12, min height 52. | `WebEmptyState` max width 420. | Sentence case. |
| Find my place | Pale pink grid, gray bubbles | Header ~17/600. Bubble body ~15. | Icon buttons only (refresh, close). | Full-screen drawer, no Housing bar. | Casual: “Hi there!” |
| Listing, 390 | White sheet over photo, madder price and tab underline | Title ~22/700. Spec labels uppercase 10–12. | Call: white circle. WhatsApp: ink pill, height 44, radius 999, glyph `#25D366`. | Specs in a plain list. | “$480 / month”. Uppercase DEPOSIT, MIN STAY, AVAILABLE. |
| Listing, 1440 | Same nav as search. Price rail madder. | Title ~32–36/700. Spec labels uppercase. | WhatsApp and Call: white, 1px border, radius 12, min height 44. Owner dot madder. | Contact card radius 16, border, white. Gallery radius ~12. | Sentence case body. Uppercase spec labels. |
| Saved | Housing chrome. Pink heart ring. | Empty title ~24. | Madder “Sign in”, radius 12, height 52. | Footer “Studently” in ink, not red. | Sentence case. |
| Profile | Housing chrome. Black monogram circle. Red “Account” pill. | Title 40/700 desktop, 28/700 under 640. Eyebrows uppercase ~12. | “Sign in” ink outline pill, radius 999, 14/600. “Become a host” on mobile is an ink pill. | Hairline sections. Page pad follows the shell (32 desktop). | Sentence case. “MY CAMPUS”, “SHORTLIST”. |
| Campus home, 1440 | Photo + white tool row. Icons madder. | “Your student home” large DM Sans 700. | Text nav, current item underlined. “Housing” is an underline switch. | Tool cells, no heavy shadow. | Sentence case. |
| Campus, 390 | Redirects to calculator. Dock replaces the student dock. | — | Segmented Housing / Campus pill. | — | — |
| Calculator | White form card, madder focus. | Eyebrow uppercase. Title ~32–40/700. | Continue actions madder. | Form card white, radius ~16–18. | “TUITION & STUDY COST”. |
| Calendar | Madder selected day, pink close day `#FDECEE`, red countdown. | Title “When campuses close” with “close” in madder. Weekday labels uppercase. | Year pills: madder fill when selected, white outline otherwise. | Calendar grid hairline `#D9DDE3` / slate `#CBD5E1` mixed. | Uppercase month ticks. Sentence holiday names. |
| Schedule | White card, pink eyebrow chip. Amber warning glyph. | Title ~32–40/700. Body 16, muted. | Primary madder pill with arrow. Secondary white outline. | Card radius large (~16–20), light border. | Sentence case. |
| Benefits | Ticket stubs, dashed tear, pink wash. | Centered title. Filter labels uppercase. | Search field white, radius ~12. | Ticket cards. | “STUDENT BENEFITS”, “STUDYING AT”. |
| Benefit detail | Ticket + pink redeem panel. | Offer title ~28–32/700. Meta uppercase. | “Sign in to unlock” madder, radius ~12, wide. | Numbered sections “01” “02” in madder. | Sentence case body, uppercase meta. |
| Host listings | Host rail or host dock. Pink active item `#FDECEE`. | “Your listings” ~32/700. Eyebrow “HOST WORKSPACE” uppercase, red. | “+ Add listing” madder, radius ~12. “Buy credits” red underline. “Reminders” gray underline. | Empty state pink house tile. Stat numbers red. | Sentence case. |
| Credits | Same host chrome. Balance wash `#FDECEE`. | Eyebrow 11/700, tracking 1.5, madder. Title 38/700. Body 14 `#526174`. | Pack button madder, radius 12, min height 48. | Cards radius 18, border `#DDE3EC`. Orb tint `rgba(47,111,237,0.14)` (ocean). | “YOUR HOST WALLET”. Formal explanatory copy. |
| Analytics | Host chrome. | Title ~32. Body muted. | Empty-state action madder when shown. | Empty illustration. | Sentence case. |
| Promote | Host chrome. | Eyebrow “LISTING PROMOTION” red uppercase. Title ~38/700. Body `#526174` and `#34455A`. | Page button styles match credits (radius 12). The visible failure button is gray Retry. | Panels radius 20 in the component styles. Beige notice `#FFF3D9`. | “A little more visibility.” |
| Wizard gate | White, no product nav. | Wordmark 29/700 `#242321`. Title 42/700 (36 under 1024, 32 under 600), tracking −0.8. Eyebrow 11 uppercase `#6B6460`. | Madder fill, wide, radius 12. “Back to Studently” underline. | Content column max ~680, pad 40 desktop / 20 phone. | “YOUR PLACE, TOGETHER”. Literary headline. |
| Host profile | Host chrome + profile body. | Same as profile. | Same outline “Sign in”. | Student sections inside the host rail. | Student copy in a host shell. |
| 404 | Default view background. | 20px bold system font. Link 14px `#2e78b7`. | Text link only. | No nav, no card. | “This screen doesn't exist.” “Go to home screen!” |
| Admin gate | Page `#F9FAFB`-like, white card. | Eyebrow red uppercase. Title ~22/700. | Madder pill “Back to Studently”. | Card radius ~16, hairline. | “403 · RESTRICTED”. |
| Auth modal | White card radius 24. Overlay slate. | Title 24/700. Labels 14/500. Hint 12 `#71717A`. | Primary `#18181B`, radius 10, height 44. Social outline radius 10, border `#E4E4E7`. “SHOW” 11px uppercase. | Inputs radius 10, fill white. | “Welcome back! Sign in to continue.” |
| Filters | White dialog, gray scrim. Left rail `#F8FAFC`. | Title  “Filter” ~20/600. Active section madder. | “Show results” madder radius ~12. “Clear all” text. “All” madder outline pill. | Dialog radius ~16. | Sentence case. |
| WhatsApp sheet | White dialog radius ~16–20. | Title ~20/700. “Question 1 of 3” muted. | Next: ink `#1A1A1A`, radius ~12. Skip: white outline. | Field radius ~10–12. | Sentence case. |
| Report dialog | White, radius 20. | Title 22. Eyebrow in a mist pill. | “File report” is gray until a reason is selected (`surfaceMuted`). Enabled submit is ink `#1A1A1A`, hover `#1C2433`, radius 12. | Reason rows radius 16 on `#F3F4F6`. | Sentence case. “CONFIDENTIAL” eyebrow. |
| Icons, overall | Ionicons on Housing, Campus, Host, auth, wizard. Lucide on admin, plus `MapPin` on listing cards, `Zap` on search, `Check` on credits, and the matcher. Sizes 14, 18, 20, 22, 24, 32, 34 with no single step. | | | | |
| Nav, overall | Housing desktop: 70px white, border `#E2E8F0`, content max 1600, pad 32. Home hero nav: max 1400, pad 24, transparent until scroll. Mobile: glass dock, tab height 52, madder selected fill. Campus: text links + product word “Campus”. Host: 228px rail (48 collapsed) or 4-tab dock. Wizard: wordmark only. | | | | |

## Inconsistencies

| What differs | Screens | Values found | Where it lives |
|---|---|---|---|
| Wordmark | Desktop Housing/Host “Studently” in madder. Mobile home “studently” in white. Wizard “studently.” in `#242321` with a madder period. | Three locks, two colors | `WebTopNav` brand style ~line 513, color `Studently.color.primary`. `AppHomeScreen.tsx` line 510 string `studently`, style `brandText` 28px. `CreationWizard.tsx` lines 100–113 and `brandText` / `brandDot` ~line 527 (`#242321`, `#EA3F4A`, 29px). |
| Home headline | Mobile home vs desktop home | “Save Big on Student Accommodation”, 22px, weight 800. “Student foyers in Lebanon”, 56px, weight 700, tracking −1.4. | `AppHomeScreen.tsx` lines 529–530 and `heroTitleText` ~1489. `StudentlyHomePage.tsx` `heroTitle` ~1763, fontSize 56. |
| Primary button color | Saved, wizard, filters, benefits, host “Add listing”, schedule | Madder `#EA3F4A`, white label, radius 12, height 48–52 | `lister/Button.tsx` `base` minHeight 52, radius `Lister.radius.md` (12), fill `Lister.color.primary`. `HostCreditsPage` button minHeight 48, radius 12. |
| Primary button color | Auth modal | `#18181B`, radius 10, height 44, white label | `StudentlyAuthModal.tsx` `primaryBtn` ~1650. Nearby zinc: `#F4F4F5`, `#E4E4E7`, `#FAFAFA`, `#71717A`. Overlay `rgba(15, 23, 42, 0.45)` ~1474. |
| Primary button color | Inquiry “Next”, report submit, mobile WhatsApp, crash primary | Ink `#1A1A1A`. Report hover `#1C2433`. WhatsApp pressed `#2E2E2E`. | `WhatsAppInquirySheet.tsx` `primary` background `Studently.color.ink` ~345. `ReportListingDialog.tsx` ~435 and hover `#1C2433` ~441. `ListingDetailBottomBar.tsx` `whatsappPrimary` ~301. |
| WhatsApp shape | Listing desktop vs listing mobile | Desktop: white, border, radius 12, min height 44, green icon. Mobile: ink pill, height 44, radius 999, green icon `#25D366`. | `ListingContactCard.tsx` ~427. `ListingDetailBottomBar.tsx` ~274 and ~301. Green constants in `lib/whatsapp.ts` lines 2–3. |
| Sign-in shape | Profile vs Saved vs Wizard vs Auth | Profile: ink outline pill, radius 999, 14/600. Saved and wizard: madder rectangle radius 12. Auth: charcoal radius 10. | `ProfileWeb.tsx` `cta` ~732. Saved uses `LButton`. Wizard uses the madder footer button. Auth as above. |
| Second button component | Older call sites (`ui/Button`) | Radius 10, padding 14/20, primary madder, secondary transparent with madder border. `LButton` secondary is soft pink `#F7B7BC` with an ink border. | `components/ui/Button.tsx` lines 48–62. `components/lister/Button.tsx` `secondary` ~115. |
| Red that is not madder | Map pins, password and house-rule errors, credits error text | Pin `#C23B2E`. Error `#DC2626`. Credits error `#9D2525`. Token danger is `#B42318`. Removed is `#9B2C2C`. | `StudentlyMapPin.tsx` line 28. `PasswordStrengthMeter.tsx`, `HouseRuleIcons.tsx`, `CreateStepContact.tsx`. `HostCreditsPage` `error` color. Tokens in `brandPalette.ts` `madderPalette`. |
| Ocean blue still in the madder UI | Credits orb, default shadow | Orb `rgba(47,111,237,…)` which is ocean `#2F6FED`. Shadow helper default `#121826` (ocean ink). Madder ink is `#1A1A1A`. | `HostCreditsPage.tsx` `orbWeb` ~418. `lib/studentlyShadow.ts` default color `#121826` line 23. Ocean palette kept on purpose in `brandPalette.ts` for the admin switch. |
| Page gray vs token gray | Search nav, home, wizard, host body | Token muted `#5E5A55`, faint `#8A847C`, border `#D9DDE3`, wash `#E8EAED`. Also in use: slate `#334155`, `#E2E8F0`, `#CBD5E1`, `#F1F5F9`, `#F8FAFC`, `#667085`, `#526174`, `#34455A`, warm `#6B6460`, `#625E59`, `#242321`, `#111928`. | `WebTopNav.tsx` border `#E2E8F0` ~484, icon `#334155`. `HostPromotionPage.tsx` ~131 `#526174`, `#34455A`. `CreationWizard.tsx` eyebrow `#6B6460`, title `#242321`. `desktopSearchStyles.ts` `#667085`. |
| Card radius | Listing cards, contact card, host panels, benefits tickets, auth | Token scale is 8, 12, 18, 24, 999 (`listerTheme.ts`). Rendered radii also include 10, 14, 14.5, 15, 16, 20. Listing card 16. Contact card 16. Auth card 24. Promote panel 20. | `ListingCard.tsx` ~203 radius 16, ~313 radius 20. `ListingContactCard.tsx` ~307. `StudentlyAuthModal.tsx` ~1482 radius 24. `HostPromotionPage.tsx` panel radius 20. |
| Content width and page margin | Find/nav vs home vs credits vs wizard | Shared web max **1600**, pad **32** (`webLayout.ts`). Home nav max **1400**, pad **24**. Credits max **1180**, pad **28**. Wizard column **680**, pad **40** (20 on a phone). Campus shell pad **16** under 640, **20** under 900, else 32. | `constants/webLayout.ts` lines 7–8. `StudentlyHomePage.tsx` `navInner` ~1669. `HostCreditsPage.tsx` `page` ~430. `CreationWizard.tsx` `formCard` ~536. `CampusShell.tsx` pad ~36. DESIGN.md says max 1520; code says 1600. |
| Desktop scale | Pages that opt into `DesktopDesignProvider` | Lengths × **1.10** at desktop, so a 16px token can paint as 18. Mobile stays at 1. | `constants/desktopDesign.ts` `DESKTOP_DESIGN_SCALE`. |
| Icon set | Housing/Campus/Host vs cards vs admin | Ionicons everywhere student-facing. Lucide `MapPin` on `ListingCard` and `ListingResultCard`. Lucide `Zap` on `AppSearchScreen`. Lucide `Check` on credits. Admin is Lucide throughout. | Imports at the top of those files. DESIGN.md says Ionicons only. |
| Header | Four chromes | Housing top nav; mobile glass dock (`mobileGlassCss.ts`, tab 52px, madder `--lg-fill`); Campus text nav (`CampusTopNav`); Host rail 228 / dock of four. Wizard has none. | `WebTopNav.tsx`, `MobileGlassTabBar`, `CampusTopNav.tsx`, `HostSideNav.tsx`, `HostWebShell.tsx`. |
| Uppercase | Eyebrows vs whole labels | Small tracked eyebrows (11px, tracking 1.2–1.6) on Host, wizard, credits, profile. Also full uppercase on search map sidebar (“EXPLORE ON MAP”, “TALK TO POSTERS DIRECTLY”), auth “SHOW”, benefits filters, listing spec labels, footer column heads. | `FindBrowse` / map sidebar. `StudentlyAuthModal` show label. `StudentlyHomePage` `footerHead` textTransform uppercase ~2518. `lister/Typography.tsx` `label` variant is uppercase by default. |
| Voice | Home mobile, home desktop, wizard, find-my-place, host credits | Ad slogan; plain classifieds line; “A place for their next chapter.”; chatbot “Hi there!”; policy paragraph about renewal. | Strings in `AppHomeScreen.tsx` ~530, `StudentlyHomePage` hero, `CreationWizard.tsx` ~115, matcher sheet, `HostCreditsPage.tsx` “How listing time works”. |
| English and Arabic | Desktop search suggestions | English title, then Arabic in `dir="rtl"` on the same row (`label.ar`). The rest of the chrome is English. | `DesktopSearchAutocomplete.web.tsx` ~156–210. Mobile autocomplete does the same in `MobileSearchAutocomplete.web.tsx` ~282. |
| 404 | Unknown URLs | Link `#2e78b7`. No DM Sans, no madder, no shell. Title “Oops!” in the stack header option. | `app/+not-found.tsx` lines 9–39. Uses `components/Themed.tsx`, which reads `constants/Colors.ts` (that file does map onto Lister, but this screen overrides the link). |
| Error button | Listing failure, credits catalog failure, promote | “Retry” on `surfaceMuted` (`#F3F4F6`), radius 10, pressed `#E6E8EC`. Promote also shows a `#FFF3D9` / `#654814` notice. | `ConnectionErrorState.tsx` ~284. `HostPromotionPage.tsx` `notice` ~134. |
| Host profile | `/host-profile` | Student profile copy and the black monogram inside the host rail and pink header avatar. | `app/(poster)/(tabs)/host-profile.web.tsx` renders `ProfileWeb` under `HostWebShell` (`app/(poster)/(tabs)/_layout.web.tsx`). |
| Admin brand | Admin pages after the gate | Figtree body, Outfit available, clay scale, moss/ochre/ember, neumorphic pills radius 999, Lucide. Light and dark. | `styles/admin.input.css` lines 9–33. `AdminNeuShell.tsx` loads Google fonts Figtree and Outfit ~70. |
| Campus home on a phone | `/campus` at 390 | The campus home never shows. The route replaces itself with `/campus/calculator`. | `app/campus/index.web.tsx` when width ≤ `MOBILE_FOOTER_MAX_WIDTH` (767). |

## What to standardize on

Counts below are what the signed-out product actually shows, plus the token file. Nothing here was applied.

### Color

Madder `#EA3F4A` on white and `#F9FAFB` is the color almost every family already uses for the wordmark, links, and the main fill button. It is also the better one: the charcoal buttons look finished inside the modal, and they make sign-in and “Next” feel imported from a zinc component library.

Standardize on the madder palette in `brandPalette.ts`: primary `#EA3F4A`, pressed `#C0343D`, mist `#FDECEE`, ink `#1A1A1A`, muted `#5E5A55`, faint `#8A847C`, border `#D9DDE3`, danger `#B42318`. Map pins use `#EA3F4A`. Shadows use ink `#1A1A1A` at low opacity. Leave ocean `#2F6FED` as the named alternate palette only, including the credits orb. WhatsApp green `#25D366` stays on the glyph only.

### Type

DM Sans is the face on every family except the 404 and the admin interior. Keep it. The size ladder in `lister/Typography.tsx` is the one to lock: display 34/700, title 24/600, subtitle 17/600, body 15/400, caption 13, label 12/600 with tracking 0.4. Desktop heroes can be 40. The 56px home hero and the 42px wizard title are the outliers; bring them to 40. Drop SpaceMono (`StyledText.tsx`) and, on product screens, Figtree/Outfit.

### Buttons

The madder fill, white label, radius 12, height 52, sentence case (`LButton`) is both the most common committed button and the one that matches the wordmark. Use it for every primary action, including Sign in, Next, Retry, and Add listing.

Secondary: white, 1px border `#D9DDE3`, ink label, same radius and height. Tertiary: underline, no pill. Pills (radius 999) stay on filter chips, the mobile dock, and the Housing/Campus switch. One WhatsApp control: that same madder button with the green Ionicons glyph, on mobile and desktop. Retire `components/ui/Button.tsx` or make it call `LButton`.

### Cards

Listing and search cards already use radius 16, white, a hairline, and a soft shadow. That is the card to keep. Inputs and small tiles use radius 12. Auth and report dialogs use 16, not 24 and not 20. Benefits tickets can keep the stub cutout; the corner radius still starts at 16.

### Space

One content width: **1600**, horizontal pad **32** from 1024 up, **16** below 640 (`CampusShell` already does the phone pad). Home’s 1400/24 and credits’ 1180/28 fold into that. Wizard text can stay a 680 column inside the 1600 shell.

### Icons

Ionicons, 20 for controls, 24 for empty states, 32 for the empty-state ring. Lucide stays in admin if admin remains its own tool. Listing cards and search stop using Lucide `MapPin` / `Zap`.

### Header

Keep three layouts (top nav, mobile dock, host rail). One wordmark: **Studently**, DM Sans 700, madder on white, white on photos. No lowercase, no trailing period. Nav links sentence case, 15/600, ink. Text CTAs underline. Campus keeps the extra word “Campus” in ink next to the red wordmark, which already reads as the same brand.

### Copy

Sentence case for buttons, nav, and titles. Uppercase only for the 11–12px eyebrow. One home line, the desktop one: “Student foyers in Lebanon.” Search keeps the English line with the Arabic alias under it; that bilingual row is deliberate. The wizard can keep a quieter headline, in the same sentence-case voice as the rest of Host.

### Admin

Leave the clay/Figtree ops skin as its own family, and say so in the design doc. The 403 gate should still use the product button and wordmark, which it already does.

## Suggested order when you do write the rules

1. Wordmark and the two home headlines.
2. One primary button, and point auth, inquiry, report, Retry, and both WhatsApps at it.
3. Replace stray hex grays and `#C23B2E` / `#2F6FED` with the madder tokens.
4. Rebuild the 404 on the Housing shell.
5. Decide whether `/host-profile` is the student profile or a host account page.
6. Then card radius, content width, and the Ionicons pass.

Re-shoot this folder after that pass. The same routes and the two widths are enough to see whether the families collapsed.
