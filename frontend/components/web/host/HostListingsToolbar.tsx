import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Studently } from "@/constants/theme";
import { MaintenanceReadOnlyNotice } from "@/components/network/MaintenanceNotice";
import { openNewCreateListing } from "@/features/auth/useEnsureSession";
import { useServiceStatus } from "@/features/network/ServiceStatusProvider";

export type HostListingsLayout = "grid" | "list";

export const CREATE_LISTING_CAP_MESSAGE =
  "You already have 2 listings in progress. Finish or remove one to start another.";

type Props = {
  layout: HostListingsLayout;
  onLayoutChange: (layout: HostListingsLayout) => void;
  createDisabled?: boolean;
};

export function HostListingsLayoutButton({
  layout,
  onLayoutChange,
}: {
  layout: HostListingsLayout;
  onLayoutChange: (layout: HostListingsLayout) => void;
}) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const options = [
    { value: "grid", label: "Grid view", icon: "grid-outline" },
    { value: "list", label: "List view", icon: "reorder-three-outline" },
  ] as const;
  return (
    <View style={styles.segment} accessibilityRole="radiogroup" accessibilityLabel="Listing layout">
      {options.map((option) => {
        const selected = layout === option.value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: selected }}
            onPress={() => onLayoutChange(option.value)}
            style={({ pressed }) => [styles.segmentItem, selected && styles.segmentSelected, pressed && !selected && styles.pressed]}
          >
            <Ionicons
              name={option.icon}
              size={designSize(18)}
              color={selected ? "#A82D36" : Studently.color.inkMuted}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

export function HostListingsToolbar({
  layout,
  onLayoutChange,
  createDisabled = false,
}: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const router = useRouter();
  const { isMaintenance } = useServiceStatus();
  const blocked = createDisabled || isMaintenance;

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Text style={styles.title}>Your listings</Text>
        <View style={styles.actions}>
          <HostListingsLayoutButton layout={layout} onLayoutChange={onLayoutChange} />
          <View
            {...(Platform.OS === "web" && blocked
              ? {
                  title: isMaintenance
                    ? "Posting and editing are paused during maintenance."
                    : CREATE_LISTING_CAP_MESSAGE,
                }
              : null)}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isMaintenance
                  ? "Posting is paused during maintenance"
                  : createDisabled
                    ? CREATE_LISTING_CAP_MESSAGE
                    : "Create listing"
              }
              accessibilityState={{ disabled: blocked }}
              disabled={blocked}
              onPress={() => {
                if (blocked) return;
                openNewCreateListing(router);
              }}
              style={({ pressed }) => [
                styles.iconBtn,
                pressed && !blocked && styles.pressed,
                blocked && styles.disabled,
              ]}
            >
              <Ionicons name="add" size={designSize(20)} color={Studently.color.ink} />
            </Pressable>
          </View>
        </View>
      </View>
      {isMaintenance ? (
        <MaintenanceReadOnlyNotice compact />
      ) : createDisabled ? (
        <Text style={styles.hint} accessibilityRole="text">
          {CREATE_LISTING_CAP_MESSAGE}
        </Text>
      ) : null}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  wrap: {
    marginBottom: 20,
    gap: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 24,
    color: Studently.color.ink,
    letterSpacing: -0.4,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#DDDDDD",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    cursor: "pointer",
  },
  pressed: {
    opacity: 0.88,
    backgroundColor: "#F8FAFC",
  },
  segment: {
    flexDirection: "row",
    padding: 3,
    gap: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#D9DDE3",
    backgroundColor: "#FFFFFF",
  },
  segmentItem: {
    width: 40,
    height: 36,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
  },
  segmentSelected: {
    backgroundColor: "#FDECEE",
  },
  disabled: {
    opacity: 0.4,
    cursor: "default",
  },
  hint: {
    alignSelf: "flex-end",
    maxWidth: 320,
    fontFamily: Studently.type.body,
    fontSize: 13,
    lineHeight: 18,
    color: Studently.color.inkMuted,
    textAlign: "right",
  },
});
