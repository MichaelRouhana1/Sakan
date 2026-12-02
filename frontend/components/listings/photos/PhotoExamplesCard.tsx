import { Image } from "expo-image";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import { OrganicCheckIcon, OrganicCrossIcon } from "@/components/icons/HouseRuleIcons";
import { LText } from "@/components/lister/Typography";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Lister } from "@/constants/listerTheme";
import { PhotoExamplesModal } from "./PhotoExamplesModal";
import { PHOTO_EXAMPLE_SLIDES } from "./photoExampleSlides";

const [lighting, clutter] = PHOTO_EXAMPLE_SLIDES;

export function PhotoExamplesCard({
  compact = false,
  style,
}: {
  compact?: boolean;
  style?: ViewStyle;
}) {
  const { size, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const badgeSize = size(14);

  return (
    <>
      <Pressable
        testID="photo-examples-trigger"
        accessibilityRole="button"
        accessibilityLabel="what good looks like"
        accessibilityHint="Opens photo examples"
        aria-haspopup={Platform.OS === "web" ? "dialog" : undefined}
        onPress={() => setOpen(true)}
        onFocus={Platform.OS === "web" ? () => setFocused(true) : undefined}
        onBlur={Platform.OS === "web" ? () => setFocused(false) : undefined}
        style={({ hovered, pressed }) => [
          styles.card,
          compact ? styles.row : styles.tile,
          style,
          (hovered || pressed) && styles.highlight,
          focused && styles.focused,
          pressed && styles.pressed,
        ]}
      >
        <View
          style={styles.deck}
          pointerEvents="none"
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <View style={[styles.thumbnail, styles.left]}>
            <Image source={lighting.badImage} style={styles.image} contentFit="cover" draggable={false} />
            <View style={[styles.badge, styles.cross]}>
              <OrganicCrossIcon size={badgeSize} />
            </View>
          </View>
          <View style={[styles.thumbnail, styles.right]}>
            <Image source={clutter.goodImage} style={styles.image} contentFit="cover" draggable={false} />
          </View>
          <View style={[styles.thumbnail, styles.front]}>
            <Image source={lighting.goodImage} style={styles.image} contentFit="cover" draggable={false} />
            <View style={[styles.badge, styles.check]}>
              <OrganicCheckIcon size={badgeSize} />
            </View>
          </View>
        </View>
        <View style={styles.copy}>
          <LText variant="caption" style={[styles.title, !compact && styles.centered]}>
            what good looks like
          </LText>
          <LText variant="caption" tone="muted" style={[styles.hint, !compact && styles.centered]}>
            tap to see examples
          </LText>
        </View>
      </Pressable>
      <PhotoExamplesModal visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const baseStyles = StyleSheet.create({
  card: {
    alignItems: "center",
    borderWidth: 1,
    borderColor: Lister.color.border,
    borderRadius: Lister.radius.lg,
    backgroundColor: Lister.color.surfaceMuted,
    ...(Platform.OS === "web" ? { cursor: "pointer", userSelect: "none" } : null),
  },
  tile: {
    width: "100%",
    alignSelf: "flex-start",
    aspectRatio: 1,
    justifyContent: "center",
    gap: 8,
    padding: 8,
  },
  row: {
    minHeight: 70,
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  highlight: {
    borderColor: Lister.color.borderStrong,
    backgroundColor: Lister.color.bgWash,
  },
  focused: { borderColor: Lister.color.ink },
  pressed: { opacity: 0.82 },
  deck: { width: 106, height: 56, flexShrink: 0 },
  thumbnail: {
    position: "absolute",
    width: 57,
    height: 42,
    borderWidth: 2,
    borderColor: Lister.color.surface,
    borderRadius: 6,
    backgroundColor: Lister.color.surfaceMuted,
  },
  left: { left: 7, top: 7, transform: [{ rotate: "-15deg" }] },
  right: { right: 6, top: 7, transform: [{ rotate: "14deg" }] },
  front: { left: 25, top: 10, transform: [{ rotate: "-3deg" }] },
  image: { width: "100%", height: "100%", borderRadius: 4 },
  badge: {
    position: "absolute",
    width: 18,
    height: 18,
    borderRadius: Lister.radius.pill,
    backgroundColor: Lister.color.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  cross: { left: -5, top: -4 },
  check: { right: -5, bottom: -4 },
  copy: { flexShrink: 1, gap: 2 },
  title: { fontFamily: Lister.type.bodySemi, fontSize: 14, lineHeight: 18 },
  hint: { fontSize: 12, lineHeight: 16 },
  centered: { textAlign: "center" },
});
