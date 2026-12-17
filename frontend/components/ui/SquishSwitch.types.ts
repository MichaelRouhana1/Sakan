export type SquishSwitchProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
  colors?: Partial<SquishColors>;
  testID?: string;
};

export type SquishColors = {
  track: string;
  trackOn: string;
  thumb: string;
  thumbOn: string;
};

export const squishSize = { width: 56, height: 28 };
export const squishStretch = 64;
export const squishColors: SquishColors = {
  track: '#D1D5DB',
  trackOn: '#EA3F4A',
  thumb: '#EA3F4A',
  thumbOn: '#F2F2F2',
};

/**
 * Single shared timing source of truth for native (Reanimated UI thread) and web (Motion).
 * Slide, mid-flight squish (sin(pi * progress)), and track/thumb colors all derive from
 * one monotonic 0..1 progress curve so they start and land on the exact same frame with
 * zero overshoot, zero bounce-back, and zero end snap.
 */
export const squishTiming = {
  durationMs: 320,
  easing: [0.22, 1, 0.36, 1] as const,
  peakStretch: 1 + (0.4 * squishStretch) / 100,
  minReversalMs: 120,
} as const;
