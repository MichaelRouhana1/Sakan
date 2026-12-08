/**
 * Native (iOS / Android) implementation of the AnimateIcons / Lucide icons
 * from https://21st.dev/community/icons/animated.
 *
 * Uses native RNSVG Fabric/Paper props (`matrix: [a, b, c, d, tx, ty]`,
 * `strokeDashoffset`, `opacity`) via react-native-reanimated `useAnimatedProps`.
 * Note: JS shorthand props (`scale`, `scaleX`, `translateX`, etc.) are only
 * converted to `matrix` during React render and are ignored by native
 * `useAnimatedProps` updates, so all transforms here emit `matrix` directly.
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
  UnitSpecIconHandle,
  UnitSpecIconProps,
} from "./UnitSpecAnimatedIcons.types";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedRect = Animated.createAnimatedComponent(Rect);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedG = Animated.createAnimatedComponent(G);

const EASE_OUT_EXPO = Easing.bezier(0.16, 1, 0.3, 1);
const EASE_POP = Easing.bezier(0.34, 1.4, 0.64, 1);

/**
 * Column-major 2D affine matrix `[a, b, c, d, tx, ty]` expected by
 * RNSVGNode (`CGAffineTransformMake` on iOS, `PropHelper.toMatrixData` on Android)
 * for scaling `(sx, sy)` around pivot `(ox, oy)` followed by `(dx, dy)` translation.
 */
function svgMatrix(
  sx: number,
  sy: number,
  ox = 0,
  oy = 0,
  dx = 0,
  dy = 0,
): [number, number, number, number, number, number] {
  "worklet";
  return [sx, 0, 0, sy, dx + ox * (1 - sx), dy + oy * (1 - sy)];
}

/**
 * Column-major 2D affine matrix `[a, b, c, d, tx, ty]` for rotating `deg`
 * degrees around pivot `(ox, oy)` followed by `(dx, dy)` translation.
 */
function svgRotateMatrix(
  deg: number,
  ox = 12,
  oy = 12,
  dx = 0,
  dy = 0,
): [number, number, number, number, number, number] {
  "worklet";
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return [
    cos,
    sin,
    -sin,
    cos,
    dx + ox - cos * ox + sin * oy,
    dy + oy - sin * ox - cos * oy,
  ];
}

type NativeInnerProps = {
  size: number;
  color: string;
  strokeWidth: number;
  duration: number;
};

// 1. home (e613b847-be1a-45d3-a0fb-37683df68b4d, line-md / Material Line Icons)
const NativeHouseIcon = forwardRef<UnitSpecIconHandle, NativeInnerProps>(
  function NativeHouseIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const floorDash = useSharedValue(0);
    const wallsDash = useSharedValue(0);
    const roofDash = useSharedValue(0);
    const doorDash = useSharedValue(0);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        floorDash.value = 18;
        wallsDash.value = 16;
        roofDash.value = 28;
        doorDash.value = 26;

        floorDash.value = withTiming(0, {
          duration: 300 * duration,
          easing: Easing.linear,
        });
        wallsDash.value = withDelay(
          300 * duration,
          withTiming(0, { duration: 300 * duration, easing: Easing.linear }),
        );
        roofDash.value = withDelay(
          600 * duration,
          withTiming(0, { duration: 400 * duration, easing: Easing.linear }),
        );
        doorDash.value = withDelay(
          900 * duration,
          withTiming(0, { duration: 600 * duration, easing: Easing.linear }),
        );
      },
      stopAnimation: () => {
        floorDash.value = withTiming(0, { duration: 150 });
        wallsDash.value = withTiming(0, { duration: 150 });
        roofDash.value = withTiming(0, { duration: 150 });
        doorDash.value = withTiming(0, { duration: 150 });
      },
    }));

    const floorProps = useAnimatedProps(() => ({ strokeDashoffset: floorDash.value }));
    const wallsProps = useAnimatedProps(() => ({ strokeDashoffset: wallsDash.value }));
    const roofProps = useAnimatedProps(() => ({ strokeDashoffset: roofDash.value }));
    const doorProps = useAnimatedProps(() => ({ strokeDashoffset: doorDash.value }));

    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <AnimatedPath
          d="M4.5 21.5h15"
          strokeDasharray="18"
          animatedProps={floorProps}
        />
        <AnimatedPath
          d="M4.5 21.5v-13.5M19.5 21.5v-13.5"
          strokeDasharray="16"
          animatedProps={wallsProps}
        />
        <AnimatedPath
          d="M2 10l10 -8l10 8"
          strokeDasharray="28"
          animatedProps={roofProps}
        />
        <AnimatedPath
          d="M9.5 21.5v-9h5v9"
          strokeDasharray="26"
          animatedProps={doorProps}
        />
      </Svg>
    );
  },
);

