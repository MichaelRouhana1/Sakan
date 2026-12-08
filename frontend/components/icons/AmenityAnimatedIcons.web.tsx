/**
 * Verbatim animated utility & amenity icons from https://21st.dev/community/icons/animated
 * (lucide-animated & animateicons-lucide, MIT).
 *
 * Included icons & 21st.dev IDs:
 * - zap             : cb049b26-05eb-42c2-b76d-7508149db194 (lucide-animated)
 * - droplet         : d4754eeb-2f2f-4b9f-b879-f4bea783bb83 (lucide-animated)
 * - wifi            : dbe07d9a-c711-4c12-8eab-7f71c1878348 (lucide-animated)
 * - arrow-up-down   : e59a92eb-fba5-42a2-bfea-d70243ca04a6 (animateicons-lucide)
 * - flame           : f48453a2-8de3-4542-9993-077356afe82c (lucide-animated)
 * - building-2      : fd5a2f61-bb01-439e-b76f-f5a34f3e3c66 (animateicons-lucide)
 * - fan             : fc8dffb0-0244-4638-8b86-2a85067430c3 (lucide-animated)
 * - washing-machine : ed81134e-225b-4f70-946e-90ecce85ad15 (lucide-animated)
 * - book-open       : 96cbc1b3-9323-4e20-b4ed-feae7a39e31c (animateicons-lucide)
 * - box             : ffbfed25-22aa-4156-ab7d-2813275522b6 (lucide-animated)
 * - utensils        : 1dc485d2-8d87-47dd-b8f9-b3fc5367038f (animateicons-lucide)
 * - sun             : bdb7c952-e4fa-4aa3-a062-1e6bdb60087b (lucide-animated)
 * - car             : ea12c957-be62-4f56-8eaa-d244d8a94911 (animateicons-lucide)
 * - thermometer     : 62b5d985-6576-4a26-ba51-c94607116c49 (lucide-animated)
 * - shield-check    : e89867b0-152c-4c81-898e-341a36d14ce1 (lucide-animated)
 * - dumbbell        : 31f71d2b-bb7a-4f89-9267-6df35307dde4 (animateicons-lucide)
 * - tv              : ab2317a6-e0c3-4eb8-a19c-0acfc887cb9b (animateicons-lucide)
 * - circle-check    : 6c5f79b5-5905-427e-b052-3436ee91b348 (lucide-animated)
 */
import type { Variants } from "motion/react";
import {
  LazyMotion,
  domMin,
  m,
  useAnimation,
  useReducedMotion,
} from "motion/react";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  type CSSProperties,
} from "react";
import type {
  AmenityIconHandle,
  AmenityIconProps,
} from "./AmenityAnimatedIcons.types";

const WRAP_STYLE: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  lineHeight: 0,
  transition: "color 180ms cubic-bezier(0.16, 1, 0.3, 1)",
};

const SVG_BASE_STYLE: CSSProperties = {
  display: "block",
  overflow: "visible",
};

type InnerProps = {
  size: number;
  color: string;
  strokeWidth: number;
  duration: number;
};

// 1. zap (cb049b26-05eb-42c2-b76d-7508149db194, lucide-animated)
const ZapIcon = forwardRef<AmenityIconHandle, InnerProps>(function ZapIcon(
  { size, color, strokeWidth, duration },
  ref,
) {
  const controls = useAnimation();
  const reduced = useReducedMotion();

  useImperativeHandle(ref, () => ({
    startAnimation: () => {
      if (reduced) return;
      controls.set("normal");
      void controls.start("animate");
    },
    stopAnimation: () => void controls.start("normal"),
  }));

  const pathVariants: Variants = {
    normal: { opacity: 1, pathLength: 1 },
    animate: {
      opacity: [0, 1],
      pathLength: [0, 1],
      transition: { duration: 0.6 * duration, opacity: { duration: 0.1 } },
    },
  };

  return (
    <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
      <m.svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={SVG_BASE_STYLE}
        animate={controls}
        initial="normal"
      >
        <m.path
          d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"
          variants={pathVariants}
        />
      </m.svg>
    </m.div>
  );
});

