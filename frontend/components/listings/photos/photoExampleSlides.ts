import type { ImageProps } from "expo-image";

export type PhotoExampleSlide = {
  id: string;
  title: string;
  caption: string;
  badImage: ImageProps["source"];
  badAlt: string;
  goodImage: ImageProps["source"];
  goodAlt: string;
};

export const PHOTO_EXAMPLE_SLIDES: readonly PhotoExampleSlide[] = [
  {
    id: "too-dark",
    title: "Too dark",
    caption: "Shoot in daylight with the lights on.",
    badImage: require("../../../assets/images/photo-examples/too-dark-bad.jpg"),
    badAlt: "Bad example: dark room with curtains closed and lights off",
    goodImage: require("../../../assets/images/photo-examples/too-dark-good.jpg"),
    goodAlt: "Good example: same room in daylight with curtains open and lights on",
  },
  {
    id: "cluttered",
    title: "Cluttered",
    caption: "Tidy up before you shoot, and clear the bed, desk and floor.",
    badImage: require("../../../assets/photo-examples/cluttered-bad.png"),
    badAlt: "Bad example: cluttered room with unmade bed, messy desk, and shoes on the floor",
    goodImage: require("../../../assets/photo-examples/cluttered-good.png"),
    goodAlt: "Good example: same room neatly tidied with made bed, clear desk, and clear floor",
  },
  {
    id: "bad-angle",
    title: "Bad angle",
    caption: "Hold your phone level and step back so the whole room fits.",
    badImage: require("../../../assets/photo-examples/bad-angle-bad.png"),
    badAlt: "Bad example: tilted close-up shot of a bathroom that cuts off the room",
    goodImage: require("../../../assets/photo-examples/bad-angle-good.png"),
    goodAlt: "Good example: level, wide shot showing the entire bathroom clearly",
  },
  {
    id: "blurry",
    title: "Blurry",
    caption: "Hold still, wipe your lens, and tap to focus before you shoot.",
    badImage: require("../../../assets/photo-examples/blurry-bad.png"),
    badAlt: "Bad example: blurry, out-of-focus kitchen photo",
    goodImage: require("../../../assets/photo-examples/blurry-good.png"),
    goodAlt: "Good example: same kitchen photographed sharply and in clear focus",
  },
];

export function hasMultiplePhotoExampleSlides(
  slides: readonly PhotoExampleSlide[],
): boolean {
  return slides.length > 1;
}

export function clampPhotoExampleIndex(index: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(total - 1, index));
}

export function nextPhotoExampleIndex(index: number, total: number): number {
  if (total <= 1) return 0;
  return Math.min(total - 1, index + 1);
}

export function prevPhotoExampleIndex(index: number, total: number): number {
  if (total <= 1) return 0;
  return Math.max(0, index - 1);
}

export function isLastPhotoExampleSlide(index: number, total: number): boolean {
  return total <= 1 || index >= total - 1;
}