// 2. building-2 (fd5a2f61-bb01-439e-b76f-f5a34f3e3c66)
const NativeBuilding2Icon = forwardRef<UnitSpecIconHandle, NativeInnerProps>(
  function NativeBuilding2Icon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const doorScaleX = useSharedValue(1);
    const w0ScaleX = useSharedValue(1);
    const w0Opacity = useSharedValue(1);
    const w1ScaleX = useSharedValue(1);
    const w1Opacity = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        doorScaleX.value = withSequence(
          withTiming(0.45, { duration: 250 * duration, easing: Easing.inOut(Easing.quad) }),
          withTiming(1, { duration: 250 * duration, easing: Easing.inOut(Easing.quad) }),
        );
        w0ScaleX.value = withDelay(
          100 * duration,
          withSequence(
            withTiming(0.3, { duration: 225 * duration, easing: Easing.inOut(Easing.quad) }),
            withTiming(1, { duration: 225 * duration, easing: Easing.inOut(Easing.quad) }),
          ),
        );
        w0Opacity.value = withDelay(
          100 * duration,
          withSequence(
            withTiming(0.35, { duration: 225 * duration }),
            withTiming(1, { duration: 225 * duration }),
          ),
        );
        w1ScaleX.value = withDelay(
          200 * duration,
          withSequence(
            withTiming(0.3, { duration: 225 * duration, easing: Easing.inOut(Easing.quad) }),
            withTiming(1, { duration: 225 * duration, easing: Easing.inOut(Easing.quad) }),
          ),
        );
        w1Opacity.value = withDelay(
          200 * duration,
          withSequence(
            withTiming(0.35, { duration: 225 * duration }),
            withTiming(1, { duration: 225 * duration }),
          ),
        );
      },
      stopAnimation: () => {
        doorScaleX.value = withTiming(1, { duration: 150 });
        w0ScaleX.value = withTiming(1, { duration: 150 });
        w0Opacity.value = withTiming(1, { duration: 150 });
        w1ScaleX.value = withTiming(1, { duration: 150 });
        w1Opacity.value = withTiming(1, { duration: 150 });
      },
    }));

    const doorProps = useAnimatedProps(
      () => ({
        matrix: svgMatrix(doorScaleX.value, 1, 10, 21),
      }) as Record<string, unknown>,
    );
    const w0Props = useAnimatedProps(
      () => ({
        matrix: svgMatrix(w0ScaleX.value, 1, 12, 12),
        opacity: w0Opacity.value,
      }) as Record<string, unknown>,
    );
    const w1Props = useAnimatedProps(
      () => ({
        matrix: svgMatrix(w1ScaleX.value, 1, 12, 8),
        opacity: w1Opacity.value,
      }) as Record<string, unknown>,
    );

    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <AnimatedPath d="M10 12h4" animatedProps={w0Props} />
        <AnimatedPath d="M10 8h4" animatedProps={w1Props} />
        <AnimatedPath d="M14 21v-3a2 2 0 0 0-4 0v3" animatedProps={doorProps} />
        <Path d="M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2" />
        <Path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" />
      </Svg>
    );
  },
);