// 2. droplet (d4754eeb-2f2f-4b9f-b879-f4bea783bb83, lucide-animated)
const DropletIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function DropletIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    const variants: Variants = {
      normal: { pathLength: 1, opacity: 1, pathOffset: 0 },
      animate: {
        pathLength: [0, 1],
        opacity: [0, 1],
        pathOffset: [1, 0],
        transition: { duration: 0.6 * duration, delay: 0.15 * duration },
      },
    };

    return (
      <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
        <m.svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={SVG_BASE_STYLE}
          animate={controls}
          initial="normal"
        >
          <m.path
            d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"
            variants={variants}
          />
        </m.svg>
      </m.div>
    );
  },
);

// 3. wifi (dbe07d9a-c711-4c12-8eab-7f71c1878348, lucide-animated)
const WIFI_LEVELS = [
  { d: "M12 20h.01", delay: 0 },
  { d: "M8.5 16.429a5 5 0 0 1 7 0", delay: 0.1 },
  { d: "M5 12.859a10 10 0 0 1 14 0", delay: 0.2 },
  { d: "M2 8.82a15 15 0 0 1 20 0", delay: 0.3 },
] as const;

const WifiIcon = forwardRef<AmenityIconHandle, InnerProps>(function WifiIcon(
  { size, color, strokeWidth, duration },
  ref,
) {
  const controls = useAnimation();
  const reduced = useReducedMotion();
  const runIdRef = useRef(0);

  useImperativeHandle(ref, () => ({
    startAnimation: () => {
      if (reduced) return;
      const runId = ++runIdRef.current;
      void (async () => {
        await controls.start("fadeOut");
        if (runIdRef.current === runId) {
          void controls.start("fadeIn");
        }
      })();
    },
    stopAnimation: () => {
      runIdRef.current += 1;
      void controls.start("fadeIn");
    },
  }));

  return (
    <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={SVG_BASE_STYLE}
      >
        {WIFI_LEVELS.map((level, index) => (
          <m.path
            key={level.d}
            d={level.d}
            animate={controls}
            initial={{ opacity: 1 }}
            variants={{
              fadeOut: {
                opacity: index === 0 ? 1 : 0,
                transition: { duration: 0.18 * duration },
              },
              fadeIn: {
                opacity: 1,
                transition: {
                  type: "spring",
                  stiffness: 300,
                  damping: 20,
                  delay: level.delay * duration,
                },
              },
            }}
          />
        ))}
      </svg>
    </m.div>
  );
});

// 4. arrow-up-down (e59a92eb-fba5-42a2-bfea-d70243ca04a6, animateicons-lucide)
const ArrowUpDownIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function ArrowUpDownIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    const upVariants: Variants = {
      normal: { y: 0 },
      animate: {
        y: [0, -3, 0],
        transition: { duration: 0.6 * duration, times: [0, 0.5, 1], ease: "easeInOut" },
      },
    };
    const downVariants: Variants = {
      normal: { y: 0 },
      animate: {
        y: [0, 3, 0],
        transition: { duration: 0.6 * duration, times: [0, 0.5, 1], ease: "easeInOut" },
      },
    };

    return (
      <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
        <m.svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={SVG_BASE_STYLE}
          animate={controls}
          initial="normal"
        >
          <m.path d="m21 16-4 4-4-4" variants={downVariants} />
          <m.path d="M17 20V4" variants={downVariants} />
          <m.path d="m3 8 4-4 4 4" variants={upVariants} />
          <m.path d="M7 4v16" variants={upVariants} />
        </m.svg>
      </m.div>
    );
  },
);

