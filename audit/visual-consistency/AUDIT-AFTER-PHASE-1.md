# Studently brand check after Phase 1

Shot on the running site at `localhost:8081`, signed out, at 390×844 and 1440×900. No app code was changed. Full frames are in [pass-2/390](pass-2/390) and [pass-2/1440](pass-2/1440). The comparison strip is [pass-2/remaining-contact-sheet.png](pass-2/remaining-contact-sheet.png).

The locked brand is still madder `#EA3F4A`, ink `#1A1A1A`, page `#F9FAFB`, DM Sans, the red **Studently** wordmark, and the madder LButton (radius 12, height 52, sentence case).

## What now matches

Create, sign-in, and the listing inquiry sit in the Housing family.

| Screen | What changed | Shot |
|---|---|---|
| Create `/create` | Housing header, red Studently wordmark, madder **Sign in to continue** | [1440](pass-2/1440/create.png) |
| Sign-in modal | Primary action is the madder LButton. Empty, it looks pale because the button is disabled until the fields are filled. | [1440](pass-2/1440/auth.png) |
| Listing + inquiry | Desktop and mobile WhatsApp buttons say **WhatsApp**. **Next** is madder and keeps the arrow on the right. | [1440](pass-2/1440/inquiry.png) |

Housing desktop, Campus, and the Host shell (listings, credits, analytics) still share that chrome. Search, saved, and profile use the same header. Admin’s signed-out gate is the madder card; the clay/Figtree admin interior was not opened and stays its own tool.

## Pages that still feel like another product

![Remaining mismatches](pass-2/remaining-contact-sheet.png)

| Screen | Why it breaks | Shot |
|---|---|---|
| Mobile home | White lowercase **studently** on the photo. Headline is “Save Big on Student Accommodation”, about 22px. Desktop is red **Studently** and “Student foyers in Lebanon” at display size. A robot button floats over the dock. | [390](pass-2/390/home.png) · [1440](pass-2/1440/home.png) |
| Find my place | Full-screen chat. Pink grid, gray bubbles (`#D5DCE6`), robot avatar, “Hi there!” No Housing header. | [390](pass-2/390/guide.png) · [1440](pass-2/1440/guide.png) |
| 404 | Expo’s default page. No wordmark, no DM Sans, link `#2e78b7`. Title in the stack is “Oops!” | [390](pass-2/390/not-found.png) · [1440](pass-2/1440/not-found.png) |
| Host profile | The host rail is wrapped around the student account page: “Browse as yourself”, shortlist, campus. The header avatar is a pink S; the page monogram is a black S. | [1440](pass-2/1440/host-profile.png) |
| Profile sign-in | The page is Housing, but **Sign in** is an ink outline pill, not the madder LButton used everywhere else. | [1440](pass-2/1440/profile.png) |

## Smaller breaks on pages that otherwise fit

| What differs | Where it shows | Values | Code |
|---|---|---|---|
| “the poster” is still in the home copy | Desktop hero body and the chip under the search | “before you WhatsApp the poster.” Chip: “WhatsApp the poster” | `frontend/components/web/home/homeData.ts` lines 45 and 48 |
| Map pins are a darker red | Search and listing maps. This pass’s search grid was still loading, so the pins were not on screen. | `#C23B2E`. Brand red is `#EA3F4A`. | `ListingBrowseMap.tsx` lines 164–165 and 435. `studentlyMapbox.web.ts` lines 219, 369, 379. `webMapPinImages.web.ts` line 81. `NativeBrowseMapLayers.tsx` line 225. |
| Credits glow is the old blue | Host credits page, behind the packs | `rgba(47,111,237,…)` which is ocean `#2F6FED` | `HostCreditsPage.tsx` `orbWeb` line 420 |
| Uppercase labels | Search map card: “EXPLORE ON MAP” and the trust rows. The type component’s `label` variant forces capitals. | Sentence case everywhere else, except small eyebrows | `FindBrowseSidebar.tsx` lines 193–195, via `LText` variant `label` |
| Host listings still use the warm stone ink | Host listing rows, empty state, menus | `#242321`, `#37332F`, `#625E59`, `#6B6460`. Token ink is `#1A1A1A`, muted `#5E5A55`. | `HostListingsWorkspace.tsx` around lines 616–644. `HostListingCards.tsx` lines 201 and 219 |
| Schedule dots | Class schedule color key | `#2F6FED` | `features/schedules/scheduleUtils.ts` line 68 |
| Gray Retry | Connection failures inside otherwise on-brand pages | Fill `#F3F4F6`, radius 10 | `ConnectionErrorState.tsx` |

## Leave as they are

Admin’s clay and Figtree skin is a separate tool. The 403 gate already uses madder. Campus uses the same wordmark, with “Campus” in ink beside it, and the same page color. That reads as one brand.

The four pages to fix first, if you continue, are the mobile home, Find my place, the 404, and the host profile. Those are the ones a person notices as a different app. The table above is the second pass: pins, the credits glow, the profile pill, and the leftover “poster” line.