// 3. door-open (a574540d-7a77-4bc9-90e3-7581e02bf2a8)
const NativeDoorOpenIcon = forwardRef<UnitSpecIconHandle, NativeInnerProps>(
  function NativeDoorOpenIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const doorScaleX = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        doorScaleX.value = 1;
        doorScaleX.value = withSequence(
          withTiming(0.35, { duration: 280 * duration, easing: Easing.inOut(Easing.quad) }),
          withTiming(1.05, { duration: 245 * duration, easing: Easing.inOut(Easing.quad) }),
          withTiming(1, { duration: 175 * duration, easing: Easing.inOut(Easing.quad) }),
        );
      },
      stopAnimation: () => {
        doorScaleX.value = withTiming(1, { duration: 150 });
      },
    }));

    const doorProps = useAnimatedProps(
      () => ({
        matrix: svgMatrix(doorScaleX.value, 1, 11, 12),
      }) as Record<string, unknown>,
    );

    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d="M11 20H2" />
        <AnimatedG animatedProps={doorProps}>
          <Path d="M11 4.562v16.157a1 1 0 0 0 1.242.97L19 20V5.562a2 2 0 0 0-1.515-1.94l-4-1A2 2 0 0 0 11 4.561z" />
          <Path d="M14 12h.01" />
        </AnimatedG>
        <Path d="M11 4H8a2 2 0 0 0-2 2v14" />
        <Path d="M22 20h-3" />
      </Svg>
    );
  },
);

// 4. droplet (d4754eeb-2f2f-4b9f-b879-f4bea783bb83, lucide-animated)
const NativeDropletIcon = forwardRef<UnitSpecIconHandle, NativeInnerProps>(
  function NativeDropletIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const dash = useSharedValue(0);
    const opacity = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        dash.value = -56;
        opacity.value = 0;
        dash.value = withDelay(
          200 * duration,
          withTiming(0, { duration: 600 * duration, easing: Easing.out(Easing.quad) }),
        );
        opacity.value = withDelay(
          200 * duration,
          withTiming(1, { duration: 600 * duration, easing: Easing.out(Easing.quad) }),
        );
      },
      stopAnimation: () => {
        dash.value = withTiming(0, { duration: 150 });
        opacity.value = withTiming(1, { duration: 150 });
      },
    }));

    const dropletProps = useAnimatedProps(() => ({
      strokeDashoffset: dash.value,
      opacity: opacity.value,
    }));

    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <AnimatedPath
          d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"
          strokeDasharray="56"
          animatedProps={dropletProps}
        />
      </Svg>
    );
  },
);

// 5. move-diagonal (5cd381d4-5fc9-4eba-9ae5-9f0fd80448f6)
const NativeMoveDiagonalIcon = forwardRef<UnitSpecIconHandle, NativeInnerProps>(
  function NativeMoveDiagonalIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const iconScale = useSharedValue(1);
    const offset = useSharedValue(0);
    const arrowOpacity = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        iconScale.value = withSequence(
          withTiming(1.05, { duration: 300 * duration, easing: Easing.inOut(Easing.quad) }),
          withTiming(1, { duration: 300 * duration, easing: Easing.inOut(Easing.quad) }),
        );
        offset.value = 1;
        offset.value = withSequence(
          withTiming(2.6, { duration: 300 * duration, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 300 * duration, easing: Easing.inOut(Easing.quad) }),
        );
        arrowOpacity.value = withSequence(
          withTiming(0.7, { duration: 300 * duration, easing: Easing.inOut(Easing.quad) }),
          withTiming(1, { duration: 300 * duration, easing: Easing.inOut(Easing.quad) }),
        );
      },
      stopAnimation: () => {
        iconScale.value = withTiming(1, { duration: 150 });
        offset.value = withTiming(0, { duration: 150 });
        arrowOpacity.value = withTiming(1, { duration: 150 });
      },
    }));

    const iconProps = useAnimatedProps(
      () => ({
        matrix: svgMatrix(iconScale.value, iconScale.value, 12, 12),
      }) as Record<string, unknown>,
    );
    const trProps = useAnimatedProps(
      () => ({
        matrix: svgMatrix(1, 1, 0, 0, offset.value, -offset.value),
        opacity: arrowOpacity.value,
      }) as Record<string, unknown>,
    );
    const blProps = useAnimatedProps(
      () => ({
        matrix: svgMatrix(1, 1, 0, 0, -offset.value, offset.value),
        opacity: arrowOpacity.value,
      }) as Record<string, unknown>,
    );

    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <AnimatedG animatedProps={iconProps}>
          <Path d="M19 5 5 19" />
          <AnimatedPath d="M13 5h6v6" animatedProps={trProps} />
          <AnimatedPath d="M11 19H5v-6" animatedProps={blProps} />
        </AnimatedG>
      </Svg>
    );
  },
);