// 5. flame (f48453a2-8de3-4542-9993-077356afe82c, lucide-animated)
const FlameIcon = forwardRef<AmenityIconHandle, InnerProps>(function FlameIcon(
  { size, color, strokeWidth, duration },
  ref,
) {
  const controls = useAnimation();
  const reduced = useReducedMotion();

  useImperativeHandle(ref, () => ({
    startAnimation: () => {
      if (reduced) return;
      controls.set("normal");
      void controls.start("animate");
    },
    stopAnimation: () => void controls.start("normal"),
  }));

  const variants: Variants = {
    normal: { pathLength: 1, opacity: 1 },
    animate: {
      opacity: [0, 1],
      pathLength: [0, 1],
      transition: {
        delay: 0.08 * duration,
        duration: 0.45 * duration,
        opacity: { duration: 0.1, delay: 0.08 * duration },
      },
    },
  };

  return (
    <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
      <m.svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={SVG_BASE_STYLE}
        animate={controls}
        initial="normal"
      >
        <m.path
          d="M8.9 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"
          variants={variants}
        />
      </m.svg>
    </m.div>
  );
});

// 6. building-2 (fd5a2f61-bb01-439e-b76f-f5a34f3e3c66, animateicons-lucide)
const Building2Icon = forwardRef<AmenityIconHandle, InnerProps>(
  function Building2Icon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    const doorVariants: Variants = {
      normal: { scaleX: 1 },
      animate: {
        scaleX: [1, 0.45, 1],
        transition: { duration: 0.5 * duration, ease: "easeInOut" },
      },
    };
    const windowVariants: Variants = {
      normal: { scaleX: 1, opacity: 1 },
      animate: (i: number) => ({
        scaleX: [1, 0.3, 1],
        opacity: [1, 0.35, 1],
        transition: {
          duration: 0.45 * duration,
          ease: "easeInOut",
          delay: (0.1 + i * 0.1) * duration,
        },
      }),
    };

    return (
      <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
        <m.svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={SVG_BASE_STYLE}
          animate={controls}
          initial="normal"
        >
          <m.path
            d="M10 12h4"
            custom={0}
            variants={windowVariants}
            style={{ transformBox: "view-box", originX: "12px", originY: "12px" }}
          />
          <m.path
            d="M10 8h4"
            custom={1}
            variants={windowVariants}
            style={{ transformBox: "view-box", originX: "12px", originY: "8px" }}
          />
          <m.path
            d="M14 21v-3a2 2 0 0 0-4 0v3"
            variants={doorVariants}
            style={{ transformBox: "view-box", originX: "10px", originY: "21px" }}
          />
          <path d="M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2" />
          <path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" />
        </m.svg>
      </m.div>
    );
  },
);

// 7. fan (fc8dffb0-0244-4638-8b86-2a85067430c3, lucide-animated)
const FanIcon = forwardRef<AmenityIconHandle, InnerProps>(function FanIcon(
  { size, color, strokeWidth, duration },
  ref,
) {
  const controls = useAnimation();
  const reduced = useReducedMotion();

  useImperativeHandle(ref, () => ({
    startAnimation: () => {
      if (reduced) return;
      controls.set("normal");
      void controls.start("animate");
    },
    stopAnimation: () => void controls.start("normal"),
  }));

  const fanVariants: Variants = {
    normal: { rotate: 0 },
    animate: {
      rotate: [0, 360],
      transition: { duration: 0.85 * duration, ease: [0.22, 1, 0.36, 1] },
    },
  };

  return (
    <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
      <m.svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={SVG_BASE_STYLE}
        animate={controls}
        initial="normal"
        variants={fanVariants}
      >
        <path d="M10.827 16.379a6.082 6.082 0 0 1-8.618-7.002l5.412 1.45a6.082 6.082 0 0 1 7.002-8.618l-1.45 5.412a6.082 6.082 0 0 1 8.618 7.002l-5.412-1.45a6.082 6.082 0 0 1-7.002 8.618l1.45-5.412Z" />
        <path d="M12 12v.01" />
      </m.svg>
    </m.div>
  );
});

