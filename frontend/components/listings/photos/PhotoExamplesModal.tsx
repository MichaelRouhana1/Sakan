import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  findNodeHandle,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  OrganicCheckIcon,
  OrganicCrossIcon,
} from "@/components/icons/HouseRuleIcons";
import { LText } from "@/components/lister/Typography";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Lister } from "@/constants/listerTheme";
import { useReducedMotion } from "@/lib/useReducedMotion";
import {
  clampPhotoExampleIndex,
  hasMultiplePhotoExampleSlides,
  isLastPhotoExampleSlide,
  nextPhotoExampleIndex,
  PHOTO_EXAMPLE_SLIDES,
  prevPhotoExampleIndex,
  type PhotoExampleSlide,
} from "./photoExampleSlides";

const DESKTOP_BREAKPOINT = 900;
const ENTER_MS = 280;
const EXIT_MS = 180;
const SLIDE_MS = 260;
const INITIAL_SHEET_OFFSET = 440;
const USE_NATIVE_DRIVER = Platform.OS !== "web";
const EASE_ARCHITECTURAL = Easing.bezier(0.16, 1, 0.3, 1);

const SURFACE = "#FAF9F6";
const HAIRLINE = "#E7E3DC";
const INK = "#141312";
const INK_MUTED = "#4E4A44";

type Props = {
  visible: boolean;
  onClose: () => void;
  slides?: readonly PhotoExampleSlide[];
};