// 6. layers (18b5625a-47c8-42cd-9215-97f51f2bf578)
const NativeLayersIcon = forwardRef<UnitSpecIconHandle, NativeInnerProps>(
  function NativeLayersIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const y0 = useSharedValue(0);
    const y1 = useSharedValue(0);
    const y2 = useSharedValue(0);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        const d = 220 * duration;
        y0.value = withSequence(
          withTiming(-1.6, { duration: d, easing: Easing.out(Easing.quad) }),
          withDelay(180 * duration, withTiming(0, { duration: d, easing: Easing.out(Easing.quad) })),
        );
        y1.value = withDelay(
          70 * duration,
          withSequence(
            withTiming(-4.0, { duration: d, easing: Easing.out(Easing.quad) }),
            withDelay(110 * duration, withTiming(0, { duration: d, easing: Easing.out(Easing.quad) })),
          ),
        );
        y2.value = withDelay(
          140 * duration,
          withSequence(
            withTiming(-6.4, { duration: d, easing: Easing.out(Easing.quad) }),
            withDelay(40 * duration, withTiming(0, { duration: d, easing: Easing.out(Easing.quad) })),
          ),
        );
      },
      stopAnimation: () => {
        y0.value = withTiming(0, { duration: 150 });
        y1.value = withTiming(0, { duration: 150 });
        y2.value = withTiming(0, { duration: 150 });
      },
    }));

    const p0 = useAnimatedProps(
      () => ({ matrix: svgMatrix(1, 1, 0, 0, 0, y0.value) }) as Record<string, unknown>,
    );
    const p1 = useAnimatedProps(
      () => ({ matrix: svgMatrix(1, 1, 0, 0, 0, y1.value) }) as Record<string, unknown>,
    );
    const p2 = useAnimatedProps(
      () => ({ matrix: svgMatrix(1, 1, 0, 0, 0, y2.value) }) as Record<string, unknown>,
    );

    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <AnimatedPath
          d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"
          animatedProps={p0}
        />
        <AnimatedPath
          d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"
          animatedProps={p1}
        />
        <AnimatedPath
          d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"
          animatedProps={p2}
        />
      </Svg>
    );
  },
);

// 7. users (46ec1c08-fb79-491f-a43b-7e4432b243a6)
const NativeUsersIcon = forwardRef<UnitSpecIconHandle, NativeInnerProps>(
  function NativeUsersIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const arcDash = useSharedValue(0);
    const arcOpacity = useSharedValue(1);
    const sideDash = useSharedValue(0);
    const sideOpacity = useSharedValue(0.8);
    const headScale = useSharedValue(1);
    const headOpacity = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        arcDash.value = 50;
        arcOpacity.value = 0.3;
        arcDash.value = withTiming(0, { duration: 700 * duration, easing: Easing.inOut(Easing.quad) });
        arcOpacity.value = withTiming(1, { duration: 700 * duration, easing: Easing.inOut(Easing.quad) });

        headScale.value = 0.6;
        headOpacity.value = 0;
        headScale.value = withSequence(
          withTiming(1.2, { duration: 360 * duration, easing: Easing.out(Easing.quad) }),
          withTiming(1, { duration: 240 * duration, easing: Easing.out(Easing.quad) }),
        );
        headOpacity.value = withTiming(1, { duration: 300 * duration });

        sideDash.value = 40;
        sideOpacity.value = 0.2;
        sideDash.value = withDelay(
          300 * duration,
          withTiming(0, { duration: 700 * duration, easing: Easing.inOut(Easing.quad) }),
        );
        sideOpacity.value = withDelay(
          300 * duration,
          withTiming(1, { duration: 700 * duration, easing: Easing.inOut(Easing.quad) }),
        );
      },
      stopAnimation: () => {
        arcDash.value = withTiming(0, { duration: 150 });
        arcOpacity.value = withTiming(1, { duration: 150 });
        sideDash.value = withTiming(0, { duration: 150 });
        sideOpacity.value = withTiming(0.8, { duration: 150 });
        headScale.value = withTiming(1, { duration: 150 });
        headOpacity.value = withTiming(1, { duration: 150 });
      },
    }));

    const arcProps = useAnimatedProps(() => ({
      strokeDashoffset: arcDash.value,
      opacity: arcOpacity.value,
    }));
    const sideProps = useAnimatedProps(() => ({
      strokeDashoffset: sideDash.value,
      opacity: sideOpacity.value,
    }));
    const headProps = useAnimatedProps(
      () => ({
        matrix: svgMatrix(headScale.value, headScale.value, 9, 7),
        opacity: headOpacity.value,
      }) as Record<string, unknown>,
    );

    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <AnimatedPath
          d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"
          strokeDasharray="50"
          animatedProps={arcProps}
        />
        <AnimatedPath
          d="M16 3.128a4 4 0 0 1 0 7.744"
          strokeDasharray="40"
          animatedProps={sideProps}
        />
        <AnimatedPath
          d="M22 21v-2a4 4 0 0 0-3-3.87"
          strokeDasharray="40"
          animatedProps={sideProps}
        />
        <AnimatedCircle cx={9} cy={7} r={4} animatedProps={headProps} />
      </Svg>
    );
  },
);

