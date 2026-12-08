/**
 * Native (iOS / Android) implementation of the 21st.dev animated utility & amenity icons.
 * Uses native RNSVG Fabric/Paper props (`matrix: [a, b, c, d, tx, ty]`,
 * `strokeDashoffset`, `opacity`) via react-native-reanimated `useAnimatedProps`
 * so every icon animates smoothly on the native UI thread.
 */
import { forwardRef, useImperativeHandle } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import type {
  AmenityIconHandle,
  AmenityIconProps,
} from "./AmenityAnimatedIcons.types";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedRect = Animated.createAnimatedComponent(Rect);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedG = Animated.createAnimatedComponent(G);

const EASE_OUT_CUBIC = Easing.bezier(0.22, 1, 0.36, 1);
const EASE_POP = Easing.bezier(0.34, 1.4, 0.64, 1);

/**
 * Column-major 2D affine matrix `[a, b, c, d, tx, ty]` for RNSVGNode:
 * scale `(sx, sy)` + rotate `rotDeg` around pivot `(ox, oy)`, then translate `(dx, dy)`.
 */
function svgMatrix(
  sx: number,
  sy: number,
  rotDeg = 0,
  ox = 0,
  oy = 0,
  dx = 0,
  dy = 0,
): [number, number, number, number, number, number] {
  "worklet";
  const rad = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const a = cos * sx;
  const b = sin * sx;
  const c = -sin * sy;
  const d = cos * sy;
  const tx = dx + ox - (a * ox + c * oy);
  const ty = dy + oy - (b * ox + d * oy);
  return [a, b, c, d, tx, ty];
}

type InnerProps = {
  size: number;
  color: string;
  strokeWidth: number;
  duration: number;
};

// 1. zap (cb049b26-05eb-42c2-b76d-7508149db194)
const NativeZapIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function NativeZapIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const dash = useSharedValue(0);
    const opacity = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        dash.value = 64;
        opacity.value = 0;
        dash.value = withTiming(0, { duration: 600 * duration, easing: EASE_OUT_CUBIC });
        opacity.value = withTiming(1, { duration: 120 * duration });
      },
      stopAnimation: () => {
        dash.value = withTiming(0, { duration: 150 });
        opacity.value = withTiming(1, { duration: 150 });
      },
    }));

    const props = useAnimatedProps(() => ({ strokeDashoffset: dash.value, opacity: opacity.value }));

    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <AnimatedPath
          d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"
          strokeDasharray="64"
          animatedProps={props}
        />
      </Svg>
    );
  },
);

// 2. droplet (d4754eeb-2f2f-4b9f-b879-f4bea783bb83)
const NativeDropletIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function NativeDropletIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const dash = useSharedValue(0);
    const opacity = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        dash.value = -56;
        opacity.value = 0;
        dash.value = withDelay(150 * duration, withTiming(0, { duration: 600 * duration, easing: Easing.out(Easing.quad) }));
        opacity.value = withDelay(150 * duration, withTiming(1, { duration: 600 * duration, easing: Easing.out(Easing.quad) }));
      },
      stopAnimation: () => {
        dash.value = withTiming(0, { duration: 150 });
        opacity.value = withTiming(1, { duration: 150 });
      },
    }));

    const props = useAnimatedProps(() => ({ strokeDashoffset: dash.value, opacity: opacity.value }));

    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <AnimatedPath
          d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"
          strokeDasharray="56"
          animatedProps={props}
        />
      </Svg>
    );
  },
);

