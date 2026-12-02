import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import {
  PhotoDragScrollContext,
  usePhotoDragScrollController,
} from '@/components/listings/photoDragScroll';
import { Lister } from '@/constants/listerTheme';
import type { Screen } from '@/features/listings/create/v2/model';
import { useReducedMotion } from '@/lib/useReducedMotion';

type Props = {
  screen: Screen;
  unitId?: string;
  scrollRef?: RefObject<ScrollView | null>;
  onScrolledChange?: (scrolled: boolean) => void;
  onInnerWidthChange?: (width: number) => void;
  scrollCueTarget?: RefObject<View | null>;
  children: ReactNode;
};

export function CreationWizardStage({ screen, unitId, scrollRef, onScrolledChange, onInnerWidthChange, scrollCueTarget, children }: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const s = resolveStyles(base_s);

  const reduced = useReducedMotion();
  const contentRef = useRef<View>(null);
  const dragScroll = usePhotoDragScrollController(scrollRef);
  const scrolledRef = useRef(false);
  const innerWidthRef = useRef(0);
  const viewportHeight = useRef(0);
  const cueKey = scrollCueTarget ? unitId ?? screen : null;
  const cue = useRef<{ y: number | null; offset: number }>({ y: null, offset: 0 });
  const [visibleCue, setVisibleCue] = useState<string | null>(null);
  const checkCue = useCallback(() => {
    const { y, offset } = cue.current;
    if (!cueKey || y === null || !viewportHeight.current) return;
    setVisibleCue(y + designSize(40) > offset + viewportHeight.current ? cueKey : null);
  }, [cueKey, designSize]);
  const measureCue = useCallback(() => {
    const target = scrollCueTarget?.current;
    const content = contentRef.current;
    const currentCue = cue.current;
    if (!target || !content) return;
    target.measureLayout(content, (_x, y) => {
      if (cue.current !== currentCue || target !== scrollCueTarget?.current) return;
      currentCue.y = y;
      checkCue();
    });
  }, [checkCue, contentRef, scrollCueTarget]);

  useLayoutEffect(() => {
    cue.current = { y: null, offset: 0 };
    setVisibleCue(null);
  }, [cueKey]);
  useEffect(() => {
    if (!cueKey) return;
    const frame = requestAnimationFrame(measureCue);
    return () => cancelAnimationFrame(frame);
  }, [cueKey, measureCue]);
  useEffect(() => {
    if (scrolledRef.current) {
      scrolledRef.current = false;
      onScrolledChange?.(false);
    }
  }, [screen, unitId, onScrolledChange]);

  const scrollCue = cueKey && visibleCue === cueKey ? (
    <ScrollDownCue reduced={reduced} onPress={() => {
      if (cue.current.y === null) return;
      if (Platform.OS === 'web') {
        const target = scrollCueTarget?.current as unknown as HTMLElement | null;
        target?.focus({ preventScroll: true });
      }
      dragScroll.scrollRef.current?.scrollTo({ y: Math.max(0, cue.current.y - designSize(12)), animated: !reduced });
    }} />
  ) : undefined;

  return <View style={s.stage} onLayout={e => {
    const { height } = e.nativeEvent.layout;
    viewportHeight.current = height;
    dragScroll.measureViewport();
    measureCue();
  }} testID="wizard-stage">
    <PhotoDragScrollContext.Provider value={dragScroll.api}>
      <ScrollView
        ref={dragScroll.scrollRef}
        style={s.scroll}
        contentContainerStyle={s.scrollContent}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        onContentSizeChange={(width, height) => {
          dragScroll.onContentSizeChange(width, height);
          measureCue();
        }}
        onScroll={(event) => {
          dragScroll.onScroll(event);
          const offset = event.nativeEvent.contentOffset.y;
          if (cueKey) {
            cue.current.offset = offset;
            checkCue();
          }
          const nextScrolled = offset > 4;
          if (nextScrolled !== scrolledRef.current) {
            scrolledRef.current = nextScrolled;
            onScrolledChange?.(nextScrolled);
          }
        }}
        scrollEventThrottle={16}
      >
        <View
          ref={contentRef}
          collapsable={false}
          onLayout={(event) => {
            const nextWidth = event.nativeEvent.layout.width;
            if (nextWidth > 0 && Math.abs(nextWidth - innerWidthRef.current) > 0.5) {
              innerWidthRef.current = nextWidth;
              onInnerWidthChange?.(nextWidth);
            }
          }}
          style={screen === 'place-intro' || screen === 'unit-intro' ? s.introContent : s.bodyContent}
        >
          {children}
        </View>
      </ScrollView>
    </PhotoDragScrollContext.Provider>
    {scrollCue ? (
      <View pointerEvents="box-none" style={s.scrollCueOverlay}>
        {scrollCue}
      </View>
    ) : null}
  </View>;
}

function ScrollDownCue({ reduced, onPress }: { reduced: boolean; onPress: () => void }) {
  const { size, styles: resolveStyles } = useDesktopDesign();
  const s = resolveStyles(base_s);
  const distance = size(4);
  const offset = useSharedValue(reduced ? 0 : -distance);
  useEffect(() => {
    cancelAnimation(offset);
    offset.value = reduced ? 0 : -distance;
    if (!reduced) {
      offset.value = withRepeat(withSequence(
        withTiming(distance, { duration: 500, easing: Easing.bezier(0.8, 0, 1, 1) }),
        withTiming(-distance, { duration: 500, easing: Easing.bezier(0, 0, 0.2, 1) }),
      ), -1);
    }
    return () => cancelAnimation(offset);
  }, [distance, offset, reduced]);
  const bounce = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }));
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Scroll down to building photos" hitSlop={6} onPress={onPress}
      style={({ pressed }) => [s.scrollCue, pressed && s.scrollCuePressed]}>
      <Animated.View testID="building-photos-scroll-bounce" style={[s.scrollCueGroup, bounce]} pointerEvents="none">
        <Text style={s.scrollCueText}>Scroll Down</Text>
        <View testID="building-photos-scroll-arrow" aria-hidden>
          <Ionicons name="arrow-down" size={size(16)} color={Lister.color.inkMuted} />
        </View>
      </Animated.View>
    </Pressable>
  );
}

const base_s = StyleSheet.create({
  stage: { flex: 1, minHeight: 0, overflow: 'hidden' },
  scroll: { flex: 1, minWidth: 0 },
  scrollContent: { flexGrow: 1, paddingBottom: 0 },
  bodyContent: { width: '100%', alignItems: 'center' },
  introContent: { flexGrow: 1, backgroundColor: '#FFFFFF' },
  scrollCueOverlay: { position: 'absolute', left: 0, right: 0, bottom: 10, alignItems: 'center', zIndex: 5 },
  scrollCue: { maxWidth: '100%', alignItems: 'center', justifyContent: 'center', ...(Platform.OS === 'web' ? { cursor: 'pointer' as const } : null) },
  scrollCueGroup: { alignItems: 'center', gap: 3 },
  scrollCuePressed: { opacity: 0.9 },
  scrollCueText: { fontFamily: Lister.type.bodySemi, fontSize: 13, lineHeight: 17, color: Lister.color.inkMuted, textAlign: 'center' },
});