// 8. banknote (74bcfb81-e449-4a42-b97d-572a1cd13dce)
const NativeBanknoteIcon = forwardRef<UnitSpecIconHandle, NativeInnerProps>(
  function NativeBanknoteIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const rectDash = useSharedValue(0);
    const rectOpacity = useSharedValue(1);
    const coinScale = useSharedValue(1);
    const coinOpacity = useSharedValue(1);
    const dotsScale = useSharedValue(1);
    const dotsOpacity = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        rectDash.value = 64;
        rectOpacity.value = 0;
        rectDash.value = withTiming(0, { duration: 500 * duration, easing: EASE_OUT_EXPO });
        rectOpacity.value = withTiming(1, { duration: 300 * duration });

        coinScale.value = 0;
        coinOpacity.value = 0;
        coinScale.value = withDelay(
          450 * duration,
          withSequence(
            withTiming(1.18, { duration: 240 * duration, easing: EASE_POP }),
            withTiming(1, { duration: 160 * duration, easing: Easing.out(Easing.quad) }),
          ),
        );
        coinOpacity.value = withDelay(450 * duration, withTiming(1, { duration: 180 * duration }));

        dotsScale.value = 0;
        dotsOpacity.value = 0;
        dotsScale.value = withDelay(
          530 * duration,
          withSequence(
            withTiming(1.18, { duration: 240 * duration, easing: EASE_POP }),
            withTiming(1, { duration: 160 * duration, easing: Easing.out(Easing.quad) }),
          ),
        );
        dotsOpacity.value = withDelay(530 * duration, withTiming(1, { duration: 180 * duration }));
      },
      stopAnimation: () => {
        rectDash.value = withTiming(0, { duration: 150 });
        rectOpacity.value = withTiming(1, { duration: 150 });
        coinScale.value = withTiming(1, { duration: 150 });
        coinOpacity.value = withTiming(1, { duration: 150 });
        dotsScale.value = withTiming(1, { duration: 150 });
        dotsOpacity.value = withTiming(1, { duration: 150 });
      },
    }));

    const rectProps = useAnimatedProps(() => ({
      strokeDashoffset: rectDash.value,
      opacity: rectOpacity.value,
    }));
    const coinProps = useAnimatedProps(
      () => ({
        matrix: svgMatrix(coinScale.value, coinScale.value, 12, 12),
        opacity: coinOpacity.value,
      }) as Record<string, unknown>,
    );
    const dotsProps = useAnimatedProps(
      () => ({
        matrix: svgMatrix(dotsScale.value, dotsScale.value, 12, 12),
        opacity: dotsOpacity.value,
      }) as Record<string, unknown>,
    );

    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <AnimatedRect
          width={20}
          height={12}
          x={2}
          y={6}
          rx={2}
          strokeDasharray="64"
          animatedProps={rectProps}
        />
        <AnimatedCircle cx={12} cy={12} r={2} animatedProps={coinProps} />
        <AnimatedPath d="M6 12h.01M18 12h.01" animatedProps={dotsProps} />
      </Svg>
    );
  },
);

