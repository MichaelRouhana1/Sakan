import { useEffect, useRef, type RefObject } from "react";
import { Dimensions, Platform, View } from "react-native";

type MeasureInWindow = (
  callback: (x: number, y: number, width: number, height: number) => void,
) => void;

type Watcher = {
  measure: () => void;
};

const watchers = new Set<Watcher>();
let watchTimer: ReturnType<typeof setInterval> | null = null;

function ensureWatching() {
  if (watchTimer != null) return;
  watchTimer = setInterval(() => {
    watchers.forEach((watcher) => watcher.measure());
  }, 100);
}

function stopWatchingIfIdle() {
  if (watchers.size === 0 && watchTimer != null) {
    clearInterval(watchTimer);
    watchTimer = null;
  }
}

function isDomElement(node: object): node is Element {
  return typeof Element !== "undefined" && node instanceof Element;
}

function hasMeasureInWindow(node: object): node is { measureInWindow: MeasureInWindow } {
  return "measureInWindow" in node && typeof node.measureInWindow === "function";
}

function isOnScreen(x: number, y: number, width: number, height: number) {
  if (width <= 0 || height <= 0) return false;
  const { width: windowWidth, height: windowHeight } = Dimensions.get("window");
  const centerX = x + width / 2;
  const centerY = y + height / 2;
  return (
    centerY > windowHeight * 0.12 &&
    centerY < windowHeight * 0.84 &&
    centerX > 0 &&
    centerX < windowWidth
  );
}

/**
 * Calls `onEnter` the first time the attached view sits in the viewport.
 * `seen` remembers keys for this listing visit so a remount (show more / less)
 * does not replay. Scrolling away and back does not replay either.
 */
export function usePlayOnceInView({
  resetKey,
  seen,
  onEnter,
}: {
  resetKey: string;
  seen: Set<string>;
  onEnter: () => void;
}): RefObject<View | null> {
  const targetRef = useRef<View | null>(null);
  const onEnterRef = useRef(onEnter);
  onEnterRef.current = onEnter;

  useEffect(() => {
    if (seen.has(resetKey)) return;

    let played = false;
    let stopped = false;
    let observer: IntersectionObserver | null = null;
    let watcher: Watcher | null = null;
    let raf = 0;
    let tries = 0;

    const detach = () => {
      observer?.disconnect();
      observer = null;
      if (watcher) {
        watchers.delete(watcher);
        watcher = null;
        stopWatchingIfIdle();
      }
    };

    const finish = () => {
      if (played || stopped || seen.has(resetKey)) return;
      played = true;
      seen.add(resetKey);
      detach();
      onEnterRef.current();
    };

    const watchWithMeasure = (node: object) => {
      if (!hasMeasureInWindow(node) || watcher) return;
      watcher = {
        measure: () => {
          const current = targetRef.current;
          if (!current || !hasMeasureInWindow(current)) return;
          current.measureInWindow((x, y, width, height) => {
            if (isOnScreen(x, y, width, height)) finish();
          });
        },
      };
      watchers.add(watcher);
      ensureWatching();
      watcher.measure();
    };

    const attach = () => {
      if (stopped || played) return;
      const node = targetRef.current;
      if (!node) {
        if (tries < 8) {
          tries += 1;
          raf = requestAnimationFrame(attach);
        }
        return;
      }

      if (
        Platform.OS === "web" &&
        typeof IntersectionObserver !== "undefined" &&
        isDomElement(node)
      ) {
        observer = new IntersectionObserver(
          (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) finish();
          },
          { threshold: 0.5, rootMargin: "-10% 0px -12% 0px" },
        );
        observer.observe(node);
        return;
      }

      watchWithMeasure(node);
    };

    attach();

    return () => {
      stopped = true;
      if (raf) cancelAnimationFrame(raf);
      detach();
    };
  }, [resetKey, seen]);

  return targetRef;
}
