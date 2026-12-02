import { useEvent } from 'expo';
import { Image, type ImageSource } from 'expo-image';
import { useVideoPlayer, VideoView, type VideoSource } from 'expo-video';
import { useEffect, useRef, useState, type ReactElement, type Ref } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useDesktopDesign, useLayoutWidth } from '@/components/ui/DesktopDesign';
import { Lister } from '@/constants/listerTheme';
import { Studently } from '@/constants/theme';

type Props = {
  stepNumber: number;
  title: string;
  description: string;
  videoSource: VideoSource;
  poster: ImageSource | number;
  headingRef?: Ref<Text>;
};

export function StepIntro({ stepNumber, title, description, videoSource, poster, headingRef }: Props) {
  const { styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const { width, height } = useWindowDimensions();
  const split = useLayoutWidth() >= (Platform.OS === 'web' ? 1024 : 768);
  const [reducedMotion, setReducedMotion] = useState<boolean | null>(null);
  const mediaSize = split
    ? Math.min(500, width * 0.43, height * 0.66)
    : Math.min(420, Math.max(0, width - 48), height * 0.6);

  useEffect(() => {
    let active = true;
    const update = (reduce: boolean) => { if (active) setReducedMotion(reduce); };
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', update);
    void AccessibilityInfo.isReduceMotionEnabled().then(update, () => update(false));
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  let media: ReactElement | null = null;
  if (reducedMotion !== null) {
    const fallback = <Image source={poster} style={StyleSheet.absoluteFill} contentFit="contain" />;
    media = reducedMotion || videoSource == null
      ? fallback
      : <IntroVideo key={JSON.stringify(videoSource)} source={videoSource} fallback={fallback} />;
  }

  return (
    <View style={[styles.content, split && styles.split]}>
      <View style={[styles.copy, split && styles.splitCopy]}>
        <Text style={styles.label}>Step {stepNumber}</Text>
        <Text ref={headingRef} accessibilityRole="header" tabIndex={-1} style={[styles.title, split && styles.splitTitle]}>
          {title}
        </Text>
        <Text style={[styles.description, split && styles.splitDescription]}>{description}</Text>
      </View>
      <View
        testID="wizard-intro-media"
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={[styles.media, { width: mediaSize, height: mediaSize }]}
      >
        {media}
      </View>
    </View>
  );
}

function IntroVideo({ source, fallback }: { source: VideoSource; fallback: ReactElement }) {
  const [hasFrame, setHasFrame] = useState(false);
  const [failed, setFailed] = useState(false);
  const view = useRef<VideoView>(null);
  const started = useRef(false);
  const player = useVideoPlayer(source, (video) => {
    video.muted = true;
    video.loop = false;
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });

  useEffect(() => {
    if (status === 'error') {
      setFailed(true);
      return;
    }
    if (Platform.OS === 'web' || status !== 'readyToPlay' || started.current) return;
    started.current = true;
    player.replay();
  }, [player, status]);

  useEffect(() => {
    if (Platform.OS !== 'web' || failed) return;
    const video: HTMLVideoElement | undefined = view.current?.nativeRef.current;
    if (!video) return;

    let active = true;
    let frameRequest: number | undefined;
    const revealFrame: VideoFrameRequestCallback = (_now, frame) => {
      // A previously decoded frame can still be queued while the player seeks back to zero.
      if (video.seeking || Math.abs(frame.mediaTime - video.currentTime) > 0.15) {
        frameRequest = video.requestVideoFrameCallback(revealFrame);
        return;
      }
      setHasFrame(true);
    };

    video.currentTime = 0;
    void video.play().then(() => {
      if (!active) return;
      if (typeof video.requestVideoFrameCallback === 'function') {
        frameRequest = video.requestVideoFrameCallback(revealFrame);
      } else {
        setHasFrame(true);
      }
    }, () => {
      if (active) setFailed(true);
    });

    return () => {
      active = false;
      if (frameRequest !== undefined) video.cancelVideoFrameCallback(frameRequest);
    };
  }, [failed, player]);

  if (failed) return fallback;

  return (
    <VideoView
      ref={view}
      player={player}
      style={[baseStyles.video, !hasFrame && baseStyles.waiting]}
      contentFit="contain"
      nativeControls={false}
      playsInline
      surfaceType="textureView"
      onFirstFrameRender={Platform.OS === 'web' ? undefined : () => setHasFrame(true)}
    />
  );
}

const baseStyles = StyleSheet.create({
  content: {
    width: '100%', maxWidth: 1180, alignSelf: 'center', flexGrow: 1,
    flexDirection: 'column-reverse', justifyContent: 'center', alignItems: 'center',
    gap: 12, paddingHorizontal: 24, paddingVertical: 24, backgroundColor: '#FFFFFF',
  },
  split: { flexDirection: 'row', justifyContent: 'space-between', gap: 48, paddingHorizontal: 48 },
  copy: { width: '100%', maxWidth: 520, minWidth: 0 },
  splitCopy: { flex: 1 },
  label: { fontFamily: Studently.type.bodySemi, fontSize: 15, lineHeight: 21, color: Lister.color.inkMuted },
  title: { fontFamily: Studently.type.display, fontSize: 38, lineHeight: 42, letterSpacing: -1.1, color: Lister.color.ink, marginTop: 8, maxWidth: 295 },
  splitTitle: { fontSize: 56, lineHeight: 60, letterSpacing: -1.8, maxWidth: 410 },
  description: { fontFamily: Studently.type.body, fontSize: 16, lineHeight: 24, color: Lister.color.inkMuted, marginTop: 14 },
  splitDescription: { fontSize: 18, lineHeight: 27, maxWidth: 490 },
  media: { flexShrink: 0, backgroundColor: '#FFFFFF', overflow: 'hidden' },
  video: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  waiting: { opacity: 0 },
});