// 3. wifi (dbe07d9a-c711-4c12-8eab-7f71c1878348)
const NativeWifiIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function NativeWifiIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const op1 = useSharedValue(1);
    const op2 = useSharedValue(1);
    const op3 = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        const fade = 160 * duration;
        op1.value = withSequence(withTiming(0, { duration: fade }), withDelay(80 * duration, withTiming(1, { duration: 240 * duration })));
        op2.value = withSequence(withTiming(0, { duration: fade }), withDelay(180 * duration, withTiming(1, { duration: 240 * duration })));
        op3.value = withSequence(withTiming(0, { duration: fade }), withDelay(280 * duration, withTiming(1, { duration: 240 * duration })));
      },
      stopAnimation: () => {
        op1.value = withTiming(1, { duration: 140 });
        op2.value = withTiming(1, { duration: 140 });
        op3.value = withTiming(1, { duration: 140 });
      },
    }));

    const p1 = useAnimatedProps(() => ({ opacity: op1.value }));
    const p2 = useAnimatedProps(() => ({ opacity: op2.value }));
    const p3 = useAnimatedProps(() => ({ opacity: op3.value }));

    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M12 20h.01" />
        <AnimatedPath d="M8.5 16.429a5 5 0 0 1 7 0" animatedProps={p1} />
        <AnimatedPath d="M5 12.859a10 10 0 0 1 14 0" animatedProps={p2} />
        <AnimatedPath d="M2 8.82a15 15 0 0 1 20 0" animatedProps={p3} />
      </Svg>
    );
  },
);

// 4. arrow-up-down (e59a92eb-fba5-42a2-bfea-d70243ca04a6)
const NativeArrowUpDownIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function NativeArrowUpDownIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const shift = useSharedValue(0);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        shift.value = withSequence(
          withTiming(2.6, { duration: 300 * duration, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 300 * duration, easing: Easing.inOut(Easing.quad) }),
        );
      },
      stopAnimation: () => {
        shift.value = withTiming(0, { duration: 150 });
      },
    }));

    const downProps = useAnimatedProps(() => ({ matrix: svgMatrix(1, 1, 0, 0, 0, 0, shift.value) }) as Record<string, unknown>);
    const upProps = useAnimatedProps(() => ({ matrix: svgMatrix(1, 1, 0, 0, 0, 0, -shift.value) }) as Record<string, unknown>);

    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <AnimatedG animatedProps={downProps}>
          <Path d="m21 16-4 4-4-4" />
          <Path d="M17 20V4" />
        </AnimatedG>
        <AnimatedG animatedProps={upProps}>
          <Path d="m3 8 4-4 4 4" />
          <Path d="M7 4v16" />
        </AnimatedG>
      </Svg>
    );
  },
);

// 5. flame (f48453a2-8de3-4542-9993-077356afe82c)
const NativeFlameIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function NativeFlameIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const dash = useSharedValue(0);
    const opacity = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        dash.value = 60;
        opacity.value = 0;
        dash.value = withDelay(80 * duration, withTiming(0, { duration: 450 * duration, easing: EASE_OUT_CUBIC }));
        opacity.value = withDelay(80 * duration, withTiming(1, { duration: 120 * duration }));
      },
      stopAnimation: () => {
        dash.value = withTiming(0, { duration: 150 });
        opacity.value = withTiming(1, { duration: 150 });
      },
    }));

    const props = useAnimatedProps(() => ({ strokeDashoffset: dash.value, opacity: opacity.value }));

    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <AnimatedPath
          d="M8.9 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"
          strokeDasharray="60"
          animatedProps={props}
        />
      </Svg>
    );
  },
);

