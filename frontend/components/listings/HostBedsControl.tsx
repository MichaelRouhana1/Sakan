import { useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Studently } from "@/constants/theme";
import {
  fetchInventory,
  inventoryError,
  inventoryKey,
  saveInventory,
} from "@/features/listings/hostInventory";
import { bedsAvailableToast } from "@/lib/bedsAvailability";
import { publishListingFeedback } from "@/features/saved/savedToast";
import type { Listing } from "@/types/listing";

type BedCounts = Pick<Listing, "unitType" | "bedsTotal" | "bedsAvailable" | "inventoryNeedsConfirmation">;

export function hasEditableBedCount<T extends BedCounts>(listing: T): listing is T & { bedsAvailable: number; bedsTotal: number } {
  return listing.unitType === "shared_bed" && !listing.inventoryNeedsConfirmation &&
    listing.bedsAvailable != null && listing.bedsTotal != null && listing.bedsTotal > 0;
}

type Props = {
  listing: BedCounts & Pick<Listing, "id" | "inventoryVersion">;
  dense?: boolean;
  disabled?: boolean;
};

/**
 * Quick beds available stepper for shared-room listings.
 * Saves immediately via inventory PATCH — no re-edit, review, or renewal.
 */
export function HostBedsControl({ listing, dense = false, disabled = false }: Props) {
  const { styles: resolveStyles } = useDesktopDesign();
  const s = resolveStyles(base);
  const client = useQueryClient();
  const saving = useRef(false);
  const [pendingCount, setPendingCount] = useState<number | null>(null);

  if (!hasEditableBedCount(listing)) return null;
  const { id, bedsTotal: total, bedsAvailable: available, inventoryVersion } = listing;
  const busy = pendingCount !== null;
  const count = pendingCount ?? available;
  const longCount = total > 999;

  async function change(next: number) {
    if (disabled || saving.current || next === available) return;
    if (next < 0 || next > total) return;
    saving.current = true;
    setPendingCount(next);
    try {
      const source = inventoryVersion == null ? await fetchInventory(id) : { id, inventoryVersion };
      const result = await saveInventory(source, { bedsAvailable: next });
      client.setQueryData(inventoryKey(id), result);
      client.setQueryData<Listing[]>(["listings", "mine"], (current) =>
        current?.map((unit) =>
          unit.id === id
            ? {
                ...unit,
                bedsTotal: result.bedsTotal,
                bedsAvailable: result.bedsAvailable,
                inventoryVersion: result.inventoryVersion,
                availability: result.availability,
              }
            : unit,
        ),
      );
      void client.invalidateQueries({ queryKey: ["unit-auto-renew"] });
      publishListingFeedback(
        `beds:${id}`,
        bedsAvailableToast(Number(result.bedsAvailable), result.bedsTotal ?? total),
      );
    } catch (error) {
      publishListingFeedback(`beds:${id}`, inventoryError(error));
    } finally {
      void client.invalidateQueries({ queryKey: ["listings"] });
      void client.invalidateQueries({ queryKey: ["host-inventory"] });
      saving.current = false;
      setPendingCount(null);
    }
  }

  return (
    <View style={s.wrap} accessibilityState={{ busy }} testID={`host-beds-${id}`}>
      <Text style={s.label}>Beds available</Text>
      <View style={[s.stepper, dense && s.denseStepper]}>
        <BedCountButton direction="decrease" dense={dense} disabled={disabled || busy || count <= 0} onPress={() => void change(available - 1)} />
        <Text
          style={[s.count, longCount && s.longCount, busy && s.savingCount]}
          accessibilityLiveRegion="polite"
          accessibilityLabel={`${count} of ${total} beds available`}
        >
          {longCount ? `${count}\n/ ${total}` : `${count} of ${total}`}
        </Text>
        <BedCountButton direction="increase" dense={dense} disabled={disabled || busy || count >= total} onPress={() => void change(available + 1)} />
      </View>
    </View>
  );
}

function BedCountButton({ direction, dense, disabled, onPress }: {
  direction: "decrease" | "increase";
  dense: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const { size, styles: resolveStyles } = useDesktopDesign();
  const s = resolveStyles(base);
  const decrease = direction === "decrease";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={decrease ? "Decrease beds available" : "Increase beds available"}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={(event) => { event.stopPropagation(); onPress(); }}
      style={(state) => {
        const { hovered, focused } = state as typeof state & { hovered?: boolean; focused?: boolean };
        return [
          s.button, dense && s.denseButton, decrease ? s.decrease : s.increase,
          !disabled && hovered && s.hover, state.pressed && s.pressed,
          Platform.OS === "web" && focused && s.focused,
        ];
      }}
    >
      <Ionicons name={decrease ? "remove" : "add"} size={size(16)} color={disabled ? Studently.color.inkFaint : Studently.color.ink} />
    </Pressable>
  );
}

const base = StyleSheet.create({
  wrap: { gap: 4, alignSelf: "flex-start", maxWidth: "100%" },
  label: {
    fontFamily: Studently.type.body,
    fontSize: 13,
    lineHeight: 18,
    color: Studently.color.inkMuted,
  },
  stepper: {
    width: 152,
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: Studently.color.border,
    borderRadius: 8,
    backgroundColor: Studently.color.surface,
  },
  denseStepper: { width: 124 },
  count: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 2,
    paddingVertical: 3,
    fontFamily: Studently.type.bodySemi,
    fontVariant: ["tabular-nums"],
    fontSize: 14,
    lineHeight: 17,
    textAlign: "center",
    color: Studently.color.ink,
  },
  longCount: { fontSize: 12 },
  savingCount: { color: Studently.color.inkMuted },
  button: {
    width: 44,
    minHeight: 44,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    borderColor: Studently.color.border,
  },
  denseButton: { width: 34, minHeight: 34 },
  decrease: { borderRightWidth: 1, borderTopLeftRadius: 7, borderBottomLeftRadius: 7 },
  increase: { borderLeftWidth: 1, borderTopRightRadius: 7, borderBottomRightRadius: 7 },
  hover: { backgroundColor: Studently.color.surfaceMuted },
  pressed: { backgroundColor: Studently.color.border },
  focused: {
    outlineWidth: 2,
    outlineStyle: "solid",
    outlineColor: Studently.color.primary,
    outlineOffset: -2,
  },
});
