import { useDesktopDesign, useLayoutWidth } from "@/components/ui/DesktopDesign";
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import {
  PhotoDragScrollContext,
  usePhotoDragScrollController,
} from '@/components/listings/photoDragScroll';
import { Lister } from '@/constants/listerTheme';
import { WizardArtProvider, useWizardLottieAsset, useWizardScrollContentRef, useWizardScrollHandler } from '@/features/listings/create/WizardArtSync';
import type { Screen } from '@/features/listings/create/v2/model';
import { wizardLottieFrame, type WizardStepId } from '@/lib/wizardLottieFrame';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { WizardGrain } from './WizardGrain';
import { WizardLottie } from './WizardLottie';

const ART: Record<Screen, WizardStepId> = {
  'place-type': 'type', location: 'location', utilities: 'utilities', rules: 'rules',
  layout: 'specs', photos: 'photos', rent: 'pricing',
  copy: 'copy', card: 'review', another: 'review', review: 'review', success: 'review',
};
type Props = {
  screen: Screen;
  unitId?: string;
  placeName?: string;
  unitCount?: number;
  scrollRef?: RefObject<ScrollView | null>;
  onScrolledChange?: (scrolled: boolean) => void;
  scrollCueTarget?: RefObject<View | null>;
  children: ReactNode;
};

/** The saved wizard's illustration/form composition, independent of draft orchestration. */
export function CreationWizardStage(props: Props) {
  const [height, setHeight] = useState(600);
  return <WizardArtProvider step={props.screen === 'utilities' ? 3 : 0} utilitiesStepIndex={3} viewportHeight={height}>
    <Stage {...props} onHeight={setHeight} />
  </WizardArtProvider>;
}

function Stage({ screen, unitId, placeName, unitCount = 1, scrollRef, onScrolledChange, scrollCueTarget, children, onHeight }: Props & { onHeight: (height: number) => void }) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const s = resolveStyles(base_s);
  
  const { width, height: windowHeight } = useWindowDimensions();
  const layoutWidth = useLayoutWidth();
  const split = layoutWidth >= (Platform.OS === 'web' ? 1024 : 768);
  const reduced = useReducedMotion();
  const asset = useWizardLottieAsset(ART[screen]);
  const contentRef = useWizardScrollContentRef();
  const handleScroll = useWizardScrollHandler();
  const dragScroll = usePhotoDragScrollController(scrollRef);
  const scrolledRef = useRef(false);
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
  const final = screen === 'card' || screen === 'review' || screen === 'success';
  const rawFrame = final && Platform.OS === 'web' && split
    ? { width: Math.min(640, width * .33), height: Math.min(640, width * .33) }
    : wizardLottieFrame(asset, width, split);
  const placeTypeBandHeight = !split && screen === 'place-type'
    ? (windowHeight <= 700 ? 132 : 184)
    : null;
  const frame = placeTypeBandHeight && rawFrame.height > placeTypeBandHeight
    ? { width: rawFrame.width * (placeTypeBandHeight / rawFrame.height), height: placeTypeBandHeight }
    : rawFrame;
  const art = <View testID="wizard-illustration">
    <WizardLottie assetId={asset} {...frame} reducedMotion={reduced} loop={screen !== 'place-type' && screen !== 'location'} />
  </View>;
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
  return <View style={[s.stage, split && s.split]} onLayout={e => {
    const { height } = e.nativeEvent.layout;
    viewportHeight.current = height;
    onHeight(height);
    dragScroll.measureViewport();
    measureCue();
  }} testID="wizard-stage">
    {split ? <View style={[s.art, final && s.reviewArt]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><WizardGrain />{art}</View> : null}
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
          handleScroll(event);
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
        <View ref={contentRef} collapsable={false}>
          {!split ? <View style={[s.artBand, placeTypeBandHeight ? { height: placeTypeBandHeight, marginBottom: 4 } : null]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><WizardGrain />{art}</View> : null}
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
  stage: { flex: 1, minHeight: 0, overflow: 'hidden' }, split: { flexDirection: 'row' },
  art: { width: Platform.OS === 'web' ? '46%' : '42%', backgroundColor: Lister.color.surface, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  reviewArt: { width: '30%', maxWidth: 700 }, artBand: { height: Platform.OS === 'web' ? 240 : 220, marginBottom: Platform.OS === 'web' ? 12 : 4, backgroundColor: Lister.color.surface, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  scroll: { flex: 1, minWidth: 0 }, scrollContent: { flexGrow: 1, paddingBottom: 0 },
  scrollCueOverlay: { position: 'absolute', left: 0, right: 0, bottom: 10, alignItems: 'center', zIndex: 5 },
  scrollCue: { maxWidth: '100%', alignItems: 'center', justifyContent: 'center', ...(Platform.OS === 'web' ? { cursor: 'pointer' as const } : null) },
  scrollCueGroup: { alignItems: 'center', gap: 3 },
  scrollCuePressed: { opacity: 0.9 },
  scrollCueText: { fontFamily: Lister.type.bodySemi, fontSize: 13, lineHeight: 17, color: Lister.color.inkMuted, textAlign: 'center' },
});
