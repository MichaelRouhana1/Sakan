import { useLayoutEffect, useRef } from "react";
import { Pressable, ScrollView, StyleSheet, View, type LayoutRectangle } from "react-native";
import { LText } from "@/components/lister/Typography";
import { Studently } from "@/constants/theme";

export type DetailSectionId =
  | "unit"
  | "place"
  | "description"
  | "amenities"
  | "rooms"
  | "rules"
  | "map"
  | "nearby"
  | "similar";

export type DetailSectionTab = {
  id: DetailSectionId;
  label: string;
};

type Props = {
  tabs: DetailSectionTab[];
  activeId: DetailSectionId | null;
  onJump: (id: DetailSectionId) => void;
};

export function ListingDetailSectionTabs({ tabs, activeId, onJump }: Props) {
  const scroll = useRef<ScrollView>(null);
  const width = useRef(0);
  const positions = useRef<Partial<Record<DetailSectionId, LayoutRectangle>>>({});

  function revealActive() {
    const tab = activeId && positions.current[activeId];
    if (!tab || !width.current) return;
    const x = Math.max(0, tab.x + (tab.width - width.current) / 2);
    scroll.current?.scrollTo({ x, animated: false });
  }

  useLayoutEffect(revealActive, [activeId]);

  if (tabs.length === 0) return null;

  return (
    <View style={styles.bar}>
      <ScrollView
        ref={scroll}
        onLayout={(event) => {
          width.current = event.nativeEvent.layout.width;
          revealActive();
        }}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {tabs.map((tab) => {
          const on = tab.id === activeId;
          return (
            <Pressable
              key={tab.id}
              onLayout={(event) => {
                positions.current[tab.id] = event.nativeEvent.layout;
                if (on) revealActive();
              }}
              accessibilityRole="tab"
              aria-selected={on}
              onPress={() => onJump(tab.id)}
              style={styles.tab}
            >
              <LText
                variant="subtitle"
                style={[styles.label, on && styles.labelOn]}
              >
                {tab.label}
              </LText>
              <View style={[styles.underline, on && styles.underlineOn]} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: Studently.color.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Studently.color.border,
  },
  row: {
    paddingHorizontal: 8,
    minHeight: 46,
  },
  tab: {
    paddingHorizontal: 12,
    paddingTop: 12,
    alignItems: "center",
  },
  label: {
    fontSize: 14,
    color: Studently.color.inkMuted,
    fontFamily: Studently.type.bodyMedium,
  },
  labelOn: {
    color: Studently.color.primary,
    fontFamily: Studently.type.bodySemi,
  },
  underline: {
    marginTop: 10,
    height: 3,
    width: "100%",
    borderRadius: 2,
    backgroundColor: "transparent",
  },
  underlineOn: {
    backgroundColor: Studently.color.primary,
  },
});
