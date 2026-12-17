// Native Reanimated UI-thread SquishSwitch. See SquishSwitch.LICENSE.md.
import { useEffect, useRef } from 'react';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useReducedMotion } from '@/lib/useReducedMotion';
import {
  squishColors,
  squishSize,
  squishTiming,
  type SquishSwitchProps,
} from './SquishSwitch.types';

const inset = 3;
const thumb = squishSize.height - inset * 2;
const travel = squishSize.width - inset * 2 - thumb;
const peakStretch = squishTiming.peakStretch;
const SQUISH_EASING = Easing.bezier(
  squishTiming.easing[0],
  squishTiming.easing[1],
  squishTiming.easing[2],
  squishTiming.easing[3],
);

export function SquishSwitch(props: SquishSwitchProps) {
  const {
    value,
    disabled = false,
    onValueChange,
    accessibilityLabel,
    testID,
  } = props;
  const trackColor = props.colors?.track ?? squishColors.track;
  const trackOnColor = props.colors?.trackOn ?? squishColors.trackOn;
  const thumbColor = props.colors?.thumb ?? squishColors.thumb;
  const thumbOnColor = props.colors?.thumbOn ?? squishColors.thumbOn;

  const reduced = useReducedMotion();
  const progress = useSharedValue(value ? 1 : 0);
  const targetRef = useRef(value);
  const originRef = useRef(value ? 1 : 0);
  const draggedRef = useRef(false);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ value, disabled, onValueChange, reduced });
  latest.current = { value, disabled, onValueChange, reduced };

  const animateTo = (toBool: boolean, immediate: boolean) => {
    const to = toBool ? 1 : 0;
    if (immediate) {
      cancelAnimation(progress);
      progress.value = to;
      return;
    }
    const current = Math.max(0, Math.min(1, progress.value));
    const dist = Math.abs(to - current);
    if (dist < 0.0005) {
      progress.value = to;
      return;
    }
    const duration =
      dist >= 0.99
        ? squishTiming.durationMs
        : Math.max(
            squishTiming.minReversalMs,
            Math.round(squishTiming.durationMs * dist),
          );
    progress.value = withTiming(to, {
      duration,
      easing: SQUISH_EASING,
    });
  };

  useEffect(() => {
    if (settleTimerRef.current) {
      clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    if (reduced) {
      targetRef.current = value;
      animateTo(value, true);
      return;
    }
    // Ignore parent re-renders where `value` did not change (e.g. optimistic update
    // followed by server confirmation or sibling switch toggles) so the running
    // animation never cancels, restarts, or snaps.
    if (targetRef.current === value) {
      return;
    }
    targetRef.current = value;
    animateTo(value, false);
  }, [value, reduced]);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current) {
        clearTimeout(settleTimerRef.current);
      }
      cancelAnimation(progress);
    };
  }, [progress]);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, gesture) =>
        !latest.current.disabled &&
        Math.abs(gesture.dx) > 4 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderGrant: () => {
        if (settleTimerRef.current) {
          clearTimeout(settleTimerRef.current);
          settleTimerRef.current = null;
        }
        draggedRef.current = true;
        cancelAnimation(progress);
        originRef.current = Math.max(0, Math.min(1, progress.value));
      },
      onPanResponderMove: (_, gesture) => {
        const next = Math.max(
          0,
          Math.min(1, originRef.current + gesture.dx / travel),
        );
        progress.value = next;
      },
      onPanResponderRelease: () => {
        const current = Math.max(0, Math.min(1, progress.value));
        const next = current > 0.5;
        if (!latest.current.disabled && next !== latest.current.value) {
          latest.current.onValueChange(next);
          // Do not bounce back to the stale `value` while React commits `next`.
          // If the parent ignores the change (e.g. offline), settle cleanly after 120ms.
          settleTimerRef.current = setTimeout(() => {
            settleTimerRef.current = null;
            animateTo(latest.current.value, latest.current.reduced);
          }, 120);
        } else {
          animateTo(latest.current.value, latest.current.reduced);
        }
      },
      onPanResponderTerminate: () => {
        animateTo(latest.current.value, latest.current.reduced);
      },
    }),
  ).current;

  const trackStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, progress.value));
    return {
      backgroundColor: interpolateColor(p, [0, 1], [trackColor, trackOnColor]),
    };
  }, [trackColor, trackOnColor]);

  const thumbStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, progress.value));
    const sx = reduced ? 1 : 1 + (peakStretch - 1) * Math.sin(Math.PI * p);
    return {
      backgroundColor: interpolateColor(p, [0, 1], [thumbColor, thumbOnColor]),
      transform: [
        { translateX: inset + p * travel },
        { scaleX: sx },
        { scaleY: 1 / sx },
      ],
    };
  }, [thumbColor, thumbOnColor, reduced]);

  return (
    <View {...pan.panHandlers} style={styles.control} collapsable={false}>
      <Pressable
        testID={testID}
        accessibilityRole="switch"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ checked: value, disabled }}
        disabled={disabled}
        hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
        onPressIn={() => {
          draggedRef.current = false;
        }}
        onPress={() => {
          if (!draggedRef.current && !disabled) {
            onValueChange(!value);
          }
        }}
        style={[StyleSheet.absoluteFill, disabled && styles.disabled]}
      >
        <Animated.View pointerEvents="none" style={[styles.track, trackStyle]} />
        <Animated.View pointerEvents="none" style={[styles.thumb, thumbStyle]} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  control: { width: squishSize.width, height: 44 },
  disabled: { opacity: 0.5 },
  track: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 8,
    height: squishSize.height,
    borderRadius: squishSize.height / 2,
  },
  thumb: {
    position: 'absolute',
    top: inset + 8,
    left: 0,
    width: thumb,
    height: thumb,
    borderRadius: thumb / 2,
  },
});