// 6. building-2 (fd5a2f61-bb01-439e-b76f-f5a34f3e3c66)
const NativeBuilding2Icon = forwardRef<AmenityIconHandle, InnerProps>(
  function NativeBuilding2Icon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const doorSX = useSharedValue(1);
    const w0SX = useSharedValue(1);
    const w1SX = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        doorSX.value = withSequence(
          withTiming(0.45, { duration: 250 * duration, easing: Easing.inOut(Easing.quad) }),
          withTiming(1, { duration: 250 * duration, easing: Easing.inOut(Easing.quad) }),
        );
        w0SX.value = withDelay(
          100 * duration,
          withSequence(withTiming(0.3, { duration: 225 * duration }), withTiming(1, { duration: 225 * duration })),
        );
        w1SX.value = withDelay(
          200 * duration,
          withSequence(withTiming(0.3, { duration: 225 * duration }), withTiming(1, { duration: 225 * duration })),
        );
      },
      stopAnimation: () => {
        doorSX.value = withTiming(1, { duration: 150 });
        w0SX.value = withTiming(1, { duration: 150 });
        w1SX.value = withTiming(1, { duration: 150 });
      },
    }));

    const doorProps = useAnimatedProps(() => ({ matrix: svgMatrix(doorSX.value, 1, 0, 10, 21) }) as Record<string, unknown>);
    const w0Props = useAnimatedProps(() => ({ matrix: svgMatrix(w0SX.value, 1, 0, 12, 12), opacity: w0SX.value < 0.5 ? 0.4 : 1 }) as Record<string, unknown>);
    const w1Props = useAnimatedProps(() => ({ matrix: svgMatrix(w1SX.value, 1, 0, 12, 8), opacity: w1SX.value < 0.5 ? 0.4 : 1 }) as Record<string, unknown>);

    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <AnimatedPath d="M10 12h4" animatedProps={w0Props} />
        <AnimatedPath d="M10 8h4" animatedProps={w1Props} />
        <AnimatedPath d="M14 21v-3a2 2 0 0 0-4 0v3" animatedProps={doorProps} />
        <Path d="M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2" />
        <Path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" />
      </Svg>
    );
  },
);

// 7. fan (fc8dffb0-0244-4638-8b86-2a85067430c3)
const NativeFanIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function NativeFanIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const rot = useSharedValue(0);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        rot.value = 0;
        rot.value = withTiming(360, { duration: 850 * duration, easing: EASE_OUT_CUBIC });
      },
      stopAnimation: () => {
        rot.value = withTiming(0, { duration: 150 });
      },
    }));

    const fanProps = useAnimatedProps(() => ({ matrix: svgMatrix(1, 1, rot.value, 12, 12) }) as Record<string, unknown>);

    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <AnimatedG animatedProps={fanProps}>
          <Path d="M10.827 16.379a6.082 6.082 0 0 1-8.618-7.002l5.412 1.45a6.082 6.082 0 0 1 7.002-8.618l-1.45 5.412a6.082 6.082 0 0 1 8.618 7.002l-5.412-1.45a6.082 6.082 0 0 1-7.002 8.618l1.45-5.412Z" />
          <Path d="M12 12v.01" />
        </AnimatedG>
      </Svg>
    );
  },
);

// 8. washing-machine (ed81134e-225b-4f70-946e-90ecce85ad15)
const NativeWashingMachineIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function NativeWashingMachineIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const shakeX = useSharedValue(0);
    const drumRot = useSharedValue(0);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        shakeX.value = withSequence(
          withTiming(0.6, { duration: 120 * duration }),
          withTiming(-0.6, { duration: 150 * duration }),
          withTiming(0.35, { duration: 150 * duration }),
          withTiming(-0.35, { duration: 150 * duration }),
          withTiming(0, { duration: 140 * duration }),
        );
        drumRot.value = 0;
        drumRot.value = withTiming(360, { duration: 850 * duration, easing: EASE_OUT_CUBIC });
      },
      stopAnimation: () => {
        shakeX.value = withTiming(0, { duration: 150 });
        drumRot.value = withTiming(0, { duration: 150 });
      },
    }));

    const bodyProps = useAnimatedProps(() => ({ matrix: svgMatrix(1, 1, 0, 0, 0, shakeX.value, 0) }) as Record<string, unknown>);
    const drumProps = useAnimatedProps(() => ({ matrix: svgMatrix(1, 1, drumRot.value, 12, 13) }) as Record<string, unknown>);

    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <AnimatedG animatedProps={bodyProps}>
          <Path d="M3 6h3" />
          <Path d="M17 6h.01" />
          <Rect height={20} rx={2} width={18} x={3} y={2} />
        </AnimatedG>
        <AnimatedG animatedProps={drumProps}>
          <Circle cx={12} cy={13} r={5} />
          <Path d="M12 18a2.5 2.5 0 0 0 0-5 2.5 2.5 0 0 1 0-5" />
        </AnimatedG>
      </Svg>
    );
  },
);

