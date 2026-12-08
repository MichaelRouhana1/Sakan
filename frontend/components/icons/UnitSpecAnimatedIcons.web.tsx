/**
 * Verbatim animated icons from https://21st.dev/community/icons/animated
 * Pack: AnimateIcons / Lucide (animateicons-lucide, MIT, Author: Avijit Dey)
 *
 * Included icons & 21st.dev IDs:
 * - house         : e613b847-be1a-45d3-a0fb-37683df68b4d (line-md / Material Line Icons)
 * - building-2    : fd5a2f61-bb01-439e-b76f-f5a34f3e3c66 (animateicons-lucide)
 * - door-open     : a574540d-7a77-4bc9-90e3-7581e02bf2a8 (animateicons-lucide)
 * - droplet       : d4754eeb-2f2f-4b9f-b879-f4bea783bb83 (lucide-animated)
 * - move-diagonal : 5cd381d4-5fc9-4eba-9ae5-9f0fd80448f6 (animateicons-lucide)
 * - layers        : 18b5625a-47c8-42cd-9215-97f51f2bf578 (animateicons-lucide)
 * - users         : 46ec1c08-fb79-491f-a43b-7e4432b243a6 (animateicons-lucide)
 * - banknote      : 74bcfb81-e449-4a42-b97d-572a1cd13dce (animateicons-lucide)
 * - calendar-days : 539a16af-3ce0-4213-be48-228b5cbf5b25 (animateicons-lucide)
 * - graduation-cap: 019893b7-6832-448b-8af4-daee810bbb2d (lucide-animated)
 * - user-check    : 7ff9f02d-1928-4b56-86c2-9708ddecc953 (lucide-animated)
 *
 * Third-party notices: Icon geometry derived from Lucide (ISC License,
 * https://github.com/lucide-icons/lucide) & AnimateIcons (MIT License,
 * Copyright (c) 2025 Avijit Dey).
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
  UnitSpecIconHandle,
  UnitSpecIconProps,
} from "./UnitSpecAnimatedIcons.types";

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

type InnerIconProps = {
  size: number;
  color: string;
  strokeWidth: number;
  duration: number;
};

// 1. home (e613b847-be1a-45d3-a0fb-37683df68b4d, line-md / Material Line Icons)
const HouseIcon = forwardRef<UnitSpecIconHandle, InnerIconProps>(
  function HouseIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) {
          void controls.start("normal");
          return;
        }
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    const floorVariants: Variants = {
      normal: { strokeDashoffset: 0 },
      animate: {
        strokeDashoffset: [18, 0],
        transition: { duration: 0.3 * duration, ease: "linear" },
      },
    };

    const wallsVariants: Variants = {
      normal: { strokeDashoffset: 0 },
      animate: {
        strokeDashoffset: [16, 16, 0],
        transition: {
          duration: 0.6 * duration,
          times: [0, 0.5, 1],
          ease: "linear",
        },
      },
    };

    const roofVariants: Variants = {
      normal: { strokeDashoffset: 0 },
      animate: {
        strokeDashoffset: [28, 28, 0],
        transition: {
          duration: 1.0 * duration,
          times: [0, 0.6, 1],
          ease: "linear",
        },
      },
    };

    const doorVariants: Variants = {
      normal: { strokeDashoffset: 0 },
      animate: {
        strokeDashoffset: [26, 26, 0],
        transition: {
          duration: 1.5 * duration,
          times: [0, 0.6, 1],
          ease: "linear",
        },
      },
    };

    return (
      <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
        <m.svg
          xmlns="http://www.w3.org/2000/svg"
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
            d="M4.5 21.5h15"
            strokeDasharray="18"
            variants={floorVariants}
          />
          <m.path
            d="M4.5 21.5v-13.5M19.5 21.5v-13.5"
            strokeDasharray="16"
            variants={wallsVariants}
          />
          <m.path
            d="M2 10l10 -8l10 8"
            strokeDasharray="28"
            variants={roofVariants}
          />
          <m.path
            d="M9.5 21.5v-9h5v9"
            strokeDasharray="26"
            variants={doorVariants}
          />
        </m.svg>
      </m.div>
    );
  },
);

// 2. building-2 (fd5a2f61-bb01-439e-b76f-f5a34f3e3c66, animateicons-lucide)
const Building2Icon = forwardRef<UnitSpecIconHandle, InnerIconProps>(
  function Building2Icon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) {
          void controls.start("normal");
          return;
        }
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
          xmlns="http://www.w3.org/2000/svg"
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

// 3. door-open (a574540d-7a77-4bc9-90e3-7581e02bf2a8, animateicons-lucide)
const DoorOpenIcon = forwardRef<UnitSpecIconHandle, InnerIconProps>(
  function DoorOpenIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) {
          void controls.start("normal");
          return;
        }
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    const doorVariants: Variants = {
      normal: { scaleX: 1 },
      animate: {
        scaleX: [1, 0.35, 1.05, 1],
        transition: {
          duration: 0.7 * duration,
          ease: "easeInOut",
          times: [0, 0.4, 0.75, 1],
        },
      },
    };

    return (
      <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
        <m.svg
          xmlns="http://www.w3.org/2000/svg"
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
          <path d="M11 20H2" />
          <m.g
            variants={doorVariants}
            style={{ transformBox: "view-box", originX: "11px", originY: "12px" }}
          >
            <path d="M11 4.562v16.157a1 1 0 0 0 1.242.97L19 20V5.562a2 2 0 0 0-1.515-1.94l-4-1A2 2 0 0 0 11 4.561z" />
            <path d="M14 12h.01" />
          </m.g>
          <path d="M11 4H8a2 2 0 0 0-2 2v14" />
          <path d="M22 20h-3" />
        </m.svg>
      </m.div>
    );
  },
);

// 4. droplet (d4754eeb-2f2f-4b9f-b879-f4bea783bb83, lucide-animated)
const DropletIcon = forwardRef<UnitSpecIconHandle, InnerIconProps>(
  function DropletIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) {
          void controls.start("normal");
          return;
        }
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    const dropletVariants: Variants = {
      normal: {
        pathLength: 1,
        opacity: 1,
        pathOffset: 0,
      },
      animate: {
        pathLength: [0, 1],
        opacity: [0, 1],
        pathOffset: [1, 0],
        transition: { duration: 0.6 * duration, delay: 0.2 * duration },
      },
    };

    return (
      <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
        <m.svg
          xmlns="http://www.w3.org/2000/svg"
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
            variants={dropletVariants}
          />
        </m.svg>
      </m.div>
    );
  },
);

// 5. move-diagonal (5cd381d4-5fc9-4eba-9ae5-9f0fd80448f6, animateicons-lucide)
const MoveDiagonalIcon = forwardRef<UnitSpecIconHandle, InnerIconProps>(
  function MoveDiagonalIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();
    const d = 0.6 * duration;

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) {
          void controls.start("normal");
          return;
        }
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    const iconVariants: Variants = {
      normal: { scale: 1 },
      animate: {
        scale: [1, 1.05, 1],
        transition: { duration: d, ease: "easeInOut" },
      },
    };

    const topRightVariants: Variants = {
      normal: { x: 0, y: 0, opacity: 1 },
      animate: {
        x: [1, 3, 0],
        y: [-1, -3, 0],
        opacity: [1, 0.7, 1],
        transition: { duration: d, ease: "easeInOut" },
      },
    };

    const bottomLeftVariants: Variants = {
      normal: { x: 0, y: 0, opacity: 1 },
      animate: {
        x: [-1, -3, 0],
        y: [1, 3, 0],
        opacity: [1, 0.7, 1],
        transition: { duration: d, ease: "easeInOut" },
      },
    };

    return (
      <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
        <m.svg
          xmlns="http://www.w3.org/2000/svg"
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
          <path d="M19 5 5 19" />
          <m.path
            d="M13 5h6v6"
            variants={topRightVariants}
            initial="normal"
            animate={controls}
          />
          <m.path
            d="M11 19H5v-6"
            variants={bottomLeftVariants}
            initial="normal"
            animate={controls}
          />
        </m.svg>
      </m.div>
    );
  },
);

// 6. layers (18b5625a-47c8-42cd-9215-97f51f2bf578, animateicons-lucide)
const LayersIcon = forwardRef<UnitSpecIconHandle, InnerIconProps>(
  function LayersIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();
    const returnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const d = 0.22 * duration;

    useEffect(() => {
      return () => {
        if (returnTimerRef.current) clearTimeout(returnTimerRef.current);
      };
    }, []);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (returnTimerRef.current) {
          clearTimeout(returnTimerRef.current);
          returnTimerRef.current = null;
        }
        if (reduced) {
          void controls.start("normal");
          return;
        }
        controls.set("normal");
        void controls.start("animate");
        returnTimerRef.current = setTimeout(() => {
          returnTimerRef.current = null;
          void controls.start("normal");
        }, Math.round((d + 0.24) * 1000));
      },
      stopAnimation: () => {
        if (returnTimerRef.current) {
          clearTimeout(returnTimerRef.current);
          returnTimerRef.current = null;
        }
        void controls.start("normal");
      },
    }));

    const iconVariants: Variants = {
      normal: { scale: 1, transition: { duration: d, ease: "easeOut" } },
      animate: {
        scale: 1.05,
        transition: { duration: d, ease: "easeOut" },
      },
    };

    const layerVariants: Variants = {
      normal: { y: 0, opacity: 1, transition: { duration: d, ease: "easeOut" } },
      animate: (i: number) => ({
        y: -(i + 1) * 3.2,
        opacity: 1,
        transition: {
          duration: d,
          ease: "easeOut",
          delay: i * 0.07,
        },
      }),
    };

    return (
      <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
        <m.svg
          xmlns="http://www.w3.org/2000/svg"
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={SVG_BASE_STYLE}
          initial="normal"
          animate={controls}
          variants={iconVariants}
        >
          <m.path
            d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"
            variants={layerVariants}
            custom={0}
          />
          <m.path
            d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"
            variants={layerVariants}
            custom={1}
          />
          <m.path
            d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"
            variants={layerVariants}
            custom={2}
          />
        </m.svg>
      </m.div>
    );
  },
);

// 7. users (46ec1c08-fb79-491f-a43b-7e4432b243a6, animateicons-lucide)
const UsersIcon = forwardRef<UnitSpecIconHandle, InnerIconProps>(
  function UsersIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) {
          void controls.start("normal");
          return;
        }
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    const arcVariants: Variants = {
      normal: { strokeDashoffset: 0, opacity: 1 },
      animate: {
        strokeDashoffset: [50, 0],
        opacity: [0.3, 1],
        transition: {
          duration: 0.7 * duration,
          ease: "easeInOut" as const,
        },
      },
    };

    const headVariants: Variants = {
      normal: { scale: 1, opacity: 1 },
      animate: {
        scale: [0.6, 1.2, 1],
        opacity: [0, 1],
        transition: {
          duration: 0.6 * duration,
          ease: "easeOut" as const,
        },
      },
    };

    const sideArcVariants: Variants = {
      normal: { strokeDashoffset: 0, opacity: 0.8 },
      animate: {
        strokeDashoffset: [40, 0],
        opacity: [0.2, 1],
        transition: {
          duration: 0.7 * duration,
          ease: "easeInOut" as const,
          delay: 0.3 * duration,
        },
      },
    };

    return (
      <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
        <m.svg
          xmlns="http://www.w3.org/2000/svg"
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
          <m.path
            d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"
            strokeDasharray="50"
            strokeDashoffset="0"
            variants={arcVariants}
            initial="normal"
            animate={controls}
          />
          <m.path
            d="M16 3.128a4 4 0 0 1 0 7.744"
            strokeDasharray="40"
            strokeDashoffset="0"
            variants={sideArcVariants}
            initial="normal"
            animate={controls}
          />
          <m.path
            d="M22 21v-2a4 4 0 0 0-3-3.87"
            strokeDasharray="40"
            strokeDashoffset="0"
            variants={sideArcVariants}
            initial="normal"
            animate={controls}
          />
          <m.circle
            cx="9"
            cy="7"
            r="4"
            variants={headVariants}
            initial="normal"
            animate={controls}
            style={{ transformBox: "view-box", originX: "9px", originY: "7px" }}
          />
        </m.svg>
      </m.div>
    );
  },
);

// 8. banknote (74bcfb81-e449-4a42-b97d-572a1cd13dce, animateicons-lucide)
const BanknoteIcon = forwardRef<UnitSpecIconHandle, InnerIconProps>(
  function BanknoteIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) {
          void controls.start("normal");
          return;
        }
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    const bodyVariants: Variants = {
      normal: { pathLength: 1, opacity: 1 },
      animate: (i: number) => ({
        pathLength: [0, 1],
        opacity: [0, 1],
        transition: {
          duration: 0.5 * duration,
          delay: i * 0.08 * duration,
          ease: [0.16, 1, 0.3, 1],
        },
      }),
    };

    const popVariants: Variants = {
      normal: { scale: 1, opacity: 1 },
      animate: (i: number) => ({
        scale: [0, 1.18, 1],
        opacity: [0, 1, 1],
        transition: {
          duration: 0.4 * duration,
          delay: (0.45 + i * 0.08) * duration,
          times: [0, 0.6, 1],
          ease: [0.34, 1.4, 0.64, 1],
        },
      }),
    };

    return (
      <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
        <m.svg
          xmlns="http://www.w3.org/2000/svg"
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
          <m.rect
            width="20"
            height="12"
            x="2"
            y="6"
            rx="2"
            custom={0}
            variants={bodyVariants}
          />
          <m.circle
            cx="12"
            cy="12"
            r="2"
            custom={0}
            variants={popVariants}
            style={{ transformBox: "view-box", originX: "12px", originY: "12px" }}
          />
          <m.path
            d="M6 12h.01M18 12h.01"
            custom={1}
            variants={popVariants}
            style={{ transformBox: "view-box", originX: "12px", originY: "12px" }}
          />
        </m.svg>
      </m.div>
    );
  },
);

// 9. calendar-days (539a16af-3ce0-4213-be48-228b5cbf5b25, animateicons-lucide)
const CalendarDaysIcon = forwardRef<UnitSpecIconHandle, InnerIconProps>(
  function CalendarDaysIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) {
          void controls.start("normal");
          return;
        }
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    const bodyVariants: Variants = {
      normal: { pathLength: 1, opacity: 1 },
      animate: {
        pathLength: [0, 1],
        opacity: [0, 1],
        transition: { duration: 0.5 * duration, ease: [0.16, 1, 0.3, 1] },
      },
    };

    const hangerVariants: Variants = {
      normal: { pathLength: 1, opacity: 1 },
      animate: (i: number) => ({
        pathLength: [0, 1],
        opacity: [0, 1],
        transition: {
          duration: 0.3 * duration,
          delay: i * 0.08 * duration,
          ease: [0.16, 1, 0.3, 1],
        },
      }),
    };

    const headerVariants: Variants = {
      normal: { scaleX: 1, opacity: 1 },
      animate: {
        scaleX: [0, 1],
        opacity: [0, 1],
        transition: {
          duration: 0.4 * duration,
          delay: 0.28 * duration,
          ease: [0.16, 1, 0.3, 1],
        },
      },
    };

    const dotVariants: Variants = {
      normal: { scale: 1, opacity: 1 },
      animate: (i: number) => ({
        scale: [0, 1.25, 1],
        opacity: [0, 1, 1],
        transition: {
          duration: 0.35 * duration,
          delay: (0.38 + i * 0.06) * duration,
          times: [0, 0.6, 1],
          ease: [0.34, 1.4, 0.64, 1],
        },
      }),
    };

    return (
      <m.div aria-hidden="true" style={{ ...WRAP_STYLE, color }}>
        <m.svg
          xmlns="http://www.w3.org/2000/svg"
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
          <m.path d="M8 2v4" custom={0} variants={hangerVariants} />
          <m.path d="M16 2v4" custom={1} variants={hangerVariants} />
          <m.rect width="18" height="18" x="3" y="4" rx="2" variants={bodyVariants} />
          <m.path
            d="M3 10h18"
            variants={headerVariants}
            style={{ transformBox: "view-box", originX: "3px", originY: "10px" }}
          />
          <m.path
            d="M8 14h.01"
            custom={0}
            variants={dotVariants}
            style={{ transformBox: "view-box", originX: "8px", originY: "14px" }}
          />
          <m.path
            d="M12 14h.01"
            custom={1}
            variants={dotVariants}
            style={{ transformBox: "view-box", originX: "12px", originY: "14px" }}
          />
          <m.path
            d="M16 14h.01"
            custom={2}
            variants={dotVariants}
            style={{ transformBox: "view-box", originX: "16px", originY: "14px" }}
          />
          <m.path
            d="M8 18h.01"
            custom={3}
            variants={dotVariants}
            style={{ transformBox: "view-box", originX: "8px", originY: "18px" }}
          />
          <m.path
            d="M12 18h.01"
            custom={4}
            variants={dotVariants}
            style={{ transformBox: "view-box", originX: "12px", originY: "18px" }}
          />
          <m.path
            d="M16 18h.01"
            custom={5}
            variants={dotVariants}
            style={{ transformBox: "view-box", originX: "16px", originY: "18px" }}
          />
        </m.svg>
      </m.div>
    );
  },
);

// 10. graduation-cap (019893b7-6832-448b-8af4-daee810bbb2d, lucide-animated)
const GraduationCapIcon = forwardRef<UnitSpecIconHandle, InnerIconProps>(
  function GraduationCapIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) {
          void controls.start("normal");
          return;
        }
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    const capVariants: Variants = {
      normal: { y: 0, rotate: 0 },
      animate: {
        y: [0, -2, 0],
        rotate: [0, -2, 2, 0],
        transition: {
          duration: 0.6 * duration,
          ease: "easeInOut",
        },
      },
    };

    const tasselVariants: Variants = {
      normal: { rotate: 0 },
      animate: {
        rotate: [0, 15, -10, 5, 0],
        transition: {
          duration: 0.8 * duration,
          ease: "easeInOut",
          delay: 0.1 * duration,
        },
      },
    };

    return (
      <m.div style={{ ...WRAP_STYLE, color }}>
        <svg
          xmlns="http://www.w3.org/2000/svg"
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
            style={{ transformOrigin: "12px 12px" }}
            variants={capVariants}
          >
            <path d="M2 10l10-5 10 5-10 5z" />
            <path d="M6 12v5c3 3 9 3 12 0v-5" />
            <m.path
              d="M22 10v6"
              style={{
                transformBox: "fill-box",
                transformOrigin: "top center",
              }}
              variants={tasselVariants}
            />
          </m.g>
        </svg>
      </m.div>
    );
  },
);

// 11. user-check (7ff9f02d-1928-4b56-86c2-9708ddecc953, lucide-animated)
const UserCheckIcon = forwardRef<UnitSpecIconHandle, InnerIconProps>(
  function UserCheckIcon({ size, color, strokeWidth, duration }, ref) {
    const controls = useAnimation();
    const reduced = useReducedMotion();

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) {
          void controls.start("normal");
          return;
        }
        controls.set("normal");
        void controls.start("animate");
      },
      stopAnimation: () => void controls.start("normal"),
    }));

    const checkVariants: Variants = {
      normal: {
        pathLength: 1,
        opacity: 1,
        transition: { duration: 0.3 * duration },
      },
      animate: {
        pathLength: [0, 1],
        opacity: [0, 1],
        transition: {
          pathLength: { duration: 0.4 * duration, ease: "easeInOut" },
          opacity: { duration: 0.4 * duration, ease: "easeInOut" },
        },
      },
    };

    return (
      <m.div style={{ ...WRAP_STYLE, color }}>
        <svg
          xmlns="http://www.w3.org/2000/svg"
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
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <m.path
            animate={controls}
            d="M16 11L18 13L22 9"
            initial="normal"
            style={{ transformOrigin: "center" }}
            variants={checkVariants}
          />
        </svg>
      </m.div>
    );
  },
);

export const UnitSpecAnimatedIcon = forwardRef<
  UnitSpecIconHandle,
  UnitSpecIconProps
>(function UnitSpecAnimatedIcon(
  {
    name,
    size = 19,
    color = "currentColor",
    strokeWidth = 1.8,
    duration = 1,
  },
  ref,
) {
  const innerProps: InnerIconProps = { size, color, strokeWidth, duration };

  return (
    <LazyMotion features={domMin} strict>
      {name === "house" ? <HouseIcon ref={ref} {...innerProps} /> : null}
      {name === "building-2" ? <Building2Icon ref={ref} {...innerProps} /> : null}
      {name === "door-open" ? <DoorOpenIcon ref={ref} {...innerProps} /> : null}
      {name === "droplet" ? <DropletIcon ref={ref} {...innerProps} /> : null}
      {name === "move-diagonal" ? <MoveDiagonalIcon ref={ref} {...innerProps} /> : null}
      {name === "layers" ? <LayersIcon ref={ref} {...innerProps} /> : null}
      {name === "users" ? <UsersIcon ref={ref} {...innerProps} /> : null}
      {name === "banknote" ? <BanknoteIcon ref={ref} {...innerProps} /> : null}
      {name === "calendar-days" ? <CalendarDaysIcon ref={ref} {...innerProps} /> : null}
      {name === "graduation-cap" ? <GraduationCapIcon ref={ref} {...innerProps} /> : null}
      {name === "user-check" ? <UserCheckIcon ref={ref} {...innerProps} /> : null}
    </LazyMotion>
  );
});
