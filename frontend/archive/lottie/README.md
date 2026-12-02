# Archived Lottie Animations

These Create Wizard Lottie JSON assets were archived from `frontend/assets/lottie/wizard/` when Lottie animations were removed from the Create Wizard.

> Note: `frontend/archive/` is excluded from `frontend/tsconfig.json` and `frontend/metro.config.js` (`resolver.blockList`) so archived files are never bundled or type-checked.
> `find-place-bot.json` was restored to `frontend/assets/lottie/find-place-bot.json` for `FindMyPlaceFab` and `MatcherSheet` (`BotAvatar`).

## Archived Animations

| Archive File | Original Asset Path | Screen(s) | Component(s) | Original Import / Require | Original Props & Notes |
|---|---|---|---|---|---|
| `wizard/specs.json` | `frontend/assets/lottie/wizard/specs.json` | Create Wizard — `layout` screen (`A space of their own.`) | `CreationWizardStage.tsx` → `WizardLottie.tsx` / `WizardLottie.web.tsx` | `WIZARD_LOTTIE_MODULES.specs = require("../assets/lottie/wizard/specs.json")` (`frontend/lib/wizardLottieSources.ts`) | `<WizardLottie assetId="specs" width={frame.width} height={frame.height} reducedMotion={reduced} />` (native dims `1620×1435`; tinted via `tintWizardLottie` for `madder` palette; preloaded `photos`). |
| `wizard/photos.json` | `frontend/assets/lottie/wizard/photos.json` | Create Wizard — `photos` screen (`Show off the place.`) | `CreationWizardStage.tsx` → `WizardLottie.tsx` / `WizardLottie.web.tsx` | `WIZARD_LOTTIE_MODULES.photos = require("../assets/lottie/wizard/photos.json")` (`frontend/lib/wizardLottieSources.ts`) | `<WizardLottie assetId="photos" width={frame.width} height={frame.height} reducedMotion={reduced} />` (native dims `500×500`; tinted via `tintWizardLottie`; preloaded `specs`, `pricing`). |
| `wizard/pricing.json` | `frontend/assets/lottie/wizard/pricing.json` | Create Wizard — `rent` screen (`Set the rent and terms.`) | `CreationWizardStage.tsx` → `WizardLottie.tsx` / `WizardLottie.web.tsx` | `WIZARD_LOTTIE_MODULES.pricing = require("../assets/lottie/wizard/pricing.json")` (`frontend/lib/wizardLottieSources.ts`) | `<WizardLottie assetId="pricing" width={frame.width} height={frame.height} reducedMotion={reduced} />` (native dims `720×720`; tinted via `tintWizardLottie`; preloaded `copy`). |
| `wizard/copy.json` | `frontend/assets/lottie/wizard/copy.json` | Create Wizard — `copy` screen (`Give this unit a story.`) | `CreationWizardStage.tsx` → `WizardLottie.tsx` / `WizardLottie.web.tsx` | `WIZARD_LOTTIE_MODULES.copy = require("../assets/lottie/wizard/copy.json")` (`frontend/lib/wizardLottieSources.ts`) | `<WizardLottie assetId="copy" width={frame.width} height={frame.height} reducedMotion={reduced} />` (native dims `512×512`; tinted via `tintWizardLottie`; preloaded `review`). |
| `wizard/review.json` | `frontend/assets/lottie/wizard/review.json` | Create Wizard — `card`, `another`, `review`, and `success` screens | `CreationWizardStage.tsx` → `WizardLottie.tsx` / `WizardLottie.web.tsx` | `WIZARD_LOTTIE_MODULES.review = require("../assets/lottie/wizard/review.json")` (`frontend/lib/wizardLottieSources.ts`) | `<WizardLottie assetId="review" width={frame.width} height={frame.height} reducedMotion={reduced} />` (native dims `2160×2160`; on web split `card`/`review`/`success` used square `Math.min(640, width * 0.33)`; tinted via `tintWizardLottie`). |
| `wizard/contact.json` | `frontend/assets/lottie/wizard/contact.json` | Create Wizard — registered in `WIZARD_LOTTIE_MODULES` / `LOTTIE_DIMS` (unused in `CreationWizardStage.tsx` `ART` map at archive time) | `WizardLottie.tsx` / `WizardLottie.web.tsx` (via `wizardLottieSources.ts`) | `WIZARD_LOTTIE_MODULES.contact = require("../assets/lottie/wizard/contact.json")` (`frontend/lib/wizardLottieSources.ts`) | Native dims `1000×1000`. |

*(Five earlier Place-step Lottie JSONs — `type.json`, `location.json`, `utilities.json`, `rules.json`, `water.json` — had already been removed from `frontend/assets/lottie/wizard/` prior to this archive.)*

## Removed Wizard Wrapper & Helper Files (Recoverable from Git History)

- `frontend/components/listings/create/WizardLottie.tsx`
- `frontend/components/listings/create/WizardLottie.web.tsx`
- `frontend/components/listings/create/WizardGrain.tsx`
- `frontend/lib/wizardLottieFrame.ts`
- `frontend/lib/wizardLottieSources.ts`
- `frontend/lib/wizardLottieTint.ts`

## Restoring a Wizard Animation

1. Move the desired `.json` back into `frontend/assets/lottie/wizard/`.
2. Restore the wrapper/helper files from git history (`git show HEAD:<path>`) and re-mount `WizardLottie` in `CreationWizardStage.tsx`.