// 9. book-open (96cbc1b3-9323-4e20-b4ed-feae7a39e31c)
const NativeBookOpenIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function NativeBookOpenIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const rot = useSharedValue(0);
    const scale = useSharedValue(1);
    const spineDash = useSharedValue(0);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        spineDash.value = 16;
        spineDash.value = withTiming(0, { duration: 550 * duration, easing: Easing.inOut(Easing.quad) });
        scale.value = withSequence(
          withTiming(1.06, { duration: 260 * duration }),
          withTiming(0.97, { duration: 260 * duration }),
          withTiming(1, { duration: 260 * duration }),
        );
        rot.value = withSequence(
          withTiming(-3, { duration: 260 * duration }),
          withTiming(3, { duration: 260 * duration }),
          withTiming(0, { duration: 260 * duration }),
        );
      },
      stopAnimation: () => {
        spineDash.value = withTiming(0, { duration: 150 });
        scale.value = withTiming(1, { duration: 150 });
        rot.value = withTiming(0, { duration: 150 });
      },
    }));

    const bookProps = useAnimatedProps(() => ({ matrix: svgMatrix(scale.value, scale.value, rot.value, 12, 12) }) as Record<string, unknown>);
    const spineProps = useAnimatedProps(() => ({ strokeDashoffset: spineDash.value }));

    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <AnimatedG animatedProps={bookProps}>
          <AnimatedPath d="M12 7v14" strokeDasharray="16" animatedProps={spineProps} />
          <Path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" />
        </AnimatedG>
      </Svg>
    );
  },
);

// 10. box (ffbfed25-22aa-4156-ab7d-2813275522b6)
const NativeBoxIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function NativeBoxIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const dash = useSharedValue(0);
    const opacity = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        dash.value = 64;
        opacity.value = 0;
        dash.value = withTiming(0, { duration: 480 * duration, easing: EASE_OUT_CUBIC });
        opacity.value = withTiming(1, { duration: 120 * duration });
      },
      stopAnimation: () => {
        dash.value = withTiming(0, { duration: 150 });
        opacity.value = withTiming(1, { duration: 150 });
      },
    }));

    const props = useAnimatedProps(() => ({ strokeDashoffset: dash.value, opacity: opacity.value }));
    const innerDash = useAnimatedProps(() => ({ strokeDashoffset: dash.value * 0.4, opacity: opacity.value }));

    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <AnimatedPath
          d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"
          strokeDasharray="64"
          animatedProps={props}
        />
        <AnimatedPath d="m3.3 7 8.7 5 8.7-5" strokeDasharray="24" animatedProps={innerDash} />
        <AnimatedPath d="M12 22V12" strokeDasharray="12" animatedProps={innerDash} />
      </Svg>
    );
  },
);

// 11. utensils (1dc485d2-8d87-47dd-b8f9-b3fc5367038f)
const NativeUtensilsIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function NativeUtensilsIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const forkRot = useSharedValue(0);
    const knifeRot = useSharedValue(0);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        forkRot.value = withSequence(
          withTiming(-9, { duration: 320 * duration, easing: EASE_POP }),
          withTiming(2, { duration: 280 * duration, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 200 * duration }),
        );
        knifeRot.value = withDelay(
          80 * duration,
          withSequence(
            withTiming(9, { duration: 320 * duration, easing: EASE_POP }),
            withTiming(-2, { duration: 280 * duration, easing: Easing.inOut(Easing.quad) }),
            withTiming(0, { duration: 200 * duration }),
          ),
        );
      },
      stopAnimation: () => {
        forkRot.value = withTiming(0, { duration: 150 });
        knifeRot.value = withTiming(0, { duration: 150 });
      },
    }));

    const forkProps = useAnimatedProps(() => ({ matrix: svgMatrix(1, 1, forkRot.value, 7, 22) }) as Record<string, unknown>);
    const knifeProps = useAnimatedProps(() => ({ matrix: svgMatrix(1, 1, knifeRot.value, 19, 22) }) as Record<string, unknown>);

    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <AnimatedG animatedProps={forkProps}>
          <Path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
          <Path d="M7 2v20" />
        </AnimatedG>
        <AnimatedPath d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" animatedProps={knifeProps} />
      </Svg>
    );
  },
);

