// Minimal esbuild browser-test stub for react-native-reanimated (used by MobileSearchAutocomplete.web.tsx since d4c4ff6).
export const REANIMATED_STUB_SOURCE = `
import React, { useRef } from 'react';
import { View } from 'react-native-web';
const Animated = {
  View,
  createAnimatedComponent: (Comp) => Comp,
};
export default Animated;
export function useSharedValue(initial) {
  const ref = useRef(null);
  if (!ref.current) ref.current = { value: initial };
  return ref.current;
}
export function useAnimatedStyle(fn) {
  try { return fn ? fn() : {}; } catch { return {}; }
}
export function withTiming(toValue, _config, cb) {
  if (typeof cb === 'function') queueMicrotask(() => cb(true));
  return toValue;
}
export function withSpring(toValue, _config, cb) {
  if (typeof cb === 'function') queueMicrotask(() => cb(true));
  return toValue;
}
export function runOnJS(fn) { return fn; }
export function interpolate(value, input, output) {
  if (!input.length || !output.length) return value;
  if (value <= input[0]) return output[0];
  const last = input.length - 1;
  if (value >= input[last]) return output[last];
  for (let i = 0; i < last; i++) {
    if (value >= input[i] && value <= input[i + 1]) {
      const span = input[i + 1] - input[i] || 1;
      const t = (value - input[i]) / span;
      return output[i] + t * (output[i + 1] - output[i]);
    }
  }
  return output[last];
}
export function cancelAnimation() {}
export function interpolateColor(value, input, output) {
  if (!output.length) return '#000000';
  return value >= 0.5 ? output[output.length - 1] : output[0];
}
export const Extrapolation = { CLAMP: 'clamp', EXTEND: 'extend', IDENTITY: 'identity' };
export const Easing = {
  bezier: () => (t) => t,
  out: (fn) => fn,
  quad: (t) => t * t,
};
`;
