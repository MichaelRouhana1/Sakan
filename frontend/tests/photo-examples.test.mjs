import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { build } from "../../backend/node_modules/esbuild/lib/main.js";

const frontend = path.resolve(import.meta.dirname, "..");

const bundle = await build({
  stdin: {
    contents: `export * from './components/listings/photos/photoExampleSlides';`,
    loader: "ts",
    resolveDir: frontend,
  },
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
  loader: { ".jpg": "text", ".png": "text" },
});

const slidesMod = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);

test("ships the four photo example slides in order with required copy and bundled assets", async () => {
  assert.equal(slidesMod.PHOTO_EXAMPLE_SLIDES.length, 4);

  const [first, second, third, fourth] = slidesMod.PHOTO_EXAMPLE_SLIDES;
  assert.equal(first.id, "too-dark");
  assert.equal(first.title, "Too dark");
  assert.equal(first.caption, "Shoot in daylight with the lights on.");
  assert.ok(first.badAlt.length > 0);
  assert.ok(first.goodAlt.length > 0);

  assert.equal(second.id, "cluttered");
  assert.equal(second.title, "Cluttered");
  assert.equal(
    second.caption,
    "Tidy up before you shoot, and clear the bed, desk and floor.",
  );
  assert.ok(second.badAlt.length > 0);
  assert.ok(second.goodAlt.length > 0);

  assert.equal(third.id, "bad-angle");
  assert.equal(third.title, "Bad angle");
  assert.equal(
    third.caption,
    "Hold your phone level and step back so the whole room fits.",
  );
  assert.ok(third.badAlt.length > 0);
  assert.ok(third.goodAlt.length > 0);

  assert.equal(fourth.id, "blurry");
  assert.equal(fourth.title, "Blurry");
  assert.equal(
    fourth.caption,
    "Hold still, wipe your lens, and tap to focus before you shoot.",
  );
  assert.ok(fourth.badAlt.length > 0);
  assert.ok(fourth.goodAlt.length > 0);

  for (const rel of [
    "assets/images/photo-examples/too-dark-bad.jpg",
    "assets/images/photo-examples/too-dark-good.jpg",
    "assets/photo-examples/cluttered-bad.png",
    "assets/photo-examples/cluttered-good.png",
    "assets/photo-examples/bad-angle-bad.png",
    "assets/photo-examples/bad-angle-good.png",
    "assets/photo-examples/blurry-bad.png",
    "assets/photo-examples/blurry-good.png",
  ]) {
    const info = await stat(path.join(frontend, rel));
    assert.ok(info.size > 10000, `${rel} should be a real bundled image`);
  }
});

test("carousel controls stay hidden for a single slide and activate for multiple slides", () => {
  assert.equal(
    slidesMod.hasMultiplePhotoExampleSlides([slidesMod.PHOTO_EXAMPLE_SLIDES[0]]),
    false,
  );
  assert.equal(
    slidesMod.hasMultiplePhotoExampleSlides(slidesMod.PHOTO_EXAMPLE_SLIDES),
    true,
  );

  assert.equal(slidesMod.clampPhotoExampleIndex(-2, 4), 0);
  assert.equal(slidesMod.clampPhotoExampleIndex(7, 4), 3);
  assert.equal(slidesMod.clampPhotoExampleIndex(2, 4), 2);

  assert.equal(slidesMod.nextPhotoExampleIndex(0, 1), 0);
  assert.equal(slidesMod.prevPhotoExampleIndex(0, 1), 0);
  assert.equal(slidesMod.nextPhotoExampleIndex(0, 4), 1);
  assert.equal(slidesMod.nextPhotoExampleIndex(2, 4), 3);
  assert.equal(slidesMod.nextPhotoExampleIndex(3, 4), 3);
  assert.equal(slidesMod.prevPhotoExampleIndex(3, 4), 2);
  assert.equal(slidesMod.prevPhotoExampleIndex(0, 4), 0);

  assert.equal(slidesMod.isLastPhotoExampleSlide(0, 1), true);
  assert.equal(slidesMod.isLastPhotoExampleSlide(0, 4), false);
  assert.equal(slidesMod.isLastPhotoExampleSlide(2, 4), false);
  assert.equal(slidesMod.isLastPhotoExampleSlide(3, 4), true);
});

test("PhotoGuidance removes inline tiles and tip lines and exposes subtle trigger", async () => {
  const source = await readFile(
    path.join(frontend, "components/listings/photos/PhotoGuidance.tsx"),
    "utf8",
  );

  assert.doesNotMatch(source, /Good · Living room/);
  assert.doesNotMatch(source, /Good · Kitchen/);
  assert.doesNotMatch(source, /Good · Exterior/);
  assert.doesNotMatch(source, /Bad · Dark corner/);
  assert.doesNotMatch(source, /Daylight, every main room/);
  assert.doesNotMatch(source, /Add details the photo/);
  assert.match(source, /See photo examples/);
  assert.match(source, /PhotoExamplesModal/);
});

test("PhotoExamplesModal reuses listing detail check/x icons and supports desktop modal, mobile bottom sheet, arrows, dots and swipe", async () => {
  const source = await readFile(
    path.join(frontend, "components/listings/photos/PhotoExamplesModal.tsx"),
    "utf8",
  );

  assert.match(source, /from "@\/components\/icons\/HouseRuleIcons"/);
  assert.match(source, /OrganicCrossIcon/);
  assert.match(source, /OrganicCheckIcon/);
  assert.match(source, /DESKTOP_BREAKPOINT = 900/);
  assert.match(source, /event\.key === "Escape"/);
  assert.match(source, /swipePanResponder/);
  assert.match(source, /photo-examples-prev/);
  assert.match(source, /photo-examples-next/);
  assert.match(source, /photo-examples-dot-/);
  assert.match(source, /useSafeAreaInsets/);
  assert.match(source, /atEnd \? "Got it" : "Next"/);

  // Bad photo must appear before good photo (left vs right)
  assert.ok(
    source.indexOf("photo-example-bad") < source.indexOf("photo-example-good"),
  );
  assert.ok(
    source.indexOf("<OrganicCrossIcon") < source.indexOf("<OrganicCheckIcon"),
  );
});
