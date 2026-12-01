import { Ionicons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Lister } from "@/constants/listerTheme";

export function BuildingPhotoHint({ description }: { description: string }) {
  const trigger = useRef<View>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number; height: number } | null>(null);
  const [panelHeight, setPanelHeight] = useState(0);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const minLeft = insets.left + 12;
  const right = width - insets.right - 12;
  const panelWidth = Math.min(284, right - minLeft);
  const left = Math.max(minLeft, Math.min(anchor?.x ?? minLeft, right - panelWidth));
  const minTop = insets.top + 12;
  const below = (anchor?.y ?? minTop) + (anchor?.height ?? 0) + 6;
  const above = (anchor?.y ?? minTop) - panelHeight - 6;
  const lastTop = height - insets.bottom - 12 - panelHeight;
  const top = Math.max(minTop, below <= lastTop ? below : above);
  const close = () => setAnchor(null);

  return (
    <>
      <Pressable
        ref={trigger}
        accessibilityRole="button"
        accessibilityLabel="Optional building photos"
        accessibilityState={{ expanded: Boolean(anchor) }}
        hitSlop={8}
        onPress={() => {
          setPanelHeight(0);
          trigger.current?.measureInWindow((x, y, _width, height) => setAnchor({ x, y, height }));
        }}
        style={({ pressed }) => [styles.tag, pressed && styles.pressed]}
      >
        <Text style={styles.label}>Optional</Text>
        <Ionicons name="information-circle-outline" size={13} color={Lister.color.inkMuted} />
      </Pressable>
      {anchor && (
        <Modal transparent statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
          <View style={styles.overlay} accessibilityViewIsModal>
            <View
              accessible
              onAccessibilityEscape={close}
              onLayout={(event) => setPanelHeight(event.nativeEvent.layout.height)}
              style={[styles.panel, { width: panelWidth, left, top, opacity: panelHeight ? 1 : 0 }]}
            >
              <Text style={styles.description}>{description}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss building photo help"
              onPress={close}
              style={StyleSheet.absoluteFill}
            />
          </View>
        </Modal>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 26,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: Lister.color.border,
    borderRadius: Lister.radius.pill,
    backgroundColor: Lister.color.surfaceMuted,
  },
  pressed: { backgroundColor: Lister.color.bgWash },
  label: {
    color: Lister.color.inkMuted,
    fontFamily: Lister.type.bodySemi,
    fontSize: 12,
    lineHeight: 18,
  },
  overlay: { flex: 1 },
  panel: {
    position: "absolute",
    zIndex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: Lister.radius.md,
    backgroundColor: Lister.color.primaryDeep,
    boxShadow: "0 6px 20px rgba(26, 26, 26, 0.16)",
  },
  description: {
    color: Lister.color.surface,
    fontFamily: Lister.type.body,
    fontSize: 13,
    lineHeight: 19,
  },
});