// 12. sun (bdb7c952-e4fa-4aa3-a062-1e6bdb60087b)
const NativeSunIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function NativeSunIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const r0 = useSharedValue(1);
    const r1 = useSharedValue(1);
    const r2 = useSharedValue(1);
    const r3 = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        [r0, r1, r2, r3].forEach((ray, i) => {
          ray.value = 0;
          ray.value = withDelay((60 + i * 110) * duration, withTiming(1, { duration: 260 * duration }));
        });
      },
      stopAnimation: () => {
        r0.value = withTiming(1, { duration: 140 });
        r1.value = withTiming(1, { duration: 140 });
        r2.value = withTiming(1, { duration: 140 });
        r3.value = withTiming(1, { duration: 140 });
      },
    }));

    const p0 = useAnimatedProps(() => ({ opacity: r0.value }));
    const p1 = useAnimatedProps(() => ({ opacity: r1.value }));
    const p2 = useAnimatedProps(() => ({ opacity: r2.value }));
    const p3 = useAnimatedProps(() => ({ opacity: r3.value }));

    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <Circle cx={12} cy={12} r={4} />
        <AnimatedPath d="M12 2v2M12 20v2" animatedProps={p0} />
        <AnimatedPath d="m19.07 4.93-1.41 1.41m-11.32 11.32-1.41 1.41" animatedProps={p1} />
        <AnimatedPath d="M20 12h2M2 12h2" animatedProps={p2} />
        <AnimatedPath d="m17.66 17.66 1.41 1.41M4.93 4.93l1.41 1.41" animatedProps={p3} />
      </Svg>
    );
  },
);

// 13. car (ea12c957-be62-4f56-8eaa-d244d8a94911)
const NativeCarIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function NativeCarIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const bodyY = useSharedValue(0);
    const bodyRot = useSharedValue(0);
    const wheelY = useSharedValue(0);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        bodyY.value = withSequence(
          withTiming(-0.6, { duration: 170 * duration }),
          withTiming(0.25, { duration: 170 * duration }),
          withTiming(-0.45, { duration: 170 * duration }),
          withTiming(0, { duration: 220 * duration }),
        );
        bodyRot.value = withSequence(
          withTiming(-2.2, { duration: 180 * duration }),
          withTiming(1.4, { duration: 180 * duration }),
          withTiming(-1.4, { duration: 180 * duration }),
          withTiming(0, { duration: 200 * duration }),
        );
        wheelY.value = withSequence(
          withTiming(-0.35, { duration: 160 * duration }),
          withTiming(0.15, { duration: 160 * duration }),
          withTiming(-0.25, { duration: 160 * duration }),
          withTiming(0, { duration: 200 * duration }),
        );
      },
      stopAnimation: () => {
        bodyY.value = withTiming(0, { duration: 140 });
        bodyRot.value = withTiming(0, { duration: 140 });
        wheelY.value = withTiming(0, { duration: 140 });
      },
    }));

    const bodyProps = useAnimatedProps(() => ({ matrix: svgMatrix(1, 1, bodyRot.value, 12, 19, 0, bodyY.value) }) as Record<string, unknown>);
    const wheelProps = useAnimatedProps(() => ({ matrix: svgMatrix(1, 1, 0, 0, 0, 0, wheelY.value) }) as Record<string, unknown>);

    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <AnimatedG animatedProps={bodyProps}>
          <Path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" />
          <Path d="M9 17h6" />
        </AnimatedG>
        <AnimatedCircle cx={7} cy={17} r={2} animatedProps={wheelProps} />
        <AnimatedCircle cx={17} cy={17} r={2} animatedProps={wheelProps} />
      </Svg>
    );
  },
);

