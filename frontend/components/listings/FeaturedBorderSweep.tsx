import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useReducedMotion } from "@/lib/useReducedMotion";

const AnimatedRect = Animated.createAnimatedComponent(Rect);

type Props = {
  active: boolean;
  borderRadius?: number;
};

/**
 * Native one-time gold light sweep along the 1.5px card border on first appearance.
 * Turns off completely when reduced motion is enabled.
 */
export function FeaturedBorderSweep({ active, borderRadius = 16 }: Props) {
  const reduceMotion = useReducedMotion();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [visible, setVisible] = useState(false);
  const sweptRef = useRef(false);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active || reduceMotion || sweptRef.current) return;
    if (size.width <= 0 || size.height <= 0) return;

    sweptRef.current = true;
    setVisible(true);
    progress.setValue(0);

    const anim = Animated.sequence([
      Animated.delay(140),
      Animated.timing(progress, {
        toValue: 1,
        duration: 1150,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]);
    anim.start(({ finished }) => {
      if (finished) setVisible(false);
    });
    return () => anim.stop();
  }, [active, reduceMotion, size.width, size.height, progress]);

  if (!active || reduceMotion) return null;

  const w = size.width;
  const h = size.height;
  const inset = 0.75;
  const rw = Math.max(0, w - inset * 2);
  const rh = Math.max(0, h - inset * 2);
  const r = Math.min(borderRadius - inset, rw / 2, rh / 2);
  const perimeter =
    rw > 0 && rh > 0 ? 2 * (rw + rh - 4 * r) + 2 * Math.PI * r : 0;
  const glintLength = Math.max(48, Math.min(120, perimeter * 0.22));

  const dashOffset = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [glintLength, -(perimeter + glintLength * 0.25)],
  });
  const opacity = progress.interpolate({
    inputRange: [0, 0.12, 0.82, 1],
    outputRange: [0, 0.95, 0.9, 0],
  });

  return (
    <View
      pointerEvents="none"
      onLayout={(e) => {
        const nextW = Math.round(e.nativeEvent.layout.width);
        const nextH = Math.round(e.nativeEvent.layout.height);
        if (nextW > 0 && nextH > 0 && (nextW !== size.width || nextH !== size.height)) {
          setSize({ width: nextW, height: nextH });
        }
      }}
      style={styles.overlay}
    >
      {visible && perimeter > 0 ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>
          <Svg width={w} height={h}>
            <Defs>
              <LinearGradient id="skFeaturedSweep" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor="#F5B400" stopOpacity="0.4" />
                <Stop offset="50%" stopColor="#FFF6C4" stopOpacity="1" />
                <Stop offset="100%" stopColor="#F5B400" stopOpacity="0.4" />
              </LinearGradient>
            </Defs>
            <AnimatedRect
              x={inset}
              y={inset}
              width={rw}
              height={rh}
              rx={r}
              ry={r}
              fill="none"
              stroke="url(#skFeaturedSweep)"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeDasharray={`${glintLength} ${perimeter + glintLength}`}
              strokeDashoffset={dashOffset}
            />
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    top: -1.5,
    right: -1.5,
    bottom: -1.5,
    left: -1.5,
    zIndex: 20,
  },
});
