import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, type ViewStyle } from "react-native";
import { LText } from "@/components/lister/Typography";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Lister } from "@/constants/listerTheme";
import { PhotoExamplesModal } from "./PhotoExamplesModal";

export function PhotoGuidance() {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable
        testID="photo-examples-trigger"
        accessibilityRole="button"
        accessibilityLabel="See photo examples"
        hitSlop={{ top: 10, bottom: 10, left: 6, right: 12 }}
        onPress={() => setOpen(true)}
        style={({ hovered, pressed }) => [
          styles.trigger,
          hovered && styles.triggerHover,
          pressed && styles.triggerPressed,
        ]}
      >
        {({ hovered }) => (
          <>
            <Ionicons
              name="camera-outline"
              size={designSize(15)}
              color={hovered ? Lister.color.primary : Lister.color.ink}
              style={styles.icon}
            />
            <LText
              variant="caption"
              style={[styles.label, hovered && styles.labelHover]}
            >
              See photo examples
            </LText>
          </>
        )}
      </Pressable>
      <PhotoExamplesModal visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const baseStyles = StyleSheet.create({
  trigger: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: -2,
    paddingVertical: 4,
    ...(Platform.OS === "web"
      ? ({
          cursor: "pointer",
          transitionProperty: "opacity, transform",
          transitionDuration: "160ms",
          transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
        } as unknown as ViewStyle)
      : null),
  },
  triggerHover: {
    opacity: 1,
  },
  triggerPressed: {
    opacity: 0.68,
    transform: [{ scale: 0.985 }],
  },
  icon: {
    marginTop: 0.5,
  },
  label: {
    fontFamily: Lister.type.bodyMedium,
    fontSize: 13.5,
    lineHeight: 19,
    color: Lister.color.ink,
    textDecorationLine: "underline",
    ...(Platform.OS === "web"
      ? ({
          textUnderlineOffset: "3px",
          textDecorationColor: "rgba(26, 26, 26, 0.34)",
        } as unknown as ViewStyle)
      : null),
  },
  labelHover: {
    color: Lister.color.primary,
    ...(Platform.OS === "web"
      ? ({
          textDecorationColor: "rgba(234, 63, 74, 0.65)",
        } as unknown as ViewStyle)
      : null),
  },
});
