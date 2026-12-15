import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  Dimensions,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import {
  CarouselListScrollContext,
  useCarouselListScrollController,
} from "@/components/listings/carouselListScroll";
import {
  ListingMapCarouselCard,
  MAP_CAROUSEL_BODY_H,
} from "@/components/listings/ListingMapCarouselCard";
import { Studently } from "@/constants/theme";
import { studentlyShadow } from "@/lib/studentlyShadow";
import type { Listing } from "@/types/listing";

export const MAP_CAROUSEL_CLOSE_H = 40;
export const MAP_CAROUSEL_GAP = 10;
export const MAP_CAROUSEL_WIDTH_RATIO = 0.86;

type Props = {
  listings: Listing[];
  selectedId: string;
  onIndexChange: (listingId: string) => void;
  onDismiss: () => void;
  onPressCard: (listing: Listing) => void;
  bottomInset?: number;
};

export function mapCarouselCardWidth(viewportWidth: number): number {
  return Math.round(viewportWidth * MAP_CAROUSEL_WIDTH_RATIO);
}

/** Close row + 16:10 image + body. Used to pad the map camera. */
export function mapCarouselOverlayHeight(viewportWidth: number): number {
  const cardW = mapCarouselCardWidth(viewportWidth);
  return MAP_CAROUSEL_CLOSE_H + cardW * (10 / 16) + MAP_CAROUSEL_BODY_H;
}

export function ListingMapCarousel({
  listings,
  selectedId,
  onIndexChange,
  onDismiss,
  onPressCard,
  bottomInset = 12,
}: Props) {
  const listRef = useRef<FlatList<Listing>>(null);
  const photoScrollLock = useCarouselListScrollController();
  const webTrack = useRef<HTMLElement | null>(null);
  const fromSwipe = useRef(false);
  const programmatic = useRef(false);
  const scrollIdle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const viewportWidth = Dimensions.get("window").width;
  const cardWidth = mapCarouselCardWidth(viewportWidth);
  const interval = cardWidth + MAP_CAROUSEL_GAP;
  const sidePad = (viewportWidth - cardWidth) / 2;

  const selectedIndex = useMemo(() => {
    const i = listings.findIndex((l) => l.id === selectedId);
    return i < 0 ? 0 : i;
  }, [listings, selectedId]);

  const snapOffsets = useMemo(
    () => listings.map((_, i) => i * interval),
    [listings, interval],
  );

  useEffect(() => {
    if (fromSwipe.current) {
      fromSwipe.current = false;
      return;
    }
    if (listings.length === 0) return;
    if (Platform.OS === "web") {
      const node = webTrack.current ?? document.getElementById("studently-app-carousel");
      if (!node) return;
      programmatic.current = true;
      node.scrollTo({ left: selectedIndex * interval, behavior: "auto" });
      const timer = setTimeout(() => {
        programmatic.current = false;
      }, 80);
      return () => clearTimeout(timer);
    }
    listRef.current?.scrollToOffset({
      offset: selectedIndex * interval,
      animated: false,
    });
  }, [selectedId, selectedIndex, interval, listings.length]);

  const emitIndex = useCallback(
    (offsetX: number) => {
      if (listings.length === 0) return;
      const next = Math.max(
        0,
        Math.min(listings.length - 1, Math.round(offsetX / interval)),
      );
      const listing = listings[next];
      if (!listing || listing.id === selectedId) return;
      fromSwipe.current = true;
      onIndexChange(listing.id);
    },
    [interval, listings, onIndexChange, selectedId],
  );

  const onWebScroll = useCallback(() => {
    const node = webTrack.current;
    if (!node || programmatic.current) return;
    const x = node.scrollLeft;
    if (scrollIdle.current) clearTimeout(scrollIdle.current);
    scrollIdle.current = setTimeout(() => emitIndex(x), 80);
  }, [emitIndex]);

  useLayoutEffect(() => {
    if (Platform.OS !== "web") return;
    const node = document.getElementById("studently-app-carousel");
    webTrack.current = node;
    if (!node) return;
    node.style.display = "flex";
    node.style.flexDirection = "row";
    node.style.flexWrap = "nowrap";
    node.style.width = "100%";
    node.style.overflowX = "auto";
    node.style.overflowY = "hidden";
    node.style.scrollSnapType = "x mandatory";
    node.style.touchAction = "pan-x";
    node.style.overscrollBehaviorX = "contain";
    node.style.scrollbarWidth = "none";
    node.style.paddingLeft = `${sidePad}px`;
    node.style.paddingRight = `${sidePad}px`;
    node.style.scrollPaddingLeft = `${sidePad}px`;
    node.style.scrollPaddingRight = `${sidePad}px`;
    for (const child of node.children) {
      const slide = child as HTMLElement;
      slide.style.flex = "0 0 auto";
      slide.style.width = `${interval}px`;
      slide.style.scrollSnapAlign = "start";
      slide.style.scrollSnapStop = "always";
    }
    node.onscroll = onWebScroll;
  });

  const onMomentumEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      emitIndex(e.nativeEvent.contentOffset.x);
    },
    [emitIndex],
  );

  const getItemLayout = useCallback(
    (_: unknown, index: number) => ({
      length: interval,
      offset: interval * index,
      index: index,
    }),
    [interval],
  );

  const renderItem = useCallback(
    ({ item }: { item: Listing }) => (
      <View style={[styles.item, { width: interval }]}>
        <ListingMapCarouselCard
          listing={item}
          width={cardWidth}
          onPress={() => onPressCard(item)}
        />
      </View>
    ),
    [cardWidth, interval, onPressCard],
  );

  const closeRight = sidePad + 4;

  return (
    <View style={[styles.wrap, { paddingBottom: bottomInset, pointerEvents: "box-none" }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dismiss preview"
        onPress={onDismiss}
        hitSlop={10}
        style={[styles.close, { right: closeRight }]}
      >
        <Ionicons name="close" size={18} color={Studently.color.inkMuted} />
      </Pressable>

      {Platform.OS === "web" ? (
        <View nativeID="studently-app-carousel">
          {listings.map((item) => (
            <View key={item.id} style={{ width: interval }}>
              <ListingMapCarouselCard
                listing={item}
                width={cardWidth}
                onPress={() => onPressCard(item)}
              />
            </View>
          ))}
        </View>
      ) : (
      <CarouselListScrollContext.Provider value={photoScrollLock.value}>
      <FlatList
        ref={(node) => {
          listRef.current = node;
          photoScrollLock.listRef.current = node;
        }}
        data={listings}
        keyExtractor={(item) => item.id}
        horizontal
        renderItem={renderItem}
        getItemLayout={getItemLayout}
        showsHorizontalScrollIndicator={false}
        snapToOffsets={snapOffsets}
        decelerationRate="fast"
        disableIntervalMomentum
        bounces={listings.length > 1}
        scrollEnabled={listings.length > 1}
        contentContainerStyle={{ paddingHorizontal: sidePad }}
        onMomentumScrollEnd={onMomentumEnd}
        initialScrollIndex={selectedIndex}
        windowSize={5}
      />
      </CarouselListScrollContext.Provider>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "relative",
    paddingTop: MAP_CAROUSEL_CLOSE_H,
  },
  item: {
    justifyContent: "flex-end",
  },
  close: {
    position: "absolute",
    top: 0,
    zIndex: 20,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: Studently.color.border,
    alignItems: "center",
    justifyContent: "center",
    ...studentlyShadow({ y: 2, blur: 6, opacity: 0.16, elevation: 4 }),
  },
});