// 8. washing-machine (ed81134e-225b-4f70-946e-90ecce85ad15, lucide-animated)
const WashingMachineIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function WashingMachineIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    return (
      <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={SVG_BASE_STYLE}
        >
          <m.g
            animate={controls}
            initial="normal"
            variants={{
              normal: { x: 0 },
              animate: {
                x: [0, 0.6, -0.6, 0.35, -0.35, 0],
                transition: { duration: 0.75 * duration, ease: "easeInOut" },
              },
            }}
          >
            <path d="M3 6h3" />
            <path d="M17 6h.01" />
            <rect height="20" rx="2" width="18" x="3" y="2" />
          </m.g>
          <m.g
            animate={controls}
            initial="normal"
            style={{ transformBox: "view-box", originX: "12px", originY: "13px" }}
            variants={{
              normal: { rotate: 0, y: 0 },
              animate: {
                rotate: [0, 360],
                y: [0, -0.3, 0, 0.3, 0],
                transition: {
                  rotate: { duration: 0.85 * duration, ease: [0.22, 1, 0.36, 1] },
                  y: { duration: 0.45 * duration, ease: "easeInOut" },
                },
              },
            }}
          >
            <circle cx="12" cy="13" r="5" />
            <path d="M12 18a2.5 2.5 0 0 0 0-5 2.5 2.5 0 0 1 0-5" />
          </m.g>
        </svg>
      </m.div>
    );
  },
);

// 9. book-open (96cbc1b3-9323-4e20-b4ed-feae7a39e31c, animateicons-lucide)
const BookOpenIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function BookOpenIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    const iconVariants: Variants = {
      normal: { scale: 1, rotate: 0 },
      animate: {
        scale: [1, 1.05, 0.97, 1],
        rotate: [0, -2, 2, 0],
        transition: { duration: 0.8 * duration, ease: "easeInOut" },
      },
    };
    const spineVariants: Variants = {
      normal: { pathLength: 1 },
      animate: {
        pathLength: [0, 1],
        transition: { duration: 0.55 * duration, ease: "easeInOut" },
      },
    };
    const pagesVariants: Variants = {
      normal: { scale: 1, opacity: 1 },
      animate: {
        scale: [1, 1.05, 0.98, 1],
        opacity: [0.9, 1, 1],
        transition: { duration: 0.75 * duration, ease: "easeInOut", delay: 0.15 },
      },
    };

    return (
      <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
        <m.svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={SVG_BASE_STYLE}
          animate={controls}
          initial="normal"
          variants={iconVariants}
        >
          <m.path d="M12 7v14" variants={spineVariants} initial="normal" animate={controls} />
          <m.path
            d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"
            variants={pagesVariants}
            initial="normal"
            animate={controls}
            style={{ transformBox: "view-box", originX: "12px", originY: "12px" }}
          />
        </m.svg>
      </m.div>
    );
  },
);

// 10. box (ffbfed25-22aa-4156-ab7d-2813275522b6, lucide-animated)
const BoxIcon = forwardRef<AmenityIconHandle, InnerProps>(function BoxIcon(
  { size, color, strokeWidth, duration },
  ref,
) {
  const controls = useAnimation();
  const reduced = useReducedMotion();

  useImperativeHandle(ref, () => ({
    startAnimation: () => {
      if (reduced) return;
      controls.set("normal");
      void controls.start("animate");
    },
    stopAnimation: () => void controls.start("normal"),
  }));

  const variants: Variants = {
    normal: { opacity: 1, pathLength: 1 },
    animate: {
      opacity: [0, 1],
      pathLength: [0, 1],
      transition: { duration: 0.48 * duration, opacity: { duration: 0.1 } },
    },
  };

  return (
    <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
      <m.svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={SVG_BASE_STYLE}
        animate={controls}
        initial="normal"
      >
        <m.path
          d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"
          variants={variants}
        />
        <m.path d="m3.3 7 8.7 5 8.7-5" variants={variants} />
        <m.path d="M12 22V12" variants={variants} />
      </m.svg>
    </m.div>
  );
});