// 9. calendar-days (539a16af-3ce0-4213-be48-228b5cbf5b25)
const NativeCalendarDaysIcon = forwardRef<UnitSpecIconHandle, NativeInnerProps>(
  function NativeCalendarDaysIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const hangerDash = useSharedValue(0);
    const bodyDash = useSharedValue(0);
    const headerScaleX = useSharedValue(1);
    const headerOpacity = useSharedValue(1);
    const d0 = useSharedValue(1);
    const d1 = useSharedValue(1);
    const d2 = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        hangerDash.value = 6;
        hangerDash.value = withTiming(0, { duration: 300 * duration, easing: EASE_OUT_EXPO });
        bodyDash.value = 72;
        bodyDash.value = withTiming(0, { duration: 500 * duration, easing: EASE_OUT_EXPO });
        headerScaleX.value = 0;
        headerOpacity.value = 0;
        headerScaleX.value = withDelay(
          280 * duration,
          withTiming(1, { duration: 400 * duration, easing: EASE_OUT_EXPO }),
        );
        headerOpacity.value = withDelay(280 * duration, withTiming(1, { duration: 240 * duration }));

        [d0, d1, d2].forEach((dot, idx) => {
          dot.value = 0;
          dot.value = withDelay(
            (380 + idx * 90) * duration,
            withSequence(
              withTiming(1.25, { duration: 210 * duration, easing: EASE_POP }),
              withTiming(1, { duration: 140 * duration, easing: Easing.out(Easing.quad) }),
            ),
          );
        });
      },
      stopAnimation: () => {
        hangerDash.value = withTiming(0, { duration: 150 });
        bodyDash.value = withTiming(0, { duration: 150 });
        headerScaleX.value = withTiming(1, { duration: 150 });
        headerOpacity.value = withTiming(1, { duration: 150 });
        d0.value = withTiming(1, { duration: 150 });
        d1.value = withTiming(1, { duration: 150 });
        d2.value = withTiming(1, { duration: 150 });
      },
    }));

    const hangerProps = useAnimatedProps(() => ({ strokeDashoffset: hangerDash.value }));
    const bodyProps = useAnimatedProps(() => ({ strokeDashoffset: bodyDash.value }));
    const headerProps = useAnimatedProps(
      () => ({
        matrix: svgMatrix(headerScaleX.value, 1, 3, 10),
        opacity: headerOpacity.value,
      }) as Record<string, unknown>,
    );
    const col0Props = useAnimatedProps(
      () => ({
        matrix: svgMatrix(d0.value, d0.value, 8, 16),
        opacity: d0.value > 0.05 ? 1 : 0,
      }) as Record<string, unknown>,
    );
    const col1Props = useAnimatedProps(
      () => ({
        matrix: svgMatrix(d1.value, d1.value, 12, 16),
        opacity: d1.value > 0.05 ? 1 : 0,
      }) as Record<string, unknown>,
    );
    const col2Props = useAnimatedProps(
      () => ({
        matrix: svgMatrix(d2.value, d2.value, 16, 16),
        opacity: d2.value > 0.05 ? 1 : 0,
      }) as Record<string, unknown>,
    );

    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <AnimatedPath d="M8 2v4" strokeDasharray="6" animatedProps={hangerProps} />
        <AnimatedPath d="M16 2v4" strokeDasharray="6" animatedProps={hangerProps} />
        <AnimatedRect
          width={18}
          height={18}
          x={3}
          y={4}
          rx={2}
          strokeDasharray="72"
          animatedProps={bodyProps}
        />
        <AnimatedPath d="M3 10h18" animatedProps={headerProps} />
        <AnimatedPath d="M8 14h.01M8 18h.01" animatedProps={col0Props} />
        <AnimatedPath d="M12 14h.01M12 18h.01" animatedProps={col1Props} />
        <AnimatedPath d="M16 14h.01M16 18h.01" animatedProps={col2Props} />
      </Svg>
    );
  },
);

