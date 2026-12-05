import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/lib/useReducedMotion";

const SWEEP_STYLE_ID = "studently-featured-card-sweep-css";

const SWEEP_CSS = `
.sk-featured-sweep {
  position: absolute;
  inset: -1.5px;
  pointer-events: none;
  z-index: 20;
  padding: 1.75px;
  overflow: hidden;
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  mask-composite: exclude;
  opacity: 0;
}
.sk-featured-sweep[data-sweeping="1"] {
  animation: sk-featured-sweep-fade 1180ms cubic-bezier(0.22, 1, 0.36, 1) 120ms 1 both;
}
.sk-featured-sweep-beam {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 240%;
  aspect-ratio: 1 / 1;
  transform: translate(-50%, -50%) rotate(-55deg);
  background: conic-gradient(
    from 0deg,
    transparent 0deg,
    transparent 304deg,
    rgba(245, 180, 0, 0.36) 326deg,
    rgba(255, 246, 198, 0.98) 345deg,
    rgba(245, 180, 0, 0.42) 356deg,
    transparent 360deg
  );
}
.sk-featured-sweep[data-sweeping="1"] .sk-featured-sweep-beam {
  animation: sk-featured-sweep-spin 1180ms cubic-bezier(0.22, 1, 0.36, 1) 120ms 1 both;
}
@keyframes sk-featured-sweep-spin {
  from { transform: translate(-50%, -50%) rotate(-55deg); }
  to { transform: translate(-50%, -50%) rotate(305deg); }
}
@keyframes sk-featured-sweep-fade {
  0% { opacity: 0; }
  12% { opacity: 1; }
  82% { opacity: 0.92; }
  100% { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .sk-featured-sweep,
  .sk-featured-sweep[data-sweeping="1"],
  .sk-featured-sweep[data-sweeping="1"] .sk-featured-sweep-beam {
    display: none !important;
    animation: none !important;
  }
}
`;

function ensureSweepCss(): void {
  if (typeof document === "undefined") return;
  if (document.getElementById(SWEEP_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = SWEEP_STYLE_ID;
  style.textContent = SWEEP_CSS;
  document.head.appendChild(style);
}

type Props = {
  active: boolean;
  borderRadius?: number;
};

/**
 * Web one-time gold light sweep along the card border on first scroll into view.
 * Masked strictly to the 1.5px border rim; turned off by prefers-reduced-motion.
 */
export function FeaturedBorderSweep({ active, borderRadius = 16 }: Props) {
  const reduceMotion = useReducedMotion();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sweptRef = useRef(false);
  const [state, setState] = useState<"idle" | "sweeping" | "done">("idle");

  useEffect(() => {
    if (!active || reduceMotion) {
      setState("idle");
      return;
    }
    ensureSweepCss();
    if (sweptRef.current) return;
    const node = hostRef.current;
    if (!node) return;

    const trigger = () => {
      if (sweptRef.current) return;
      sweptRef.current = true;
      setState("sweeping");
    };

    if (typeof IntersectionObserver === "undefined") {
      trigger();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.2)) {
          trigger();
          observer.disconnect();
        }
      },
      { threshold: [0, 0.2] },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [active, reduceMotion]);

  if (!active || reduceMotion) return null;

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="sk-featured-sweep"
      data-featured-sweep={state}
      data-sweeping={state === "sweeping" ? "1" : "0"}
      style={{ borderRadius }}
      onAnimationEnd={(event) => {
        if (event.animationName === "sk-featured-sweep-fade") {
          setState("done");
        }
      }}
    >
      <div className="sk-featured-sweep-beam" />
    </div>
  );
}