// 14. thermometer (62b5d985-6576-4a26-ba51-c94607116c49)
const NativeThermometerIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function NativeThermometerIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const rot = useSharedValue(0);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        rot.value = withSequence(
          withTiming(-6, { duration: 85 * duration }),
          withTiming(6, { duration: 90 * duration }),
          withTiming(-6, { duration: 90 * duration }),
          withTiming(6, { duration: 90 * duration }),
          withTiming(0, { duration: 85 * duration }),
        );
      },
      stopAnimation: () => {
        rot.value = withTiming(0, { duration: 140 });
      },
    }));

    const props = useAnimatedProps(() => ({ matrix: svgMatrix(1, 1, rot.value, 12, 12) }) as Record<string, unknown>);

    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <AnimatedPath d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z" animatedProps={props} />
      </Svg>
    );
  },
);

// 15. shield-check (e89867b0-152c-4c81-898e-341a36d14ce1)
const NativeShieldCheckIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function NativeShieldCheckIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const dash = useSharedValue(0);
    const scale = useSharedValue(1);
    const opacity = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        dash.value = 12;
        scale.value = 0.5;
        opacity.value = 0;
        dash.value = withTiming(0, { duration: 420 * duration, easing: EASE_OUT_CUBIC });
        scale.value = withTiming(1, { duration: 420 * duration, easing: EASE_OUT_CUBIC });
        opacity.value = withTiming(1, { duration: 120 * duration });
      },
      stopAnimation: () => {
        dash.value = withTiming(0, { duration: 140 });
        scale.value = withTiming(1, { duration: 140 });
        opacity.value = withTiming(1, { duration: 140 });
      },
    }));

    const checkProps = useAnimatedProps(
      () => ({
        strokeDashoffset: dash.value,
        matrix: svgMatrix(scale.value, scale.value, 0, 12, 12),
        opacity: opacity.value,
      }) as Record<string, unknown>,
    );

    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
        <AnimatedPath d="m9 12 2 2 4-4" strokeDasharray="12" animatedProps={checkProps} />
      </Svg>
    );
  },
);

// 16. dumbbell (31f71d2b-bb7a-4f89-9267-6df35307dde4)
const NativeDumbbellIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function NativeDumbbellIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const rot = useSharedValue(0);
    const scale = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        const step = 200 * duration;
        rot.value = withSequence(
          withTiming(-16, { duration: step }),
          withTiming(0, { duration: step }),
          withTiming(-16, { duration: step }),
          withTiming(0, { duration: step }),
        );
        scale.value = withSequence(
          withTiming(0.92, { duration: step }),
          withTiming(1, { duration: step }),
          withTiming(0.92, { duration: step }),
          withTiming(1, { duration: step }),
        );
      },
      stopAnimation: () => {
        rot.value = withTiming(0, { duration: 140 });
        scale.value = withTiming(1, { duration: 140 });
      },
    }));

    const props = useAnimatedProps(() => ({ matrix: svgMatrix(scale.value, scale.value, rot.value, 12, 12) }) as Record<string, unknown>);

    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <AnimatedG animatedProps={props}>
          <Path d="M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z" />
          <Path d="m2.5 21.5 1.4-1.4" />
          <Path d="m20.1 3.9 1.4-1.4" />
          <Path d="M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z" />
          <Path d="m9.6 14.4 4.8-4.8" />
        </AnimatedG>
      </Svg>
    );
  },
);

