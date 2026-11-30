import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewToken,
} from "react-native";
import Reanimated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";
import { LText } from "@/components/lister/Typography";
import { Studently } from "@/constants/theme";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import type { ListingPhoto } from "@/types/listing";

type Props = {
  photos: ListingPhoto[];
  coverUrl?: string | null;
  height?: number;
  /** Hide built-in dots/counter when a parent draws its own chrome. */
  hideOverlays?: boolean;
  /** Optional 0..1 shared-card openness so hero dark scrim fades cleanly into card pose. */
  transitionOpenness?: SharedValue<number>;
  /** Fires as soon as the primary hero image (or empty placeholder) is ready to display. */
  onHeroReady?: () => void;
  onIndexChange?: (index: number, total: number) => void;
};

export function ListingGallery({
  photos,
  coverUrl,
  height = 320,
  hideOverlays = false,
  transitionOpenness,
  onHeroReady,
  onIndexChange,
}: Props) {
  const { width } = useWindowDimensions();
  const resolved = (photos.length ? photos : coverUrl ? [{ url: coverUrl, caption: null }] : [])
    .map(photo => ({ uri: resolveMediaUrl(photo.url), caption: photo.caption?.trim() }))
    .filter((photo): photo is { uri: string; caption: string | undefined } => Boolean(photo.uri));
  const urls = resolved.map(photo => photo.uri);
  const [index, setIndex] = useState(0);
  const viewConfig = useRef({ viewAreaCoveragePercentThreshold: 60 }).current;

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      const first = viewableItems[0];
      if (first?.index != null) setIndex(first.index);
    },
  ).current;

  useEffect(() => {
    onIndexChange?.(index, urls.length);
  }, [index, urls.length, onIndexChange]);

  const scrimFadeStyle = useAnimatedStyle(() => {
    if (!transitionOpenness) {
      return { opacity: 1 };
    }
    return {
      opacity: interpolate(
        transitionOpenness.value,
        [0.22, 0.72],
        [0, 1],
        Extrapolation.CLAMP,
      ),
    };
  });

  const heroReadyFiredRef = useRef(false);
  const notifyHeroReady = () => {
    if (heroReadyFiredRef.current) return;
    heroReadyFiredRef.current = true;
    onHeroReady?.();
  };

  useEffect(() => {
    if (urls.length === 0) {
      notifyHeroReady();
    }
  });

  if (urls.length === 0) {
    return (
      <View style={[styles.placeholder, { height }]}>
        <LinearGradient
          colors={[Studently.color.bgWash, Studently.color.primaryMist]}
          style={StyleSheet.absoluteFill}
        />
        <Ionicons
          name="image-outline"
          size={36}
          color={Studently.color.inkFaint}
        />
        <LText variant="caption" tone="faint">
          No photos yet
        </LText>
      </View>
    );
  }

  return (
    <View style={[{ touchAction: "pan-x" } as any, styles.wrap, { height }]}>
      {index === 0 && urls[0] ? (
        <Image
          source={{ uri: urls[0] }}
          style={[StyleSheet.absoluteFill, { width, height }]}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={0}
          accessible={false}
          onLoad={notifyHeroReady}
          onError={notifyHeroReady}
        />
      ) : null}
      <FlatList
        data={urls}
        extraData={width}
        key={width}
        keyExtractor={(item, i) => `${item}-${i}`}
        horizontal
        directionalLockEnabled
        nestedScrollEnabled
        pagingEnabled
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        windowSize={3}
        style={[{ touchAction: "pan-x" } as any]}
        showsHorizontalScrollIndicator={false}
        bounces={urls.length > 1}
        getItemLayout={(_, i) => ({
          length: width,
          offset: width * i,
          index: i,
        })}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewConfig}
        onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
          const next = Math.round(e.nativeEvent.contentOffset.x / width);
          setIndex(next);
        }}
        renderItem={({ item, index: slideIndex }) => (
          <Image
            testID="detail-hero-image"
            source={{ uri: item }}
            style={{ width, height }}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={slideIndex === 0 ? 0 : 180}
            accessibilityLabel="Listing photo"
          />
        )}
      />
      <Reanimated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, scrimFadeStyle]}
      >
        <LinearGradient
          colors={["rgba(18,24,38,0.35)", "transparent", "rgba(18,24,38,0.25)"]}
          locations={[0, 0.35, 1]}
          style={StyleSheet.absoluteFill}
        />
      </Reanimated.View>
      {resolved[index]?.caption ? <View pointerEvents="none" style={{ position: "absolute", left: 14, right: 14, bottom: hideOverlays ? 82 : 38, alignItems: "flex-start" }}><LText testID="gallery-caption" style={{ color: "white", backgroundColor: "#121826BB", paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 }}>{resolved[index].caption}</LText></View> : null}
      {hideOverlays ? null : urls.length > 1 ? (
        <View style={styles.dots} accessibilityRole="adjustable">
          {urls.map((_, i) => (
            <View
              key={i}
              style={[styles.dot, i === index && styles.dotOn]}
              accessibilityLabel={
                i === index ? `Photo ${i + 1} of ${urls.length}` : undefined
              }
            />
          ))}
        </View>
      ) : null}
      {hideOverlays ? null : (
        <View style={styles.count}>
          <LText variant="caption" style={styles.countText}>
            {index + 1}/{urls.length}
          </LText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
    backgroundColor: Studently.color.bgWash,
    overflow: "hidden",
    ...(Platform.OS === "web" ? ({ touchAction: "pan-x" } as any) : {}),
  },
  placeholder: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Studently.color.bgWash,
  },
  dots: {
    position: "absolute",
    bottom: 14,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.45)",
  },
  dotOn: {
    width: 18,
    backgroundColor: Studently.color.surface,
  },
  count: {
    position: "absolute",
    top: 14,
    right: 14,
    backgroundColor: "rgba(18,24,38,0.55)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Studently.radius.pill,
  },
  countText: {
    color: Studently.color.surface,
    fontFamily: Studently.type.bodySemi,
  },
});