// 11. utensils (1dc485d2-8d87-47dd-b8f9-b3fc5367038f, animateicons-lucide)
const UtensilsIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function UtensilsIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    const forkVariants: Variants = {
      normal: { rotate: 0 },
      animate: {
        rotate: [0, -9, 2, 0],
        transition: {
          duration: 0.8 * duration,
          ease: [0.34, 1.4, 0.64, 1],
          times: [0, 0.4, 0.75, 1],
        },
      },
    };
    const knifeVariants: Variants = {
      normal: { rotate: 0 },
      animate: {
        rotate: [0, 9, -2, 0],
        transition: {
          duration: 0.8 * duration,
          ease: [0.34, 1.4, 0.64, 1],
          times: [0, 0.4, 0.75, 1],
          delay: 0.08 * duration,
        },
      },
    };

    return (
      <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
        <m.svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={SVG_BASE_STYLE}
          animate={controls}
          initial="normal"
        >
          <m.g
            variants={forkVariants}
            style={{ transformBox: "view-box", originX: "7px", originY: "22px" }}
          >
            <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
            <path d="M7 2v20" />
          </m.g>
          <m.path
            d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"
            variants={knifeVariants}
            style={{ transformBox: "view-box", originX: "19px", originY: "22px" }}
          />
        </m.svg>
      </m.div>
    );
  },
);

// 12. sun (bdb7c952-e4fa-4aa3-a062-1e6bdb60087b, lucide-animated)
const SUN_RAYS = [
  "M12 2v2",
  "m19.07 4.93-1.41 1.41",
  "M20 12h2",
  "m17.66 17.66 1.41 1.41",
  "M12 20v2",
  "m6.34 17.66-1.41 1.41",
  "M2 12h2",
  "m4.93 4.93 1.41 1.41",
] as const;

const SunIcon = forwardRef<AmenityIconHandle, InnerProps>(function SunIcon(
  { size, color, strokeWidth, duration },
  ref,
) {
  const controls = useAnimation();
  const reduced = useReducedMotion();

  useImperativeHandle(ref, () => ({
    startAnimation: () => {
      if (reduced) return;
      controls.set("normal");
      void controls.start("animate");
    },
    stopAnimation: () => void controls.start("normal"),
  }));

  const rayVariants: Variants = {
    normal: { opacity: 1 },
    animate: (i: number) => ({
      opacity: [0, 1],
      transition: { delay: i * 0.08 * duration, duration: 0.28 * duration },
    }),
  };

  return (
    <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
      <m.svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={SVG_BASE_STYLE}
        animate={controls}
        initial="normal"
      >
        <circle cx="12" cy="12" r="4" />
        {SUN_RAYS.map((d, index) => (
          <m.path key={d} d={d} custom={index + 1} variants={rayVariants} />
        ))}
      </m.svg>
    </m.div>
  );
});

// 13. car (ea12c957-be62-4f56-8eaa-d244d8a94911, animateicons-lucide)
const CarIcon = forwardRef<AmenityIconHandle, InnerProps>(function CarIcon(
  { size, color, strokeWidth, duration },
  ref,
) {
  const controls = useAnimation();
  const reduced = useReducedMotion();
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (stopTimer.current) clearTimeout(stopTimer.current);
    };
  }, []);

  useImperativeHandle(ref, () => ({
    startAnimation: () => {
      if (stopTimer.current) clearTimeout(stopTimer.current);
      if (reduced) return;
      controls.set("rest");
      void controls.start("drive");
      stopTimer.current = setTimeout(() => {
        void controls.start("rest");
      }, Math.round(900 * duration));
    },
    stopAnimation: () => {
      if (stopTimer.current) clearTimeout(stopTimer.current);
      void controls.start("rest");
    },
  }));

  const cycle = 0.85 * duration;
  const bodyVariants: Variants = {
    rest: { y: 0, rotate: 0 },
    drive: {
      y: [0, -0.5, 0.2, -0.4, 0.15, 0],
      rotate: [0, -2, 1.3, -1.5, 0.8, 0],
      transition: { duration: cycle, ease: "easeInOut" },
    },
  };
  const wheelVariants: Variants = {
    rest: { y: 0 },
    drive: {
      y: [0, -0.35, 0.15, -0.25, 0.1, 0],
      transition: { duration: cycle, ease: "easeInOut" },
    },
  };

  return (
    <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
      <m.svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={SVG_BASE_STYLE}
        animate={controls}
        initial="rest"
      >
        <m.g
          variants={bodyVariants}
          style={{ transformBox: "view-box", originX: "12px", originY: "19px" }}
        >
          <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" />
          <path d="M9 17h6" />
        </m.g>
        <m.circle cx="7" cy="17" r="2" variants={wheelVariants} />
        <m.circle cx="17" cy="17" r="2" variants={wheelVariants} />
      </m.svg>
    </m.div>
  );
});

