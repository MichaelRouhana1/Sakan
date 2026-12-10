import { Ionicons } from "@expo/vector-icons";
import { useEffect, useLayoutEffect, useRef } from "react";
import { Pressable, StyleSheet, View } from "react-native";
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

/**
 * Phone browser carousel. A React Native list resets its scroll position
 * whenever the map re-renders, so this track is a real scroller that snaps
 * one card at a time and reports the settled card.
 */
export function ListingMapCarousel({
  listings,
  selectedId,
  onIndexChange,
  onDismiss,
  onPressCard,
  bottomInset = 12,
}: Props) {
  const track = useRef<HTMLElement | null>(null);
  const fromSwipe = useRef(false);
  const programmatic = useRef(false);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const viewportWidth = typeof window !== "undefined" ? window.innerWidth : 390;
  const cardWidth = mapCarouselCardWidth(viewportWidth);
  const interval = cardWidth + MAP_CAROUSEL_GAP;
  const sidePad = (viewportWidth - cardWidth) / 2;
  const selectedIndex = Math.max(0, listings.findIndex((listing) => listing.id === selectedId));

  useEffect(() => {
    const node = track.current;
    if (!node || listings.length === 0) return;
    if (fromSwipe.current) {
      fromSwipe.current = false;
      return;
    }
    programmatic.current = true;
    node.scrollTo({ left: selectedIndex * interval, behavior: "auto" });
    const timer = setTimeout(() => {
      programmatic.current = false;
    }, 80);
    return () => clearTimeout(timer);
  }, [selectedId, selectedIndex, interval, listings.length]);

  const settle = (x: number) => {
    const next = Math.max(0, Math.min(listings.length - 1, Math.round(x / interval)));
    const listing = listings[next];
    if (!listing || listing.id === selectedId) return;
    fromSwipe.current = true;
    onIndexChange(listing.id);
  };

  const onScroll = () => {
    const node = track.current;
    if (!node || programmatic.current) return;
    if (idle.current) clearTimeout(idle.current);
    const x = node.scrollLeft;
    idle.current = setTimeout(() => settle(x), 80);
  };

  const closeRight = sidePad + 4;

  useLayoutEffect(() => {
    const node = document.getElementById("studently-app-carousel");
    track.current = node;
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
    node.onscroll = onScroll;
  });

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
      <View nativeID="studently-app-carousel">
        {listings.map((listing) => (
          <View key={listing.id}>
            <ListingMapCarouselCard
              listing={listing}
              width={cardWidth}
              onPress={() => onPressCard(listing)}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "relative",
    paddingTop: MAP_CAROUSEL_CLOSE_H,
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
