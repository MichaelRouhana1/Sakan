import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import type { ReactNode } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { LButton } from "@/components/lister/Button";
import { Lister } from "@/constants/listerTheme";

type Props = {
  onBack?: () => void;
  onNext: () => void;
  nextLabel: string;
  nextDisabled?: boolean;
  nextLoading?: boolean;
  hideBack?: boolean;
  hideNext?: boolean;
  /** No top border — used when progress strip sits above. */
  hideTopBorder?: boolean;
  /** Compact mobile footer style without top border. */
  borderless?: boolean;
  endContent?: ReactNode;
};

export function CreateFooter({
  onBack,
  onNext,
  nextLabel,
  nextDisabled,
  nextLoading,
  hideBack,
  hideNext,
  hideTopBorder,
  borderless,
  endContent,
}: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  return (
    <View testID="create-wizard-footer" style={[styles.bar, hideTopBorder && styles.barNoTopBorder, borderless && styles.barBorderless]}>
      <View style={[styles.row, endContent ? styles.rowWithContent : null]}>
        {hideBack ? (
          <View />
        ) : borderless ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={8}
            onPress={() => onBack?.()}
            style={({ pressed }) => [styles.backLink, pressed && styles.backLinkPressed]}
          >
            <Text style={styles.backLinkText}>Back</Text>
          </Pressable>
        ) : (
          <LButton
            label="Back"
            variant="ghost"
            onPress={() => onBack?.()}
            style={styles.back}
          />
        )}
        {endContent ? (
          <View style={styles.endContent}>{endContent}</View>
        ) : hideNext ? (
          <View />
        ) : borderless ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={nextLabel}
            disabled={nextDisabled || nextLoading}
            onPress={onNext}
            style={({ pressed }) => [
              styles.nextPill,
              (nextDisabled || nextLoading) && styles.nextPillDisabled,
              pressed && !(nextDisabled || nextLoading) && styles.nextPillPressed,
            ]}
          >
            <Text style={styles.nextPillText}>
              {nextLoading ? "…" : nextLabel}
            </Text>
          </Pressable>
        ) : (
          <LButton
            label={nextLabel}
            onPress={onNext}
            disabled={nextDisabled}
            loading={nextLoading}
            style={styles.next}
          />
        )}
      </View>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  bar: {
    paddingHorizontal: Lister.space.lg,
    paddingTop: 12,
    paddingBottom: 16,
    backgroundColor: Lister.color.surface,
    borderTopWidth: 1,
    borderTopColor: Lister.color.border,
    zIndex: 10,
  },
  barNoTopBorder: {
    borderTopWidth: 0,
    paddingTop: 16,
  },
  barBorderless: {
    borderTopWidth: 0,
    paddingTop: 16,
    paddingBottom: 0,
    backgroundColor: Lister.color.surface,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 50,
  },
  rowWithContent: {
    alignItems: "center",
    gap: 16,
  },
  endContent: {
    flex: 1,
    minWidth: 0,
  },
  back: { minWidth: 88 },
  next: { minWidth: 168, paddingHorizontal: 28 },
  backLink: {
    paddingVertical: 10,
    paddingHorizontal: 0,
    ...(Platform.OS === "web" ? { cursor: "pointer" as const } : null),
  },
  backLinkPressed: {
    opacity: 0.6,
  },
  backLinkText: {
    fontFamily: Lister.type.bodySemi,
    fontSize: 16,
    lineHeight: 20,
    color: "#222222",
    textDecorationLine: "underline",
  },
  nextPill: {
    minWidth: 92,
    minHeight: 50,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: "#222222",
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? { cursor: "pointer" as const } : null),
  },
  nextPillPressed: {
    backgroundColor: "#000000",
    transform: [{ scale: 0.98 }],
  },
  nextPillDisabled: {
    backgroundColor: "#DDDDDD",
  },
  nextPillText: {
    fontFamily: Lister.type.bodySemi,
    fontSize: 16,
    lineHeight: 20,
    color: "#FFFFFF",
  },
});