// 10. graduation-cap (019893b7-6832-448b-8af4-daee810bbb2d, lucide-animated)
const NativeGraduationCapIcon = forwardRef<UnitSpecIconHandle, NativeInnerProps>(
  function NativeGraduationCapIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const capY = useSharedValue(0);
    const capRot = useSharedValue(0);
    const tasselRot = useSharedValue(0);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        const ease = Easing.inOut(Easing.ease);
        capY.value = 0;
        capRot.value = 0;
        tasselRot.value = 0;

        capY.value = withSequence(
          withTiming(-2, { duration: 300 * duration, easing: ease }),
          withTiming(0, { duration: 300 * duration, easing: ease }),
        );
        capRot.value = withSequence(
          withTiming(-2, { duration: 200 * duration, easing: ease }),
          withTiming(2, { duration: 200 * duration, easing: ease }),
          withTiming(0, { duration: 200 * duration, easing: ease }),
        );
        tasselRot.value = withDelay(
          100 * duration,
          withSequence(
            withTiming(15, { duration: 200 * duration, easing: ease }),
            withTiming(-10, { duration: 200 * duration, easing: ease }),
            withTiming(5, { duration: 200 * duration, easing: ease }),
            withTiming(0, { duration: 200 * duration, easing: ease }),
          ),
        );
      },
      stopAnimation: () => {
        capY.value = withTiming(0, { duration: 150 });
        capRot.value = withTiming(0, { duration: 150 });
        tasselRot.value = withTiming(0, { duration: 150 });
      },
    }));

    const capProps = useAnimatedProps(
      () => ({
        matrix: svgRotateMatrix(capRot.value, 12, 12, 0, capY.value),
      }) as Record<string, unknown>,
    );
    const tasselProps = useAnimatedProps(
      () => ({
        matrix: svgRotateMatrix(tasselRot.value, 22, 10, 0, 0),
      }) as Record<string, unknown>,
    );

    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <AnimatedG animatedProps={capProps}>
          <Path d="M2 10l10-5 10 5-10 5z" />
          <Path d="M6 12v5c3 3 9 3 12 0v-5" />
          <AnimatedPath d="M22 10v6" animatedProps={tasselProps} />
        </AnimatedG>
      </Svg>
    );
  },
);

// 11. user-check (7ff9f02d-1928-4b56-86c2-9708ddecc953, lucide-animated)
const NativeUserCheckIcon = forwardRef<UnitSpecIconHandle, NativeInnerProps>(
  function NativeUserCheckIcon({ size, color, strokeWidth, duration }, ref) {
    const reduced = useReducedMotion();
    const checkDash = useSharedValue(0);
    const checkOp = useSharedValue(1);

    useImperativeHandle(ref, () => ({
      startAnimation: () => {
        if (reduced) return;
        const ease = Easing.inOut(Easing.ease);
        checkDash.value = 10;
        checkOp.value = 0;
        checkDash.value = withTiming(0, { duration: 400 * duration, easing: ease });
        checkOp.value = withTiming(1, { duration: 400 * duration, easing: ease });
      },
      stopAnimation: () => {
        checkDash.value = withTiming(0, { duration: 150 });
        checkOp.value = withTiming(1, { duration: 150 });
      },
    }));

    const checkProps = useAnimatedProps(() => ({
      strokeDashoffset: checkDash.value,
      opacity: checkOp.value,
    }));

    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <Circle cx={9} cy={7} r={4} />
        <AnimatedPath
          d="M16 11L18 13L22 9"
          strokeDasharray="10"
          animatedProps={checkProps}
        />
      </Svg>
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
    color = "#5E5A55",
    strokeWidth = 1.8,
    duration = 1,
  },
  ref,
) {
  const innerProps: NativeInnerProps = { size, color, strokeWidth, duration };

  return (
    <View
      style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {name === "house" ? <NativeHouseIcon ref={ref} {...innerProps} /> : null}
      {name === "building-2" ? <NativeBuilding2Icon ref={ref} {...innerProps} /> : null}
      {name === "door-open" ? <NativeDoorOpenIcon ref={ref} {...innerProps} /> : null}
      {name === "droplet" ? <NativeDropletIcon ref={ref} {...innerProps} /> : null}
      {name === "move-diagonal" ? <NativeMoveDiagonalIcon ref={ref} {...innerProps} /> : null}
      {name === "layers" ? <NativeLayersIcon ref={ref} {...innerProps} /> : null}
      {name === "users" ? <NativeUsersIcon ref={ref} {...innerProps} /> : null}
      {name === "banknote" ? <NativeBanknoteIcon ref={ref} {...innerProps} /> : null}
      {name === "calendar-days" ? <NativeCalendarDaysIcon ref={ref} {...innerProps} /> : null}
      {name === "graduation-cap" ? <NativeGraduationCapIcon ref={ref} {...innerProps} /> : null}
      {name === "user-check" ? <NativeUserCheckIcon ref={ref} {...innerProps} /> : null}
    </View>
  );
});