// 17. tv (ab2317a6-e0c3-4eb8-a19c-0acfc887cb9b)
const NativeTvIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function NativeTvIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const antRot = useSharedValue(0);
    const screenOp = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        antRot.value = withSequence(
          withTiming(-7, { duration: 150 * duration }),
          withTiming(5.5, { duration: 160 * duration }),
          withTiming(-3.4, { duration: 160 * duration }),
          withTiming(1.8, { duration: 150 * duration }),
          withTiming(0, { duration: 180 * duration }),
        );
        screenOp.value = withSequence(
          withTiming(0.32, { duration: 80 * duration }),
          withTiming(1, { duration: 80 * duration }),
          withTiming(0.44, { duration: 100 * duration }),
          withTiming(1, { duration: 120 * duration }),
          withTiming(0.76, { duration: 140 * duration }),
          withTiming(1, { duration: 240 * duration }),
        );
      },
      stopAnimation: () => {
        antRot.value = withTiming(0, { duration: 140 });
        screenOp.value = withTiming(1, { duration: 140 });
      },
    }));

    const antProps = useAnimatedProps(() => ({ matrix: svgMatrix(1, 1, antRot.value, 12, 7) }) as Record<string, unknown>);
    const screenProps = useAnimatedProps(() => ({ opacity: screenOp.value }));

    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <AnimatedPath d="m17 2-5 5-5-5" animatedProps={antProps} />
        <AnimatedRect width={20} height={15} x={2} y={7} rx={2} animatedProps={screenProps} />
      </Svg>
    );
  },
);

// 18. circle-check (6c5f79b5-5905-427e-b052-3436ee91b348)
const NativeCircleCheckIcon = forwardRef<AmenityIconHandle, InnerProps>(
  function NativeCircleCheckIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const dash = useSharedValue(0);
    const opacity = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        dash.value = 12;
        opacity.value = 0;
        dash.value = withTiming(0, { duration: 420 * duration, easing: EASE_OUT_CUBIC });
        opacity.value = withTiming(1, { duration: 120 * duration });
      },
      stopAnimation: () => {
        dash.value = withTiming(0, { duration: 140 });
        opacity.value = withTiming(1, { duration: 140 });
      },
    }));

    const checkProps = useAnimatedProps(() => ({ strokeDashoffset: dash.value, opacity: opacity.value }));

    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        <Circle cx={12} cy={12} r={10} />
        <AnimatedPath d="m9 12 2 2 4-4" strokeDasharray="12" animatedProps={checkProps} />
      </Svg>
    );
  },
);

export const AmenityAnimatedIcon = forwardRef<AmenityIconHandle, AmenityIconProps>(
  function AmenityAnimatedIcon(
    { name, size = 19, color = "#1A1A1A", strokeWidth = 1.8, duration = 1 },
    ref,
  ) {
    const props: InnerProps = { size, color, strokeWidth, duration };
    return (
      <View
        style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {name === "zap" ? <NativeZapIcon ref={ref} {...props} /> : null}
        {name === "droplet" ? <NativeDropletIcon ref={ref} {...props} /> : null}
        {name === "wifi" ? <NativeWifiIcon ref={ref} {...props} /> : null}
        {name === "arrow-up-down" ? <NativeArrowUpDownIcon ref={ref} {...props} /> : null}
        {name === "flame" ? <NativeFlameIcon ref={ref} {...props} /> : null}
        {name === "building-2" ? <NativeBuilding2Icon ref={ref} {...props} /> : null}
        {name === "fan" ? <NativeFanIcon ref={ref} {...props} /> : null}
        {name === "washing-machine" ? <NativeWashingMachineIcon ref={ref} {...props} /> : null}
        {name === "book-open" ? <NativeBookOpenIcon ref={ref} {...props} /> : null}
        {name === "box" ? <NativeBoxIcon ref={ref} {...props} /> : null}
        {name === "utensils" ? <NativeUtensilsIcon ref={ref} {...props} /> : null}
        {name === "sun" ? <NativeSunIcon ref={ref} {...props} /> : null}
        {name === "car" ? <NativeCarIcon ref={ref} {...props} /> : null}
        {name === "thermometer" ? <NativeThermometerIcon ref={ref} {...props} /> : null}
        {name === "shield-check" ? <NativeShieldCheckIcon ref={ref} {...props} /> : null}
        {name === "dumbbell" ? <NativeDumbbellIcon ref={ref} {...props} /> : null}
        {name === "tv" ? <NativeTvIcon ref={ref} {...props} /> : null}
        {name === "circle-check" ? <NativeCircleCheckIcon ref={ref} {...props} /> : null}
      </View>
    );
  },
);