export function PhotoExamplesModal({
  visible,
  onClose,
  slides = PHOTO_EXAMPLE_SLIDES,
}: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();

  const desktop = Platform.OS === "web" && width >= DESKTOP_BREAKPOINT;
  const desktopRef = useRef(desktop);
  desktopRef.current = desktop;

  const [mounted, setMounted] = useState(visible);
  const [activeIndex, setActiveIndex] = useState(0);
  const [stageWidth, setStageWidth] = useState(0);
  const [hoveredFrame, setHoveredFrame] = useState<"bad" | "good" | null>(null);
  const closingRef = useRef(false);
  const sheetHeightRef = useRef(INITIAL_SHEET_OFFSET);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const dialogRef = useRef<View>(null);
  const headingRef = useRef<View>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const backdropProgress = useRef(new Animated.Value(0)).current;
  const sheetTranslateY = useRef(new Animated.Value(INITIAL_SHEET_OFFSET)).current;
  const modalLiftY = useRef(new Animated.Value(10)).current;
  const goodExposure = useRef(new Animated.Value(0)).current;
  const stampReveal = useRef(new Animated.Value(0)).current;
  const slideTranslateX = useRef(new Animated.Value(0)).current;

  const safeIndex = clampPhotoExampleIndex(activeIndex, slides.length);
  const slide = slides[safeIndex];
  const showNav = hasMultiplePhotoExampleSlides(slides);

  const safeIndexRef = useRef(safeIndex);
  safeIndexRef.current = safeIndex;
  const stageWidthRef = useRef(stageWidth);
  stageWidthRef.current = stageWidth;
  const slidesLengthRef = useRef(slides.length);
  slidesLengthRef.current = slides.length;
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  const prevIndexForAnimRef = useRef(safeIndex);

  useEffect(() => {
    if (stageWidth <= 0) return;
    const targetX = -safeIndex * stageWidth;
    const indexChanged = prevIndexForAnimRef.current !== safeIndex;
    prevIndexForAnimRef.current = safeIndex;

    if (!indexChanged || reducedMotion) {
      slideTranslateX.setValue(targetX);
      return;
    }

    Animated.timing(slideTranslateX, {
      toValue: targetX,
      duration: SLIDE_MS,
      easing: EASE_ARCHITECTURAL,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [safeIndex, stageWidth, reducedMotion, slideTranslateX]);

  const finishClose = useCallback(() => {
    closingRef.current = false;
    setHoveredFrame(null);
    setMounted(false);
    onCloseRef.current();
  }, []);

  const animateDismiss = useCallback(
    (fromDrag = false) => {
      if (closingRef.current) return;
      closingRef.current = true;

      if (reducedMotion) {
        backdropProgress.setValue(0);
        sheetTranslateY.setValue(INITIAL_SHEET_OFFSET);
        modalLiftY.setValue(10);
        goodExposure.setValue(0);
        stampReveal.setValue(0);
        finishClose();
        return;
      }

      if (desktopRef.current) {
        Animated.parallel([
          Animated.timing(backdropProgress, {
            toValue: 0,
            duration: EXIT_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(modalLiftY, {
            toValue: 6,
            duration: EXIT_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ]).start(() => finishClose());
        return;
      }

      const offscreen = Math.max(sheetHeightRef.current + 48, INITIAL_SHEET_OFFSET);
      Animated.parallel([
        Animated.timing(backdropProgress, {
          toValue: 0,
          duration: fromDrag ? 160 : EXIT_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(sheetTranslateY, {
          toValue: offscreen,
          duration: fromDrag ? 160 : EXIT_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]).start(() => finishClose());
    },
    [
      backdropProgress,
      finishClose,
      goodExposure,
      modalLiftY,
      reducedMotion,
      sheetTranslateY,
      stampReveal,
    ],
  );

  useEffect(() => {
    if (visible) {
      closingRef.current = false;
      prevIndexForAnimRef.current = 0;
      setActiveIndex(0);
      slideTranslateX.setValue(0);
      setHoveredFrame(null);
      setMounted(true);

      if (Platform.OS === "web" && typeof document !== "undefined") {
        openerRef.current = document.activeElement as HTMLElement | null;
      }

      if (reducedMotion) {
        backdropProgress.setValue(1);
        sheetTranslateY.setValue(0);
        modalLiftY.setValue(0);
        goodExposure.setValue(1);
        stampReveal.setValue(1);
        return;
      }

      goodExposure.setValue(0);
      stampReveal.setValue(0);

      Animated.timing(goodExposure, {
        toValue: 1,
        duration: 420,
        delay: 70,
        easing: EASE_ARCHITECTURAL,
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();

      Animated.timing(stampReveal, {
        toValue: 1,
        duration: 240,
        delay: 130,
        easing: EASE_ARCHITECTURAL,
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();

      if (desktop) {
        backdropProgress.setValue(0);
        modalLiftY.setValue(10);
        sheetTranslateY.setValue(0);
        Animated.parallel(
          [
            Animated.timing(backdropProgress, {
              toValue: 1,
              duration: 220,
              easing: EASE_ARCHITECTURAL,
              useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.timing(modalLiftY, {
              toValue: 0,
              duration: ENTER_MS,
              easing: EASE_ARCHITECTURAL,
              useNativeDriver: USE_NATIVE_DRIVER,
            }),
          ],
          { stopTogether: false },
        ).start();
      } else {
        backdropProgress.setValue(0);
        modalLiftY.setValue(0);
        sheetTranslateY.setValue(
          Math.max(sheetHeightRef.current, INITIAL_SHEET_OFFSET),
        );
        Animated.parallel(
          [
            Animated.timing(backdropProgress, {
              toValue: 1,
              duration: 220,
              easing: EASE_ARCHITECTURAL,
              useNativeDriver: USE_NATIVE_DRIVER,
            }),
            Animated.timing(sheetTranslateY, {
              toValue: 0,
              duration: ENTER_MS,
              easing: EASE_ARCHITECTURAL,
              useNativeDriver: USE_NATIVE_DRIVER,
            }),
          ],
          { stopTogether: false },
        ).start();
      }
      return;
    }

    if (mounted && !closingRef.current) {
      animateDismiss(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, desktop, reducedMotion]);

  useEffect(() => {
    if (Platform.OS !== "web" || !mounted) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        animateDismiss(false);
        return;
      }
      if (showNav && event.key === "ArrowRight") {
        event.preventDefault();
        setActiveIndex((idx) => nextPhotoExampleIndex(idx, slides.length));
        return;
      }
      if (showNav && event.key === "ArrowLeft") {
        event.preventDefault();
        setActiveIndex((idx) => prevPhotoExampleIndex(idx, slides.length));
        return;
      }
      if (event.key !== "Tab") return;
      const dialog = dialogRef.current as unknown as HTMLElement | null;
      if (!dialog) return;
      const controls = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button, [role="button"], [tabindex]',
        ),
      ).filter(
        (node) =>
          node.tabIndex >= 0 &&
          !node.hasAttribute("disabled") &&
          node.getAttribute("aria-disabled") !== "true" &&
          node.getClientRects().length > 0,
      );
      const index = controls.indexOf(document.activeElement as HTMLElement);
      if (
        index < 0 ||
        (!event.shiftKey && index === controls.length - 1) ||
        (event.shiftKey && index === 0)
      ) {
        event.preventDefault();
        const next = event.shiftKey ? controls.at(-1) : controls[0];
        (next ?? (headingRef.current as unknown as HTMLElement | null))?.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      setTimeout(() => {
        if (openerRef.current?.isConnected) {
          openerRef.current.focus();
        }
      }, 0);
    };
  }, [animateDismiss, mounted, showNav, slides.length]);

  const sheetPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_event, gesture) =>
          !desktopRef.current &&
          gesture.dy > 6 &&
          Math.abs(gesture.dy) > Math.abs(gesture.dx) * 1.15,
        onPanResponderMove: (_event, gesture) => {
          if (desktopRef.current) return;
          sheetTranslateY.setValue(Math.max(0, gesture.dy));
        },
        onPanResponderRelease: (_event, gesture) => {
          if (desktopRef.current) return;
          const threshold = Math.min(96, sheetHeightRef.current * 0.25);
          if (gesture.dy > threshold || gesture.vy > 0.65) {
            if (Platform.OS !== "web") {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
                () => undefined,
              );
            }
            animateDismiss(true);
            return;
          }
          Animated.spring(sheetTranslateY, {
            toValue: 0,
            damping: 26,
            stiffness: 340,
            mass: 0.8,
            useNativeDriver: USE_NATIVE_DRIVER,
          }).start();
        },
        onPanResponderTerminate: () => {
          if (desktopRef.current) return;
          Animated.spring(sheetTranslateY, {
            toValue: 0,
            damping: 26,
            stiffness: 340,
            mass: 0.8,
            useNativeDriver: USE_NATIVE_DRIVER,
          }).start();
        },
      }),
    [animateDismiss, sheetTranslateY],
  );

  const swipePanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_event, gesture) =>
          slidesLengthRef.current > 1 &&
          stageWidthRef.current > 0 &&
          Math.abs(gesture.dx) > 10 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.25,
        onPanResponderMove: (_event, gesture) => {
          const w = stageWidthRef.current;
          if (w <= 0) return;
          const idx = safeIndexRef.current;
          const last = slidesLengthRef.current - 1;
          const atEdge =
            (idx === 0 && gesture.dx > 0) || (idx === last && gesture.dx < 0);
          const dx = atEdge ? gesture.dx * 0.22 : gesture.dx;
          slideTranslateX.setValue(-idx * w + dx);
        },
        onPanResponderRelease: (_event, gesture) => {
          const w = stageWidthRef.current;
          if (w <= 0) return;
          const idx = safeIndexRef.current;
          const len = slidesLengthRef.current;
          const threshold = Math.min(64, w * 0.18);

          if ((gesture.dx < -threshold || gesture.vx < -0.35) && idx < len - 1) {
            if (Platform.OS !== "web") {
              void Haptics.selectionAsync().catch(() => undefined);
            }
            setActiveIndex(idx + 1);
            return;
          }
          if ((gesture.dx > threshold || gesture.vx > 0.35) && idx > 0) {
            if (Platform.OS !== "web") {
              void Haptics.selectionAsync().catch(() => undefined);
            }
            setActiveIndex(idx - 1);
            return;
          }

          if (reducedMotionRef.current) {
            slideTranslateX.setValue(-idx * w);
            return;
          }
          Animated.spring(slideTranslateX, {
            toValue: -idx * w,
            damping: 26,
            stiffness: 340,
            mass: 0.8,
            useNativeDriver: USE_NATIVE_DRIVER,
          }).start();
        },
        onPanResponderTerminate: () => {
          const w = stageWidthRef.current;
          if (w <= 0) return;
          const target = -safeIndexRef.current * w;
          if (reducedMotionRef.current) {
            slideTranslateX.setValue(target);
            return;
          }
          Animated.spring(slideTranslateX, {
            toValue: target,
            damping: 26,
            stiffness: 340,
            mass: 0.8,
            useNativeDriver: USE_NATIVE_DRIVER,
          }).start();
        },
      }),
    [slideTranslateX],
  );

  const focusHeading = () => {
    if (Platform.OS === "web") {
      (headingRef.current as unknown as HTMLElement | null)?.focus();
    } else {
      const node = findNodeHandle(headingRef.current);
      if (node) AccessibilityInfo.setAccessibilityFocus(node);
    }
  };

  const dragBackdropScale = useMemo(
    () =>
      sheetTranslateY.interpolate({
        inputRange: [0, 260],
        outputRange: [1, 0.16],
        extrapolate: "clamp",
      }),
    [sheetTranslateY],
  );

  const goodScale = useMemo(
    () =>
      goodExposure.interpolate({
        inputRange: [0, 1],
        outputRange: [1.018, 1],
      }),
    [goodExposure],
  );

  const goodOpacity = useMemo(
    () =>
      goodExposure.interpolate({
        inputRange: [0, 1],
        outputRange: [0.76, 1],
      }),
    [goodExposure],
  );

  const stampTranslateY = useMemo(
    () =>
      stampReveal.interpolate({
        inputRange: [0, 1],
        outputRange: [-4, 0],
      }),
    [stampReveal],
  );

  const computedBackdropOpacity = desktop
    ? backdropProgress
    : Animated.multiply(backdropProgress, dragBackdropScale);

  if (!mounted || !slide) return null;

  const atStart = safeIndex === 0;
  const atEnd = isLastPhotoExampleSlide(safeIndex, slides.length);
  const primaryLabel = atEnd ? "Got it" : "Next";
  const handlePrimaryAction = () => {
    if (atEnd) {
      if (Platform.OS !== "web") {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
          () => undefined,
        );
      }
      animateDismiss(false);
      return;
    }
    if (Platform.OS !== "web") {
      void Haptics.selectionAsync().catch(() => undefined);
    }
    setActiveIndex((idx) => nextPhotoExampleIndex(idx, slides.length));
  };
  const badgeIconSize = designSize(desktop ? 19 : 16);
  const compactLandscape = !desktop && height < 460;

  const carouselNav = showNav ? (
    <View style={styles.navStrip} testID="photo-examples-nav">
      <Pressable
        testID="photo-examples-prev"
        accessibilityRole="button"
        accessibilityLabel="Previous example"
        accessibilityState={{ disabled: atStart }}
        disabled={atStart}
        onPress={() =>
          setActiveIndex((idx) => prevPhotoExampleIndex(idx, slides.length))
        }
        style={({ hovered, pressed }) => [
          styles.navButton,
          hovered && !atStart && styles.navButtonHover,
          pressed && !atStart && styles.navButtonPressed,
          atStart && styles.navButtonDisabled,
        ]}
      >
        <Ionicons
          name="chevron-back"
          size={designSize(15)}
          color={atStart ? "#B8B2A8" : INK}
        />
      </Pressable>

      <View
        style={styles.bars}
        accessibilityLabel={`Example ${safeIndex + 1} of ${slides.length}`}
      >
        {slides.map((item, idx) => {
          const active = idx === safeIndex;
          return (
            <Pressable
              key={item.id}
              testID={`photo-examples-dot-${idx}`}
              accessibilityRole="button"
              accessibilityLabel={`Go to example ${idx + 1}: ${item.title}`}
              accessibilityState={{ selected: active }}
              hitSlop={8}
              onPress={() => setActiveIndex(idx)}
              style={[styles.bar, active && styles.barActive]}
            />
          );
        })}
      </View>

      <Pressable
        testID="photo-examples-next"
        accessibilityRole="button"
        accessibilityLabel="Next example"
        accessibilityState={{ disabled: atEnd }}
        disabled={atEnd}
        onPress={() =>
          setActiveIndex((idx) => nextPhotoExampleIndex(idx, slides.length))
        }
        style={({ hovered, pressed }) => [
          styles.navButton,
          hovered && !atEnd && styles.navButtonHover,
          pressed && !atEnd && styles.navButtonPressed,
          atEnd && styles.navButtonDisabled,
        ]}
      >
        <Ionicons
          name="chevron-forward"
          size={designSize(15)}
          color={atEnd ? "#B8B2A8" : INK}
        />
      </Pressable>
    </View>
  ) : null;

  const hoverProps = (side: "bad" | "good") =>
    Platform.OS === "web" && !reducedMotion
      ? ({
          onPointerEnter: () => setHoveredFrame(side),
          onPointerLeave: () =>
            setHoveredFrame((prev) => (prev === side ? null : prev)),
        } as object)
      : undefined;

  const renderSlidePair = (
    item: PhotoExampleSlide,
    idx: number,
    paneWidth?: number,
  ) => {
    const isActive = idx === safeIndex;
    return (
      <View
        key={item.id}
        accessibilityElementsHidden={!isActive}
        importantForAccessibility={isActive ? "auto" : "no-hide-descendants"}
        style={[
          styles.diptychStage,
          paneWidth ? { width: paneWidth } : undefined,
        ]}
      >
        <View
          accessible={isActive}
          accessibilityRole="image"
          accessibilityLabel={item.badAlt}
          testID={isActive ? "photo-example-bad" : `photo-example-bad-${item.id}`}
          {...(isActive ? hoverProps("bad") : undefined)}
          style={styles.photoPane}
        >
          <View
            style={[
              styles.photoMotionWrap,
              isActive && hoveredFrame === "bad" && styles.photoHovered,
              isActive && hoveredFrame === "good" && styles.photoReceded,
            ]}
          >
            <Image
              source={item.badImage}
              style={styles.photoImage}
              contentFit="cover"
              transition={0}
            />
          </View>
          <Animated.View
            testID={
              isActive
                ? "photo-example-bad-badge"
                : `photo-example-bad-badge-${item.id}`
            }
            pointerEvents="none"
            accessibilityElementsHidden
            style={[
              styles.stamp,
              desktop && styles.stampDesktop,
              {
                opacity: stampReveal,
                transform: [{ translateY: stampTranslateY }],
              },
            ]}
          >
            <OrganicCrossIcon size={badgeIconSize} />
          </Animated.View>
        </View>

        <View
          pointerEvents="none"
          accessibilityElementsHidden
          style={styles.centerRule}
        />

        <View
          accessible={isActive}
          accessibilityRole="image"
          accessibilityLabel={item.goodAlt}
          testID={
            isActive ? "photo-example-good" : `photo-example-good-${item.id}`
          }
          {...(isActive ? hoverProps("good") : undefined)}
          style={styles.photoPane}
        >
          <Animated.View
            style={[
              styles.photoMotionWrap,
              {
                opacity: goodOpacity,
                transform: [{ scale: goodScale }],
              },
            ]}
          >
            <View
              style={[
                styles.photoMotionWrap,
                isActive && hoveredFrame === "good" && styles.photoHovered,
                isActive && hoveredFrame === "bad" && styles.photoReceded,
              ]}
            >
              <Image
                source={item.goodImage}
                style={styles.photoImage}
                contentFit="cover"
                transition={0}
              />
            </View>
          </Animated.View>
          <Animated.View
            testID={
              isActive
                ? "photo-example-good-badge"
                : `photo-example-good-badge-${item.id}`
            }
            pointerEvents="none"
            accessibilityElementsHidden
            style={[
              styles.stamp,
              desktop && styles.stampDesktop,
              {
                opacity: stampReveal,
                transform: [{ translateY: stampTranslateY }],
              },
            ]}
          >
            <OrganicCheckIcon size={badgeIconSize} />
          </Animated.View>
        </View>
      </View>
    );
  };

  const diptychViewport = (
    <View
      style={[styles.stageViewport, showNav && styles.stageViewportSwipeable]}
      onLayout={(event) => {
        const nextWidth = event.nativeEvent.layout.width;
        if (nextWidth > 0 && Math.abs(nextWidth - stageWidthRef.current) > 0.5) {
          setStageWidth(nextWidth);
        }
      }}
      {...(showNav ? swipePanResponder.panHandlers : undefined)}
    >
      <Animated.View
        style={[
          styles.slideTrack,
          showNav && stageWidth > 0
            ? {
                width: slides.length * stageWidth,
                transform: [{ translateX: slideTranslateX }],
              }
            : { width: "100%" },
        ]}
      >
        {showNav
          ? slides.map((item, idx) =>
              renderSlidePair(item, idx, stageWidth > 0 ? stageWidth : undefined),
            )
          : renderSlidePair(slide, safeIndex)}
      </Animated.View>
    </View>
  );

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      onRequestClose={() => animateDismiss(false)}
      onShow={focusHeading}
      statusBarTranslucent
    >
      <View style={[styles.overlay, desktop && styles.desktopOverlay]}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.backdropTint,
            styles.backdropBlur,
            { opacity: computedBackdropOpacity },
          ]}
        />
        <Pressable
          testID="photo-examples-backdrop"
          accessible={false}
          focusable={false}
          onPress={() => animateDismiss(false)}
          style={StyleSheet.absoluteFill}
        />

        <Animated.View
          ref={dialogRef}
          testID="photo-examples-dialog"
          accessibilityViewIsModal
          role="dialog"
          accessibilityLabel={`Photo examples: ${slide.title}`}
          onLayout={(event) => {
            const nextHeight = event.nativeEvent.layout.height;
            if (nextHeight > 0) sheetHeightRef.current = nextHeight;
          }}
          {...(!desktop ? sheetPanResponder.panHandlers : undefined)}
          style={[
            styles.frame,
            desktop ? styles.desktopFrame : styles.mobileSheet,
            desktop
              ? {
                  maxHeight: height - 48,
                  opacity: backdropProgress,
                  transform: [{ translateY: modalLiftY }],
                }
              : {
                  maxHeight: height - Math.max(insets.top, 20),
                  paddingBottom: Math.max(insets.bottom, 20),
                  transform: [{ translateY: sheetTranslateY }],
                },
          ]}
        >
          {!desktop ? (
            <View
              testID="photo-examples-handle"
              accessible={false}
              style={styles.handleZone}
            >
              <View style={styles.handleBar} />
            </View>
          ) : null}

          <View
            style={[
              styles.header,
              desktop ? styles.headerDesktop : styles.headerMobile,
            ]}
          >
            <View
              ref={headingRef}
              accessible
              accessibilityRole="header"
              tabIndex={-1}
              style={styles.titleFocusWrap}
            >
              <LText
                variant="title"
                style={[styles.title, desktop && styles.titleDesktop]}
              >
                {slide.title}
              </LText>
            </View>

            {desktop ? (
              <Pressable
                testID="photo-examples-close"
                accessibilityRole="button"
                accessibilityLabel="Close photo examples"
                hitSlop={8}
                onPress={() => animateDismiss(false)}
                style={({ hovered, pressed }) => [
                  styles.closeBtn,
                  hovered && styles.closeBtnHover,
                  pressed && styles.closeBtnPressed,
                ]}
              >
                <Ionicons name="close" size={designSize(18)} color={INK} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView
            scrollEnabled={compactLandscape}
            bounces={false}
            showsVerticalScrollIndicator={false}
            style={styles.scrollWrap}
          >
            {diptychViewport}

            {desktop ? (
              <View style={styles.footerDesktop}>
                <LText
                  style={styles.captionDesktop}
                  testID="photo-example-caption"
                >
                  {slide.caption}
                </LText>

                <View style={styles.footerDesktopActions}>
                  {carouselNav}
                  <Pressable
                    testID="photo-examples-got-it"
                    accessibilityRole="button"
                    accessibilityLabel={primaryLabel}
                    onPress={handlePrimaryAction}
                    style={({ hovered, pressed }) => [
                      styles.gotItButton,
                      styles.gotItDesktop,
                      hovered && styles.gotItHover,
                      pressed && styles.gotItPressed,
                    ]}
                  >
                    <LText variant="subtitle" style={styles.gotItLabel}>
                      {primaryLabel}
                    </LText>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View style={styles.footerMobile}>
                <LText
                  style={styles.captionMobile}
                  testID="photo-example-caption"
                >
                  {slide.caption}
                </LText>

                {carouselNav ? (
                  <View style={styles.mobileNavRow}>{carouselNav}</View>
                ) : null}

                <Pressable
                  testID="photo-examples-got-it"
                  accessibilityRole="button"
                  accessibilityLabel={primaryLabel}
                  onPress={handlePrimaryAction}
                  style={({ pressed }) => [
                    styles.gotItButton,
                    styles.gotItMobile,
                    pressed && styles.gotItPressed,
                  ]}
                >
                  <LText variant="subtitle" style={styles.gotItLabel}>
                    {primaryLabel}
                  </LText>
                </Pressable>
              </View>
            )}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  desktopOverlay: {
    justifyContent: "center",
    alignItems: "center",
    padding: 32,
  },
  backdropTint: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(14, 13, 12, 0.66)",
  },
  backdropBlur: Platform.select({
    web: {
      backdropFilter: "blur(14px)",
      WebkitBackdropFilter: "blur(14px)",
    } as unknown as ViewStyle,
    default: {},
  }),
  frame: {
    width: "100%",
    backgroundColor: SURFACE,
    overflow: "hidden",
  },
  desktopFrame: {
    maxWidth: 780,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(20, 19, 18, 0.12)",
    ...(Platform.OS === "web"
      ? ({
          boxShadow:
            "0 40px 100px rgba(10, 9, 8, 0.44), 0 8px 24px rgba(10, 9, 8, 0.18)",
        } as unknown as ViewStyle)
      : null),
  },
  mobileSheet: {
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    ...(Platform.OS === "ios"
      ? {
          shadowColor: "#0E0D0C",
          shadowOffset: { width: 0, height: -10 },
          shadowOpacity: 0.22,
          shadowRadius: 24,
        }
      : Platform.OS === "android"
        ? { elevation: 18 }
        : ({
            boxShadow: "0 -14px 42px rgba(10, 9, 8, 0.28)",
            userSelect: "none",
          } as unknown as ViewStyle)),
  },
  handleZone: {
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 6,
    backgroundColor: SURFACE,
    ...(Platform.OS === "web"
      ? ({ touchAction: "none", cursor: "grab" } as unknown as ViewStyle)
      : null),
  },
  handleBar: {
    width: 32,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: "#CCC7BE",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    backgroundColor: SURFACE,
    borderBottomWidth: 1,
    borderBottomColor: HAIRLINE,
  },
  headerDesktop: {
    paddingHorizontal: 28,
    paddingVertical: 16,
  },
  headerMobile: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 14,
  },
  titleFocusWrap: {
    flex: 1,
    minWidth: 0,
    ...(Platform.OS === "web"
      ? ({ outlineStyle: "none" } as unknown as ViewStyle)
      : null),
  },
  title: {
    fontFamily: Lister.type.display,
    fontSize: 19,
    lineHeight: 24,
    letterSpacing: -0.45,
    color: INK,
  },
  titleDesktop: {
    fontSize: 20,
    lineHeight: 25,
    letterSpacing: -0.5,
  },
  closeBtn: {
    width: 32,
    height: 32,
    marginRight: -6,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
    ...(Platform.OS === "web"
      ? ({
          cursor: "pointer",
          transitionProperty: "background-color, transform",
          transitionDuration: "140ms",
          transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
        } as unknown as ViewStyle)
      : null),
  },
  closeBtnHover: {
    backgroundColor: "#ECE8E0",
  },
  closeBtnPressed: {
    backgroundColor: "#E3DFD6",
    transform: [{ scale: 0.94 }],
  },
  scrollWrap: {
    flexShrink: 1,
  },
  stageViewport: {
    width: "100%",
    overflow: "hidden",
    backgroundColor: INK,
  },
  stageViewportSwipeable: Platform.select({
    web: {
      touchAction: "pan-y",
      userSelect: "none",
    } as unknown as ViewStyle,
    default: {},
  }),
  slideTrack: {
    flexDirection: "row",
  },
  diptychStage: {
    flexDirection: "row",
    flexShrink: 0,
    width: "100%",
    backgroundColor: INK,
  },
  photoPane: {
    flex: 1,
    minWidth: 0,
    aspectRatio: 4 / 3,
    overflow: "hidden",
    backgroundColor: INK,
  },
  photoMotionWrap: {
    width: "100%",
    height: "100%",
    ...(Platform.OS === "web"
      ? ({
          transitionProperty: "transform, opacity",
          transitionDuration: "460ms",
          transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
        } as unknown as ViewStyle)
      : null),
  },
  photoHovered: {
    transform: [{ scale: 1.022 }],
  },
  photoReceded: {
    opacity: 0.88,
  },
  photoImage: {
    width: "100%",
    height: "100%",
  },
  centerRule: {
    width: 2,
    backgroundColor: SURFACE,
    zIndex: 2,
  },
  stamp: {
    position: "absolute",
    top: 10,
    left: 10,
    width: 26,
    height: 26,
    borderRadius: 4,
    backgroundColor: "rgba(250, 249, 246, 0.94)",
    borderWidth: 1,
    borderColor: "rgba(20, 19, 18, 0.08)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 3,
    ...(Platform.OS === "web"
      ? ({
          backdropFilter: "blur(10px)",
          WebkitBackdropFilter: "blur(10px)",
          boxShadow: "0 2px 8px rgba(10, 9, 8, 0.2)",
        } as unknown as ViewStyle)
      : Platform.OS === "ios"
        ? {
            shadowColor: "#0A0908",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.2,
            shadowRadius: 5,
          }
        : { elevation: 3 }),
  },
  stampDesktop: {
    top: 14,
    left: 14,
    width: 30,
    height: 30,
    borderRadius: 4,
  },
  footerDesktop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 24,
    paddingHorizontal: 28,
    paddingVertical: 18,
    backgroundColor: SURFACE,
    borderTopWidth: 1,
    borderTopColor: HAIRLINE,
  },
  footerDesktopActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  captionDesktop: {
    flex: 1,
    minWidth: 0,
    fontFamily: Lister.type.body,
    fontSize: 15,
    lineHeight: 21,
    letterSpacing: -0.1,
    color: INK_MUTED,
  },
  footerMobile: {
    paddingHorizontal: 20,
    paddingTop: 16,
    backgroundColor: SURFACE,
    borderTopWidth: 1,
    borderTopColor: HAIRLINE,
  },
  captionMobile: {
    fontFamily: Lister.type.body,
    fontSize: 15,
    lineHeight: 22,
    letterSpacing: -0.1,
    color: INK_MUTED,
  },
  mobileNavRow: {
    marginTop: 14,
    alignItems: "center",
  },
  navStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  navButton: {
    width: 32,
    height: 32,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: HAIRLINE,
    backgroundColor: SURFACE,
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web"
      ? ({
          cursor: "pointer",
          transitionProperty: "background-color, border-color, transform",
          transitionDuration: "140ms",
          transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
        } as unknown as ViewStyle)
      : null),
  },
  navButtonHover: {
    backgroundColor: "#EFECE6",
    borderColor: "#D4CFC6",
  },
  navButtonPressed: {
    transform: [{ scale: 0.95 }],
  },
  navButtonDisabled: {
    opacity: 0.4,
  },
  bars: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  bar: {
    width: 6,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#D1CCC3",
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as ViewStyle) : null),
  },
  barActive: {
    width: 20,
    backgroundColor: INK,
  },
  gotItButton: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: INK,
    ...(Platform.OS === "web"
      ? ({
          cursor: "pointer",
          transitionProperty: "background-color, transform",
          transitionDuration: "150ms",
          transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
        } as unknown as ViewStyle)
      : null),
  },
  gotItDesktop: {
    minHeight: 42,
    minWidth: 96,
    paddingHorizontal: 24,
    borderRadius: 4,
  },
  gotItMobile: {
    marginTop: 16,
    minHeight: 48,
    width: "100%",
    borderRadius: 6,
  },
  gotItHover: {
    backgroundColor: "#2B2926",
  },
  gotItPressed: {
    backgroundColor: "#000000",
    transform: [{ scale: 0.98 }],
  },
  gotItLabel: {
    fontFamily: Lister.type.bodySemi,
    fontSize: 14.5,
    lineHeight: 20,
    letterSpacing: 0.1,
    color: SURFACE,
  },
});
