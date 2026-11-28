import { type ComponentProps } from "react";
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useDesktopDesign, useLayoutWidth } from "@/components/ui/DesktopDesign";
import { LText } from "@/components/lister/Typography";
import { Lister } from "@/constants/listerTheme";
import { useReducedMotion } from "@/lib/useReducedMotion";

type PlaceKind = "apartment" | "building";
type Ion = ComponentProps<typeof Ionicons>["name"];

type Props = {
  kind: PlaceKind | null;
  onSelect: (kind: PlaceKind) => void;
};

const OPTIONS: {
  kind: PlaceKind;
  icon: Ion;
  title: string;
  badge: string;
  body: string;
}[] = [
  {
    kind: "apartment",
    icon: "home-outline",
    title: "An apartment",
    badge: "One unit",
    body: "One apartment. Rent it whole, or by room or bed.",
  },
  {
    kind: "building",
    icon: "business-outline",
    title: "A building",
    badge: "Multiple units",
    body: "Several apartments in the same building.",
  },
];

export function CreateStepPlaceType({ kind, onSelect }: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const layoutWidth = useLayoutWidth();
  const compact = layoutWidth < 480;
  const reducedMotion = useReducedMotion();

  return (
    <View style={styles.ledger}>
      {OPTIONS.map((opt, index) => {
        const selected = kind === opt.kind;
        return (
          <View key={opt.kind}>
            {index > 0 ? <View style={styles.hairline} /> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={opt.title}
              accessibilityState={{ selected }}
              onPress={() => onSelect(opt.kind)}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.row,
                compact && styles.rowCompact,
                !reducedMotion && webRowTransition,
                hovered && !selected && styles.rowHover,
                selected && styles.rowSelected,
                pressed && styles.rowPressed,
              ]}
            >
              {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
                <>
                  <View
                    style={[
                      styles.emblem,
                      hovered && !selected && styles.emblemHover,
                      selected && styles.emblemSelected,
                      !reducedMotion && webCardTransition,
                    ]}
                  >
                    <Ionicons
                      name={opt.icon}
                      size={designSize(22)}
                      color={selected ? Lister.color.surface : Lister.color.inkMuted}
                    />
                  </View>

                  <View style={styles.copy}>
                    <View style={styles.titleRow}>
                      <LText style={styles.title}>{opt.title}</LText>
                      <View style={[styles.badge, selected && styles.badgeSelected]}>
                        <LText
                          variant="caption"
                          style={[styles.badgeText, selected && styles.badgeTextSelected]}
                        >
                          {opt.badge}
                        </LText>
                      </View>
                    </View>
                    <LText
                      variant="caption"
                      style={[styles.body, selected && styles.bodySelected]}
                    >
                      {opt.body}
                    </LText>
                  </View>

                  <View
                    style={[
                      styles.check,
                      hovered && !selected && styles.indicatorHover,
                      selected && styles.indicatorSelected,
                      !reducedMotion && webCardTransition,
                    ]}
                  >
                    {selected ? (
                      <Ionicons
                        name="checkmark"
                        size={designSize(13)}
                        color={Lister.color.surface}
                      />
                    ) : null}
                  </View>
                </>
              )}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const webPointer =
  Platform.OS === "web" ? ({ cursor: "pointer" } as ViewStyle) : {};

const webCardTransition =
  Platform.OS === "web"
    ? ({
        transitionProperty: "border-color, background-color, transform",
        transitionDuration: "150ms",
        transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
      } as unknown as ViewStyle)
    : null;

const webRowTransition =
  Platform.OS === "web"
    ? ({
        transitionProperty: "background-color",
        transitionDuration: "150ms",
        transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
      } as unknown as ViewStyle)
    : null;

const baseStyles = StyleSheet.create({
  ledger: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Lister.color.border,
  },
  hairline: {
    height: 1,
    backgroundColor: Lister.color.border,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    gap: 16,
    paddingVertical: 20,
    paddingHorizontal: 14,
    backgroundColor: Lister.color.surface,
    ...webPointer,
  },
  rowCompact: {
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  rowHover: {
    backgroundColor: Lister.color.bg,
  },
  rowSelected: {
    backgroundColor: Lister.color.bg,
  },
  rowPressed: {
    opacity: 0.92,
  },
  emblem: {
    width: 46,
    height: 46,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Lister.color.surfaceMuted,
    borderWidth: 1,
    borderColor: Lister.color.border,
    flexShrink: 0,
  },
  emblemHover: {
    borderColor: Lister.color.borderStrong,
  },
  emblemSelected: {
    backgroundColor: Lister.color.primary,
    borderColor: Lister.color.primary,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  title: {
    fontFamily: Lister.type.display,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.25,
    color: Lister.color.ink,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: Lister.color.surfaceMuted,
  },
  badgeSelected: {
    backgroundColor: Lister.color.bgWash,
  },
  badgeText: {
    fontFamily: Lister.type.bodyMedium,
    fontSize: 11.5,
    lineHeight: 16,
    color: Lister.color.inkMuted,
  },
  badgeTextSelected: {
    fontFamily: Lister.type.bodySemi,
    color: Lister.color.ink,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    color: Lister.color.inkMuted,
  },
  bodySelected: {
    color: Lister.color.ink,
    opacity: 0.78,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: Lister.color.borderStrong,
    backgroundColor: Lister.color.surface,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  indicatorHover: {
    borderColor: Lister.color.borderStrong,
  },
  indicatorSelected: {
    borderWidth: 0,
    backgroundColor: Lister.color.primary,
  },
});