// 14. thermometer (62b5d985-6576-4a26-ba51-c94607116c49, lucide-animated)
const ThermometerIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function ThermometerIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    const variants: Variants = {
      normal: { rotate: 0 },
      animate: {
        rotate: [0, -6, 6, -6, 6, 0],
        transition: { duration: 0.45 * duration, times: [0, 0.2, 0.4, 0.6, 0.8, 1] },
      },
    };

    return (
      <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
        <m.svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={SVG_BASE_STYLE}
          animate={controls}
          initial="normal"
        >
          <m.path
            d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"
            style={{ transformBox: "view-box", originX: "12px", originY: "12px" }}
            variants={variants}
          />
        </m.svg>
      </m.div>
    );
  },
);

// 15. shield-check (e89867b0-152c-4c81-898e-341a36d14ce1, lucide-animated)
const ShieldCheckIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function ShieldCheckIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    const checkVariants: Variants = {
      normal: { opacity: 1, pathLength: 1, scale: 1 },
      animate: {
        opacity: [0, 1],
        pathLength: [0, 1],
        scale: [0.5, 1],
        transition: { duration: 0.45 * duration, opacity: { duration: 0.1 } },
      },
    };

    return (
      <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
        <m.svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={SVG_BASE_STYLE}
          animate={controls}
          initial="normal"
        >
          <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
          <m.path
            d="m9 12 2 2 4-4"
            variants={checkVariants}
            style={{ transformBox: "view-box", originX: "12px", originY: "12px" }}
          />
        </m.svg>
      </m.div>
    );
  },
);

// 16. dumbbell (31f71d2b-bb7a-4f89-9267-6df35307dde4, animateicons-lucide)
const DumbbellIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function DumbbellIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    const liftVariants: Variants = {
      normal: { rotate: 0, scale: 1 },
      animate: {
        rotate: [0, -16, 0, -16, 0],
        scale: [1, 0.92, 1, 0.92, 1],
        transition: { duration: 0.8 * duration, ease: "easeInOut", times: [0, 0.25, 0.5, 0.75, 1] },
      },
    };

    return (
      <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
        <m.svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={SVG_BASE_STYLE}
          animate={controls}
          initial="normal"
        >
          <m.g
            variants={liftVariants}
            style={{ transformBox: "view-box", originX: "12px", originY: "12px" }}
          >
            <path d="M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z" />
            <path d="m2.5 21.5 1.4-1.4" />
            <path d="m20.1 3.9 1.4-1.4" />
            <path d="M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z" />
            <path d="m9.6 14.4 4.8-4.8" />
          </m.g>
        </m.svg>
      </m.div>
    );
  },
);

