// Adapted from React Bits (David Haz). See SquishSwitch.LICENSE.md.
'use client';

import React, {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import { squishTiming } from './SquishSwitch.types';
import './SquishSwitch.css';

export interface SquishSwitchProps {
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
  trackColor?: string;
  trackOnColor?: string;
  thumbColor?: string;
  thumbOnColor?: string;
  width?: number;
  height?: number;
  radius?: number;
  speed?: number;
  stretch?: number;
  hoverScale?: number;
  colorDuration?: number;
  ariaLabel?: string;
  className?: string;
  id?: string;
  testID?: string;
}

interface Grip {
  id: number;
  grab: number | null;
  moved: boolean;
  startX: number;
  onAtPress: boolean;
  slop: number;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const SWELL_SPRING = { stiffness: 520, damping: 34, mass: 0.6 };
const TAP_SLOP = { fine: 4, coarse: 8 };

/**
 * Motion's color interpolator requires concrete CSS colors (hex/rgb/hsl), not `var(--sk-...)`.
 * Resolve CSS custom properties against `document.documentElement` so theme tokens
 * (`Studently.color.*`, `Lister.color.*`) interpolate frame-for-frame on web.
 */
function resolveCssColor(raw: string | undefined, fallback: string): string {
  const input = (raw ?? '').trim();
  if (!input) return fallback;
  const match = /^var\(\s*(--[A-Za-z0-9_-]+)\s*(?:,\s*([^)]+))?\)$/.exec(input);
  if (!match) return input;
  const [, varName, inlineFallback] = match;
  if (typeof document !== 'undefined' && typeof getComputedStyle === 'function') {
    const computed = getComputedStyle(document.documentElement)
      .getPropertyValue(varName)
      .trim();
    if (computed) return computed;
  }
  return inlineFallback?.trim() || fallback;
}

const SquishSwitch: React.FC<SquishSwitchProps> = ({
  checked,
  defaultChecked = false,
  onChange,
  label = '',
  disabled = false,
  trackColor = '#D1D5DB',
  trackOnColor = '#EA3F4A',
  thumbColor = '#EA3F4A',
  thumbOnColor = '#F2F2F2',
  width = 56,
  height = 28,
  radius = 14,
  stretch = 64,
  hoverScale = 1.035,
  colorDuration = squishTiming.durationMs,
  ariaLabel,
  className = '',
  id,
  testID,
}) => {
  const reduce = useReducedMotion();
  const inset = Math.max(3, Math.round(height * 0.11));
  const thumb = height - inset * 2;
  const min = inset;
  const max = width - inset - thumb;
  const travel = Math.max(1, max - min);
  const trackRadius = Math.min(radius, height / 2);
  const thumbRadius = Math.max(2, trackRadius - inset);
  const peakStretch = 1 + (0.4 * clamp(stretch, 0, 100)) / 100;

  const isControlled = checked !== undefined;
  const [inner, setInner] = useState(defaultChecked);
  const on = isControlled ? checked : inner;
  const [dragging, setDragging] = useState(false);
  const trackRef = useRef<HTMLSpanElement>(null);
  const grip = useRef<Grip | null>(null);
  const onRef = useRef(on);
  onRef.current = on;
  const targetRef = useRef(on);
  const activeAnimRef = useRef<ReturnType<typeof animate> | null>(null);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipClick = useRef(false);
  const autoId = useId();
  const buttonId = id ?? autoId;

  // Single 0..1 progress MotionValue drives slide, squish, and colors in lockstep.
  const progress = useMotionValue(on ? 1 : 0);
  const swell = useSpring(1, SWELL_SPRING);
  useEffect(() => {
    if (reduce) swell.jump(1);
  }, [reduce, swell]);

  const x = useTransform(progress, [0, 1], [min, max]);
  const scaleX = useTransform([progress, swell], ([p, h]: number[]) => {
    const clamped = clamp(p, 0, 1);
    const stretchFactor = reduce
      ? 1
      : 1 + (peakStretch - 1) * Math.sin(Math.PI * clamped);
    return stretchFactor * h;
  });
  const scaleY = useTransform([progress, swell], ([p, h]: number[]) => {
    const clamped = clamp(p, 0, 1);
    const stretchFactor = reduce
      ? 1
      : 1 + (peakStretch - 1) * Math.sin(Math.PI * clamped);
    return h / stretchFactor;
  });
  const resolvedTrack = resolveCssColor(trackColor, '#D1D5DB');
  const resolvedTrackOn = resolveCssColor(trackOnColor, '#EA3F4A');
  const resolvedThumb = resolveCssColor(thumbColor, resolvedTrack);
  const resolvedThumbOn = resolveCssColor(thumbOnColor, '#F2F2F2');
  const trackBg = useTransform(progress, [0, 1], [resolvedTrack, resolvedTrackOn]);
  const thumbBg = useTransform(progress, [0, 1], [resolvedThumb, resolvedThumbOn]);

  const runTimingTo = (toBool: boolean, immediate: boolean) => {
    activeAnimRef.current?.stop();
    activeAnimRef.current = null;
    const target = toBool ? 1 : 0;
    if (immediate) {
      progress.jump(target);
      return;
    }
    const current = clamp(progress.get(), 0, 1);
    const dist = Math.abs(target - current);
    if (dist < 0.0005) {
      progress.jump(target);
      return;
    }
    const durationMs =
      dist >= 0.99
        ? colorDuration
        : Math.max(
            squishTiming.minReversalMs,
            Math.round(colorDuration * dist),
          );
    activeAnimRef.current = animate(progress, target, {
      duration: durationMs / 1000,
      ease: squishTiming.easing,
    });
  };

  const commit = (next: boolean) => {
    if (disabled || next === onRef.current) return;
    if (!isControlled) {
      onRef.current = next;
      setInner(next);
    }
    onChange?.(next);
  };

  useEffect(() => {
    if (settleTimerRef.current) {
      clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    if (reduce) {
      targetRef.current = on;
      runTimingTo(on, true);
      return;
    }
    // Never restart or snap if parent re-renders with the same value during or after animation.
    if (targetRef.current === on) return;
    targetRef.current = on;
    runTimingTo(on, false);
  }, [on, reduce, colorDuration]);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
      activeAnimRef.current?.stop();
    };
  }, []);

  const localX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const scale = rect.width / (el.offsetWidth || rect.width) || 1;
    return (clientX - rect.left) / scale;
  };
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (disabled || grip.current || e.button !== 0) return;
    e.stopPropagation();
    skipClick.current = false;
    grip.current = {
      id: e.pointerId,
      grab: null,
      moved: false,
      startX: e.clientX,
      onAtPress: onRef.current,
      slop: e.pointerType === 'touch' ? TAP_SLOP.coarse : TAP_SLOP.fine,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    setDragging(true);
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const g = grip.current;
    if (!g || g.id !== e.pointerId) return;
    const lx = localX(e.clientX);
    if (g.grab === null) {
      g.grab = lx - (min + clamp(progress.get(), 0, 1) * travel);
      return;
    }
    if (!g.moved && Math.abs(e.clientX - g.startX) > g.slop) {
      g.moved = true;
      activeAnimRef.current?.stop();
      activeAnimRef.current = null;
    }
    if (!g.moved) return;
    const nx = clamp(lx - g.grab, min, max);
    progress.set((nx - min) / travel);
  };
  const up = (
    e: { pointerId: number; currentTarget: HTMLButtonElement; stopPropagation?: () => void },
    cancelled: boolean,
  ) => {
    const g = grip.current;
    if (!g || g.id !== e.pointerId) return;
    e.stopPropagation?.();
    grip.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    skipClick.current = true;
    setDragging(false);

    if (!cancelled && !disabled) {
      const next = g.moved ? progress.get() > 0.5 : !onRef.current;
      if (next !== onRef.current) {
        commit(next);
        if (g.moved) {
          settleTimerRef.current = setTimeout(() => {
            settleTimerRef.current = null;
            runTimingTo(onRef.current, Boolean(reduce));
          }, 120);
        }
        return;
      }
    }
    if (g.moved) {
      runTimingTo(onRef.current, Boolean(reduce));
    }
  };
  const click = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (e.detail !== 0 && skipClick.current) {
      skipClick.current = false;
      return;
    }
    skipClick.current = false;
    if (!disabled) commit(!onRef.current);
  };

  return (
    <span className={`studently-squish-switch-root${className ? ` ${className}` : ''}`}>
      <button
        id={buttonId}
        type="button"
        role="switch"
        data-testid={testID}
        aria-checked={on}
        aria-disabled={disabled || undefined}
        aria-label={ariaLabel}
        className="studently-squish-switch"
        data-on={on ? '' : undefined}
        data-held={dragging ? '' : undefined}
        style={
          {
            '--ss-w': `${width}px`,
            '--ss-h': `${height}px`,
            '--ss-inset': `${inset}px`,
            '--ss-thumb': `${thumb}px`,
            '--ss-r': `${trackRadius}px`,
            '--ss-thumb-r': `${thumbRadius}px`,
            '--ss-track': trackColor,
            '--ss-track-on': trackOnColor,
            '--ss-thumb-color': resolvedThumb,
            '--ss-thumb-on': resolvedThumbOn,
          } as CSSProperties
        }
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => up(e, false)}
        onPointerCancel={(e) => up(e, true)}
        onPointerEnter={(e: PointerEvent<HTMLButtonElement>) => {
          if (e.pointerType === 'mouse' && !disabled) {
            swell.set(reduce ? 1 : hoverScale);
          }
        }}
        onPointerLeave={() => swell.set(1)}
        onKeyDown={(e: KeyboardEvent<HTMLButtonElement>) => {
          if (e.key === 'Escape' && grip.current) {
            up({ pointerId: grip.current.id, currentTarget: e.currentTarget }, true);
          }
        }}
        onClick={click}
      >
        <motion.span
          ref={trackRef}
          data-squish-track=""
          className="studently-squish-switch__track"
          style={{ backgroundColor: trackBg }}
        >
          <motion.span
            data-squish-thumb=""
            className="studently-squish-switch__thumb"
            aria-hidden="true"
            style={{ x, scaleX, scaleY, backgroundColor: thumbBg }}
          />
        </motion.span>
      </button>
      {label ? (
        <label htmlFor={buttonId} className="studently-squish-switch__label">
          {label}
        </label>
      ) : null}
    </span>
  );
};

export default SquishSwitch;