// 17. tv (ab2317a6-e0c3-4eb8-a19c-0acfc887cb9b, animateicons-lucide)
const TvIcon = forwardRef<AmenityIconHandle, InnerProps>(function TvIcon(
  { size, color, strokeWidth, duration },
  ref,
) {
  const controls = useAnimation();
  const reduced = useReducedMotion();

  useImperativeHandle(ref, () => ({
    startAnimation: () => {
      if (reduced) return;
      controls.set("normal");
      void controls.start("animate");
    },
    stopAnimation: () => void controls.start("normal"),
  }));

  const screenVariants: Variants = {
    normal: { opacity: 1 },
    animate: {
      opacity: [1, 0.32, 1, 0.44, 1, 0.76, 1],
      transition: { duration: 0.9 * duration, ease: "linear", times: [0, 0.08, 0.16, 0.28, 0.4, 0.58, 1] },
    },
  };
  const antennaVariants: Variants = {
    normal: { rotate: 0 },
    animate: {
      rotate: [0, -7, 5.5, -3.4, 1.8, -0.8, 0],
      transition: { duration: 0.9 * duration, ease: "easeInOut", times: [0, 0.16, 0.34, 0.52, 0.7, 0.86, 1] },
    },
  };

  return (
    <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
      <m.svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={SVG_BASE_STYLE}
        animate={controls}
        initial="normal"
      >
        <m.path
          d="m17 2-5 5-5-5"
          variants={antennaVariants}
          style={{ transformBox: "view-box", originX: "12px", originY: "7px" }}
        />
        <m.rect width="20" height="15" x="2" y="7" rx="2" variants={screenVariants} />
      </m.svg>
    </m.div>
  );
});

// 18. circle-check (6c5f79b5-5905-427e-b052-3436ee91b348, lucide-animated)
const CircleCheckIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function CircleCheckIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    const checkVariants: Variants = {
      normal: { opacity: 1, pathLength: 1 },
      animate: {
        opacity: [0, 1],
        pathLength: [0, 1],
        transition: { duration: 0.45 * duration, opacity: { duration: 0.1 } },
      },
    };

    return (
      <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
        <m.svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={SVG_BASE_STYLE}
          animate={controls}
          initial="normal"
        >
          <circle cx="12" cy="12" r="10" />
          <m.path d="m9 12 2 2 4-4" variants={checkVariants} />
        </m.svg>
      </m.div>
    );
  },
);

export const AmenityAnimatedIcon = forwardRef<AmenityIconHandle, AmenityIconProps>(
  function AmenityAnimatedIcon(
    { name, size = 19, color = "currentColor", strokeWidth = 1.8, duration = 1 },
    ref,
  ) {
    const props: InnerProps = { size, color, strokeWidth, duration };
    return (
      <LazyMotion features={domMin} strict>
        {name === "zap" ? <ZapIcon ref={ref} {...props} /> : null}
        {name === "droplet" ? <DropletIcon ref={ref} {...props} /> : null}
        {name === "wifi" ? <WifiIcon ref={ref} {...props} /> : null}
        {name === "arrow-up-down" ? <ArrowUpDownIcon ref={ref} {...props} /> : null}
        {name === "flame" ? <FlameIcon ref={ref} {...props} /> : null}
        {name === "building-2" ? <Building2Icon ref={ref} {...props} /> : null}
        {name === "fan" ? <FanIcon ref={ref} {...props} /> : null}
        {name === "washing-machine" ? <WashingMachineIcon ref={ref} {...props} /> : null}
        {name === "book-open" ? <BookOpenIcon ref={ref} {...props} /> : null}
        {name === "box" ? <BoxIcon ref={ref} {...props} /> : null}
        {name === "utensils" ? <UtensilsIcon ref={ref} {...props} /> : null}
        {name === "sun" ? <SunIcon ref={ref} {...props} /> : null}
        {name === "car" ? <CarIcon ref={ref} {...props} /> : null}
        {name === "thermometer" ? <ThermometerIcon ref={ref} {...props} /> : null}
        {name === "shield-check" ? <ShieldCheckIcon ref={ref} {...props} /> : null}
        {name === "dumbbell" ? <DumbbellIcon ref={ref} {...props} /> : null}
        {name === "tv" ? <TvIcon ref={ref} {...props} /> : null}
        {name === "circle-check" ? <CircleCheckIcon ref={ref} {...props} /> : null}
      </LazyMotion>
    );
  },
);
