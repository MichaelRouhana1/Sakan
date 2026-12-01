import { Ionicons } from "@expo/vector-icons";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type ListRenderItemInfo,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LText } from "@/components/lister/Typography";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { MAX_LISTING_AREAS } from "@/constants/areas";
import { Studently } from "@/constants/theme";
import type {
  LocationTreeDistrict,
  LocationTreeGovernorate,
  LocationTreePlace,
  SearchLocationOption,
} from "@/features/search/types";
import {
  useDistrictLocations,
  useFilterLocationSearch,
  useLocationTree,
} from "@/features/search/useSearchLocations";

export type LocationFilterSelection = {
  areas: string[];
  districts: string[];
  governorates: string[];
};

type DrillLevel =
  | { kind: "root" }
  | { kind: "beirut"; gov: LocationTreeGovernorate }
  | { kind: "governorate"; gov: LocationTreeGovernorate }
  | { kind: "district"; gov: LocationTreeGovernorate; district: LocationTreeDistrict };

type Props = {
  selection: LocationFilterSelection;
  onChange: (next: LocationFilterSelection) => void;
  /** popover = desktop FindFilterBar dropdown; inline = dialog/rail; sheet = mobile full-screen sheet */
  mode?: "popover" | "inline" | "sheet";
  testIDPrefix?: string;
};

type RowItem =
  | { rowKind: "header"; id: string; title: string; count?: number }
  | {
      rowKind: "place";
      id: string;
      canonicalArea: string;
      label: string;
      secondary?: string;
      listingCount: number;
      popular?: boolean;
    };

export function countLocationSelections(sel: LocationFilterSelection): number {
  return sel.governorates.length + sel.districts.length + sel.areas.length;
}

export function resolveLocationChipLabels(
  sel: LocationFilterSelection,
  governorates: LocationTreeGovernorate[],
): { kind: "governorate" | "district" | "area"; id: string; label: string }[] {
  const govMap = new Map(governorates.map((g) => [g.id, g.label.en]));
  const distMap = new Map<string, string>();
  for (const g of governorates) {
    for (const d of g.districts) distMap.set(d.id, d.label.en);
  }
  const chips: { kind: "governorate" | "district" | "area"; id: string; label: string }[] = [];
  for (const id of sel.governorates) {
    const name = govMap.get(id) ?? id.replace(/^gov:/, "").replace(/-/g, " ");
    chips.push({ kind: "governorate", id, label: `All of ${name}` });
  }
  for (const id of sel.districts) {
    const name = distMap.get(id) ?? id.replace(/^dist:/, "").replace(/-/g, " ");
    chips.push({ kind: "district", id, label: `All of ${name}` });
  }
  for (const area of sel.areas) {
    chips.push({ kind: "area", id: area, label: area });
  }
  return chips;
}

export function formatLocationFilterSummary(
  sel: LocationFilterSelection,
  governorates: LocationTreeGovernorate[],
  fallback = "Area",
): string {
  const total = countLocationSelections(sel);
  if (total === 0) return fallback;
  const chips = resolveLocationChipLabels(sel, governorates);
  const first = chips[0]?.label.replace(/^All of /, "") ?? fallback;
  if (total === 1) return first;
  return `${first} +${total - 1}`;
}

function toggleValue(list: string[], value: string, max: number): string[] {
  if (list.includes(value)) return list.filter((item) => item !== value);
  if (list.length >= max) return list;
  return [...list, value];
}

const webPointer = Platform.OS === "web" ? ({ cursor: "pointer" } as ViewStyle) : {};

function CountBadge({
  count,
  selected,
}: {
  count: number;
  selected?: boolean;
}) {
  const { styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const hasListings = count > 0;
  return (
    <View
      style={[
        styles.countBadge,
        hasListings && styles.countBadgeActive,
        selected && styles.countBadgeSelected,
      ]}
    >
      <LText
        variant="caption"
        style={[
          styles.countText,
          hasListings && styles.countTextActive,
          selected && styles.countTextSelected,
        ]}
      >
        {count}
      </LText>
    </View>
  );
}

function Checkbox({ checked }: { checked: boolean }) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  return (
    <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
      {checked ? (
        <Ionicons name="checkmark" size={designSize(12)} color="#FFFFFF" />
      ) : null}
    </View>
  );
}

export function LocationFilterPicker({
  selection,
  onChange,
  mode = "popover",
  testIDPrefix = "loc-filter",
}: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);

  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<DrillLevel>({ kind: "root" });

  const treeQuery = useLocationTree(true);
  const governorates = treeQuery.data?.governorates ?? [];
  const activeDistrictId = level.kind === "district" ? level.district.id : null;
  const districtQuery = useDistrictLocations(activeDistrictId);
  const searchQuery = useFilterLocationSearch(query, true);

  const trimmedQuery = query.trim();
  const isSearching = trimmedQuery.length > 0;

  const chips = useMemo(
    () => resolveLocationChipLabels(selection, governorates),
    [selection, governorates],
  );

  const toggleGov = useCallback(
    (govId: string) => {
      onChange({
        ...selection,
        governorates: toggleValue(selection.governorates, govId, 8),
      });
    },
    [onChange, selection],
  );

  const toggleDist = useCallback(
    (distId: string) => {
      onChange({
        ...selection,
        districts: toggleValue(selection.districts, distId, 26),
      });
    },
    [onChange, selection],
  );

  const toggleArea = useCallback(
    (canonicalArea: string) => {
      onChange({
        ...selection,
        areas: toggleValue(selection.areas, canonicalArea, MAX_LISTING_AREAS),
      });
    },
    [onChange, selection],
  );

  const removeChip = useCallback(
    (chip: { kind: "governorate" | "district" | "area"; id: string }) => {
      if (chip.kind === "governorate") toggleGov(chip.id);
      else if (chip.kind === "district") toggleDist(chip.id);
      else toggleArea(chip.id);
    },
    [toggleArea, toggleDist, toggleGov],
  );

  const toggleSearchItem = useCallback(
    (item: SearchLocationOption) => {
      if (item.kind === "governorate") toggleGov(item.id);
      else if (item.kind === "district") toggleDist(item.id);
      else toggleArea(item.canonicalArea);
    },
    [toggleArea, toggleDist, toggleGov],
  );

  const isSearchItemSelected = useCallback(
    (item: SearchLocationOption): boolean => {
      if (item.kind === "governorate") return selection.governorates.includes(item.id);
      if (item.kind === "district") return selection.districts.includes(item.id);
      return selection.areas.includes(item.canonicalArea);
    },
    [selection],
  );

  const goBack = useCallback(() => {
    setLevel((prev) => {
      if (prev.kind === "district") return { kind: "governorate", gov: prev.gov };
      return { kind: "root" };
    });
  }, []);

  // Build virtualized rows for Beirut neighborhoods or District (Popular + All towns A–Z)
  const placeRows = useMemo<RowItem[]>(() => {
    if (level.kind === "beirut") {
      const out: RowItem[] = [];
      const popular = level.gov.popularNeighborhoods;
      if (popular.length > 0) {
        out.push({ rowKind: "header", id: "hdr-popular-beirut", title: "Popular", count: popular.length });
        for (const p of popular) {
          out.push({
            rowKind: "place",
            id: `pop-${p.id}`,
            canonicalArea: p.canonicalArea,
            label: p.label.en,
            listingCount: p.listingCount,
            popular: true,
          });
        }
      }
      out.push({
        rowKind: "header",
        id: "hdr-all-beirut",
        title: "All neighborhoods (A–Z)",
        count: level.gov.neighborhoods.length,
      });
      for (const p of level.gov.neighborhoods) {
        out.push({
          rowKind: "place",
          id: p.id,
          canonicalArea: p.canonicalArea,
          label: p.label.en,
          listingCount: p.listingCount,
        });
      }
      return out;
    }

    if (level.kind === "district" && districtQuery.data) {
      const out: RowItem[] = [];
      const popular = districtQuery.data.popular ?? [];
      if (popular.length > 0) {
        out.push({ rowKind: "header", id: "hdr-popular-dist", title: "Popular", count: popular.length });
        for (const p of popular) {
          out.push({
            rowKind: "place",
            id: `pop-${p.id}`,
            canonicalArea: p.canonicalArea,
            label: p.label.en,
            listingCount: p.listingCount ?? 0,
            popular: true,
          });
        }
      }
      out.push({
        rowKind: "header",
        id: "hdr-all-dist",
        title: "All towns (A–Z)",
        count: districtQuery.data.items.length,
      });
      for (const p of districtQuery.data.items) {
        out.push({
          rowKind: "place",
          id: p.id,
          canonicalArea: p.canonicalArea,
          label: p.label.en,
          listingCount: p.listingCount ?? 0,
        });
      }
      return out;
    }
    return [];
  }, [level, districtQuery.data]);

  const listStyle =
    mode === "sheet"
      ? styles.sheetList
      : mode === "popover"
        ? styles.popoverList
        : styles.inlineList;

  const levelWrapStyle =
    mode === "sheet"
      ? [styles.levelWrap, styles.levelWrapSheet]
      : styles.levelWrap;

  const renderPlaceRow = useCallback(
    ({ item }: ListRenderItemInfo<RowItem>) => {
      if (item.rowKind === "header") {
        return (
          <View style={styles.sectionDivider}>
            <LText variant="caption" style={styles.sectionDividerText}>
              {item.title}
            </LText>
            {item.count != null ? (
              <LText variant="caption" style={styles.sectionDividerCount}>
                {item.count}
              </LText>
            ) : null}
          </View>
        );
      }
      const checked = selection.areas.includes(item.canonicalArea);
      return (
        <Pressable
          testID={`${testIDPrefix}-place-${item.canonicalArea.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
          accessibilityRole="checkbox"
          accessibilityLabel={`${item.label}, ${item.listingCount} listings`}
          accessibilityState={{ checked }}
          onPress={() => toggleArea(item.canonicalArea)}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
            styles.row,
            hovered && !checked && styles.rowHover,
            checked && styles.rowSelected,
            pressed && styles.pressed,
          ]}
        >
          <Checkbox checked={checked} />
          <View style={styles.rowCopy}>
            <LText
              variant="caption"
              numberOfLines={1}
              style={[styles.rowTitle, checked && styles.rowTitleSelected]}
            >
              {item.label}
            </LText>
          </View>
          <CountBadge count={item.listingCount} selected={checked} />
        </Pressable>
      );
    },
    [selection.areas, styles, testIDPrefix, toggleArea],
  );

  const renderSearchRow = useCallback(
    ({ item }: ListRenderItemInfo<SearchLocationOption>) => {
      const checked = isSearchItemSelected(item);
      const isRegion = item.kind === "governorate" || item.kind === "district";
      const count = item.listingCount ?? 0;
      const secondary =
        item.kind === "governorate"
          ? "Governorate"
          : item.kind === "district"
            ? `District · ${item.secondaryLabel.en}`
            : item.secondaryLabel.en;
      return (
        <Pressable
          testID={`${testIDPrefix}-search-${item.id}`}
          accessibilityRole="checkbox"
          accessibilityLabel={`${item.label.en}, ${secondary}, ${count} listings`}
          accessibilityState={{ checked }}
          onPress={() => toggleSearchItem(item)}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
            styles.row,
            hovered && !checked && styles.rowHover,
            checked && styles.rowSelected,
            pressed && styles.pressed,
          ]}
        >
          <Checkbox checked={checked} />
          <View style={styles.rowCopy}>
            <View style={styles.rowInlineCopy}>
              <LText
                variant="caption"
                numberOfLines={1}
                style={[styles.rowTitle, checked && styles.rowTitleSelected]}
              >
                {isRegion ? `All of ${item.label.en}` : item.label.en}
              </LText>
              <LText variant="caption" numberOfLines={1} style={styles.rowSecondary}>
                · {secondary}
              </LText>
            </View>
          </View>
          <CountBadge count={count} selected={checked} />
        </Pressable>
      );
    },
    [isSearchItemSelected, styles, testIDPrefix, toggleSearchItem],
  );

  const chipsContent = chips.map((chip) => (
    <Pressable
      key={`${chip.kind}:${chip.id}`}
      testID={`${testIDPrefix}-chip-${chip.id}`}
      accessibilityRole="button"
      accessibilityLabel={`Remove ${chip.label}`}
      onPress={() => removeChip(chip)}
      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
        styles.chip,
        (hovered || pressed) && styles.chipHover,
      ]}
    >
      <LText variant="caption" numberOfLines={1} style={styles.chipText}>
        {chip.label}
      </LText>
      <Ionicons
        name="close"
        size={designSize(13)}
        color={Studently.color.primaryDeep}
      />
    </Pressable>
  ));

  return (
    <View
      style={[
        styles.container,
        mode === "popover" && styles.containerPopover,
        mode === "sheet" && styles.containerSheet,
      ]}
      testID={`${testIDPrefix}-root`}
    >
      {/* Top search bar */}
      <View style={styles.searchWrap}>
        <Ionicons
          name="search-outline"
          size={designSize(16)}
          color={Studently.color.inkMuted}
        />
        <TextInput
          testID={`${testIDPrefix}-search-input`}
          value={query}
          onChangeText={setQuery}
          placeholder="Search town, area, district or governorate…"
          placeholderTextColor={Studently.color.inkFaint}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Search locations"
          style={styles.searchInput}
        />
        {searchQuery.isFetching || searchQuery.isDebouncing ? (
          <ActivityIndicator size="small" color={Studently.color.inkMuted} />
        ) : query ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear location search"
            onPress={() => setQuery("")}
            hitSlop={8}
            style={styles.clearIconBtn}
          >
            <Ionicons
              name="close-circle"
              size={designSize(16)}
              color={Studently.color.inkMuted}
            />
          </Pressable>
        ) : null}
      </View>

      {/* Selected chips tray */}
      {chips.length > 0 ? (
        mode === "popover" ? (
          <ScrollView
            style={styles.chipsScrollPopover}
            contentContainerStyle={styles.chipsTray}
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
            testID={`${testIDPrefix}-selected-chips`}
          >
            {chipsContent}
          </ScrollView>
        ) : (
          <View style={styles.chipsTray} testID={`${testIDPrefix}-selected-chips`}>
            {chipsContent}
          </View>
        )
      ) : null}

      {/* Mode 1: Alias-powered search across all 1,585+ places + districts + governorates */}
      {isSearching ? (
        <FlatList
          testID={`${testIDPrefix}-search-list`}
          data={searchQuery.items}
          keyExtractor={(item) => item.id}
          renderItem={renderSearchRow}
          style={listStyle}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator
          initialNumToRender={16}
          ListEmptyComponent={
            searchQuery.isLoading || searchQuery.isDebouncing ? (
              <View style={styles.stateBox}>
                <ActivityIndicator size="small" color={Studently.color.primary} />
                <LText variant="caption" tone="muted">
                  Searching Lebanon…
                </LText>
              </View>
            ) : (
              <View style={styles.stateBox}>
                <LText variant="caption" tone="muted">
                  No places match “{trimmedQuery}”.
                </LText>
              </View>
            )
          }
        />
      ) : level.kind === "root" ? (
        /* Level 0: 8 Governorates (Beirut first, then A–Z) */
        <ScrollView
          testID={`${testIDPrefix}-level-governorates`}
          style={listStyle}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator
        >
          {treeQuery.isLoading ? (
            <View style={styles.stateBox}>
              <ActivityIndicator size="small" color={Studently.color.primary} />
              <LText variant="caption" tone="muted">
                Loading Lebanon locations…
              </LText>
            </View>
          ) : treeQuery.isError ? (
            <View style={styles.stateBox}>
              <LText variant="caption" tone="muted">
                Couldn’t load locations.
              </LText>
              <Pressable onPress={() => void treeQuery.refetch()} style={styles.retryBtn}>
                <LText variant="caption" style={styles.retryText}>
                  Retry
                </LText>
              </Pressable>
            </View>
          ) : (
            <>
              <View style={styles.sectionDivider}>
                <LText variant="caption" style={styles.sectionDividerText}>
                  Governorates
                </LText>
                <LText variant="caption" style={styles.sectionDividerCount}>
                  {governorates.length}
                </LText>
              </View>
              {governorates.map((gov) => {
                const govSelected = selection.governorates.includes(gov.id);
                const childDistrictSelected = gov.districts.some((d) =>
                  selection.districts.includes(d.id),
                );
                const beirutAreaSelected =
                  gov.isBeirut &&
                  gov.neighborhoods.some((n) => selection.areas.includes(n.canonicalArea));
                const hasSelection = govSelected || childDistrictSelected || beirutAreaSelected;
                return (
                  <Pressable
                    key={gov.id}
                    testID={`${testIDPrefix}-gov-${gov.slug}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${gov.label.en}, ${gov.listingCount} listings`}
                    onPress={() =>
                      setLevel(
                        gov.isBeirut
                          ? { kind: "beirut", gov }
                          : { kind: "governorate", gov },
                      )
                    }
                    style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                      styles.row,
                      hovered && styles.rowHover,
                      hasSelection && styles.rowSelectedSoft,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.rowCopy}>
                      <LText
                        variant="caption"
                        numberOfLines={1}
                        style={[styles.rowTitle, hasSelection && styles.rowTitleSelected]}
                      >
                        {gov.label.en}
                      </LText>
                      <LText variant="caption" numberOfLines={1} style={styles.rowSubMeta}>
                        {gov.isBeirut
                          ? `${gov.neighborhoods.length} neighborhoods`
                          : `${gov.districts.length} ${gov.districts.length === 1 ? "district" : "districts"}`}
                      </LText>
                    </View>
                    <View style={styles.rowRight}>
                      <CountBadge count={gov.listingCount} selected={govSelected} />
                      <Ionicons
                        name="chevron-forward"
                        size={designSize(16)}
                        color={Studently.color.inkFaint}
                      />
                    </View>
                  </Pressable>
                );
              })}
            </>
          )}
        </ScrollView>
      ) : level.kind === "governorate" ? (
        /* Level 1: Governorate -> "All of <Governorate>" + Districts A–Z */
        <View style={levelWrapStyle} testID={`${testIDPrefix}-level-districts`}>
          <Pressable
            testID={`${testIDPrefix}-back`}
            accessibilityRole="button"
            accessibilityLabel="Back to governorates"
            onPress={goBack}
            style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
              styles.backBar,
              (hovered || pressed) && styles.backBarHover,
            ]}
          >
            <Ionicons
              name="arrow-back"
              size={designSize(17)}
              color={Studently.color.ink}
            />
            <View style={styles.backCopy}>
              <LText variant="caption" style={styles.backCrumb}>
                Lebanon
              </LText>
              <LText variant="subtitle" numberOfLines={1} style={styles.backTitle}>
                {level.gov.label.en}
              </LText>
            </View>
          </Pressable>

          <ScrollView
            style={listStyle}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator
          >
            {/* All of <Governorate> */}
            {(() => {
              const allChecked = selection.governorates.includes(level.gov.id);
              return (
                <Pressable
                  testID={`${testIDPrefix}-all-${level.gov.id}`}
                  accessibilityRole="checkbox"
                  accessibilityLabel={`All of ${level.gov.label.en}, ${level.gov.listingCount} listings`}
                  accessibilityState={{ checked: allChecked }}
                  onPress={() => toggleGov(level.gov.id)}
                  style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                    styles.allOfRow,
                    hovered && !allChecked && styles.rowHover,
                    allChecked && styles.rowSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <Checkbox checked={allChecked} />
                  <View style={styles.rowCopy}>
                    <LText
                      variant="caption"
                      numberOfLines={1}
                      style={[styles.allOfTitle, allChecked && styles.rowTitleSelected]}
                    >
                      All of {level.gov.label.en}
                    </LText>
                  </View>
                  <CountBadge count={level.gov.listingCount} selected={allChecked} />
                </Pressable>
              );
            })()}

            <View style={styles.sectionDivider}>
              <LText variant="caption" style={styles.sectionDividerText}>
                Districts (A–Z)
              </LText>
              <LText variant="caption" style={styles.sectionDividerCount}>
                {level.gov.districts.length}
              </LText>
            </View>

            {level.gov.districts.map((dist) => {
              const distChecked = selection.districts.includes(dist.id);
              return (
                <Pressable
                  key={dist.id}
                  testID={`${testIDPrefix}-dist-${dist.slug}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${dist.label.en}, ${dist.listingCount} listings`}
                  onPress={() =>
                    setLevel({ kind: "district", gov: level.gov, district: dist })
                  }
                  style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                    styles.row,
                    hovered && styles.rowHover,
                    distChecked && styles.rowSelectedSoft,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.rowCopy}>
                    <LText
                      variant="caption"
                      numberOfLines={1}
                      style={[styles.rowTitle, distChecked && styles.rowTitleSelected]}
                    >
                      {dist.label.en}
                    </LText>
                    <LText variant="caption" numberOfLines={1} style={styles.rowSubMeta}>
                      {dist.placeCount} towns
                    </LText>
                  </View>
                  <View style={styles.rowRight}>
                    <CountBadge count={dist.listingCount} selected={distChecked} />
                    <Ionicons
                      name="chevron-forward"
                      size={designSize(16)}
                      color={Studently.color.inkFaint}
                    />
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : level.kind === "beirut" ? (
        /* Level 1B: Beirut (skips districts -> "All of Beirut" + Popular + Neighborhoods A–Z) */
        <View style={levelWrapStyle} testID={`${testIDPrefix}-level-beirut`}>
          <Pressable
            testID={`${testIDPrefix}-back`}
            accessibilityRole="button"
            accessibilityLabel="Back to governorates"
            onPress={goBack}
            style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
              styles.backBar,
              (hovered || pressed) && styles.backBarHover,
            ]}
          >
            <Ionicons
              name="arrow-back"
              size={designSize(17)}
              color={Studently.color.ink}
            />
            <View style={styles.backCopy}>
              <LText variant="caption" style={styles.backCrumb}>
                Lebanon
              </LText>
              <LText variant="subtitle" numberOfLines={1} style={styles.backTitle}>
                Beirut
              </LText>
            </View>
          </Pressable>

          {(() => {
            const allChecked = selection.governorates.includes(level.gov.id);
            return (
              <Pressable
                testID={`${testIDPrefix}-all-${level.gov.id}`}
                accessibilityRole="checkbox"
                accessibilityLabel={`All of Beirut, ${level.gov.listingCount} listings`}
                accessibilityState={{ checked: allChecked }}
                onPress={() => toggleGov(level.gov.id)}
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                  styles.allOfRow,
                  hovered && !allChecked && styles.rowHover,
                  allChecked && styles.rowSelected,
                  pressed && styles.pressed,
                ]}
              >
                <Checkbox checked={allChecked} />
                <View style={styles.rowCopy}>
                  <LText
                    variant="caption"
                    numberOfLines={1}
                    style={[styles.allOfTitle, allChecked && styles.rowTitleSelected]}
                  >
                    All of Beirut
                  </LText>
                </View>
                <CountBadge count={level.gov.listingCount} selected={allChecked} />
              </Pressable>
            );
          })()}

          <FlatList
            testID={`${testIDPrefix}-beirut-list`}
            data={placeRows}
            keyExtractor={(item) => item.id}
            renderItem={renderPlaceRow}
            style={listStyle}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator
            initialNumToRender={18}
          />
        </View>
      ) : (
        /* Level 2: District -> "All of <District>" + Popular + All Towns A–Z */
        <View style={levelWrapStyle} testID={`${testIDPrefix}-level-towns`}>
          <Pressable
            testID={`${testIDPrefix}-back`}
            accessibilityRole="button"
            accessibilityLabel={`Back to ${level.gov.label.en}`}
            onPress={goBack}
            style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
              styles.backBar,
              (hovered || pressed) && styles.backBarHover,
            ]}
          >
            <Ionicons
              name="arrow-back"
              size={designSize(17)}
              color={Studently.color.ink}
            />
            <View style={styles.backCopy}>
              <LText variant="caption" style={styles.backCrumb}>
                {level.gov.label.en}
              </LText>
              <LText variant="subtitle" numberOfLines={1} style={styles.backTitle}>
                {level.district.label.en}
              </LText>
            </View>
          </Pressable>

          {(() => {
            const allChecked = selection.districts.includes(level.district.id);
            return (
              <Pressable
                testID={`${testIDPrefix}-all-${level.district.id}`}
                accessibilityRole="checkbox"
                accessibilityLabel={`All of ${level.district.label.en}, ${level.district.listingCount} listings`}
                accessibilityState={{ checked: allChecked }}
                onPress={() => toggleDist(level.district.id)}
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                  styles.allOfRow,
                  hovered && !allChecked && styles.rowHover,
                  allChecked && styles.rowSelected,
                  pressed && styles.pressed,
                ]}
              >
                <Checkbox checked={allChecked} />
                <View style={styles.rowCopy}>
                  <LText
                    variant="caption"
                    numberOfLines={1}
                    style={[styles.allOfTitle, allChecked && styles.rowTitleSelected]}
                  >
                    All of {level.district.label.en}
                  </LText>
                </View>
                <CountBadge count={level.district.listingCount} selected={allChecked} />
              </Pressable>
            );
          })()}

          {districtQuery.isLoading ? (
            <View style={styles.stateBox}>
              <ActivityIndicator size="small" color={Studently.color.primary} />
              <LText variant="caption" tone="muted">
                Loading towns…
              </LText>
            </View>
          ) : (
            <FlatList
              testID={`${testIDPrefix}-towns-list`}
              data={placeRows}
              keyExtractor={(item) => item.id}
              renderItem={renderPlaceRow}
              style={listStyle}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator
              initialNumToRender={18}
              maxToRenderPerBatch={24}
              windowSize={5}
            />
          )}
        </View>
      )}
    </View>
  );
}

/** Mobile full-screen drill-down location sheet with Done/Clear footer. */
export function LocationFilterSheet({
  visible,
  selection,
  onChange,
  onClose,
  testIDPrefix = "mobile-loc-filter",
}: {
  visible: boolean;
  selection: LocationFilterSelection;
  onChange: (next: LocationFilterSelection) => void;
  onClose: () => void;
  testIDPrefix?: string;
}) {
  const insets = useSafeAreaInsets();
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const totalSelected = countLocationSelections(selection);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View
        testID="mobile-location-filter-sheet"
        style={[
          styles.sheetShell,
          {
            paddingTop: Math.max(insets.top, 12),
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        <View style={styles.sheetHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close area picker"
            onPress={onClose}
            hitSlop={8}
            style={styles.sheetCloseBtn}
          >
            <Ionicons name="close" size={designSize(22)} color={Studently.color.ink} />
          </Pressable>
          <LText variant="subtitle" style={styles.sheetHeaderTitle}>
            Choose areas
          </LText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear selected areas"
            disabled={totalSelected === 0}
            onPress={() => onChange({ areas: [], districts: [], governorates: [] })}
            hitSlop={8}
            style={styles.sheetResetBtn}
          >
            <LText
              variant="caption"
              style={[
                styles.sheetResetText,
                totalSelected === 0 && styles.sheetResetDisabled,
              ]}
            >
              Reset
            </LText>
          </Pressable>
        </View>

        <View style={styles.sheetBody}>
          <LocationFilterPicker
            selection={selection}
            onChange={onChange}
            mode="sheet"
            testIDPrefix={testIDPrefix}
          />
        </View>

        <View style={styles.sheetFooter}>
          <Pressable
            testID="mobile-location-filter-done"
            accessibilityRole="button"
            onPress={onClose}
            style={({ pressed }) => [styles.sheetDoneBtn, pressed && styles.pressed]}
          >
            <LText variant="label" style={styles.sheetDoneText}>
              {totalSelected > 0 ? `Done (${totalSelected} selected)` : "Done"}
            </LText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  container: {
    gap: 10,
  },
  containerPopover: {
    flexShrink: 1,
    minHeight: 0,
  },
  containerSheet: {
    flex: 1,
    minHeight: 0,
    gap: 10,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 42,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: Studently.color.surfaceMuted,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    color: Studently.color.ink,
    paddingVertical: 0,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null),
  },
  clearIconBtn: {
    padding: 2,
    ...webPointer,
  },
  chipsScrollPopover: {
    flexGrow: 0,
    flexShrink: 0,
    maxHeight: 74,
  },
  chipsTray: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    maxWidth: "100%",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Studently.color.primary,
    backgroundColor: Studently.color.primaryMist,
    ...webPointer,
  },
  chipHover: {
    opacity: 0.85,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: Studently.color.primaryDeep,
    flexShrink: 1,
  },
  popoverList: {
    flexShrink: 1,
    minHeight: 0,
    maxHeight: 310,
  },
  inlineList: {
    maxHeight: 340,
  },
  sheetList: {
    flex: 1,
    minHeight: 0,
  },
  levelWrap: {
    flexShrink: 1,
    minHeight: 0,
    gap: 4,
  },
  levelWrapSheet: {
    flex: 1,
    minHeight: 0,
  },
  backBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: Studently.color.surfaceMuted,
    ...webPointer,
  },
  backBarHover: {
    backgroundColor: "#E5E7EB",
  },
  backCopy: {
    flex: 1,
    minWidth: 0,
  },
  backCrumb: {
    fontSize: 11,
    color: Studently.color.inkMuted,
    lineHeight: 14,
  },
  backTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: Studently.color.ink,
    lineHeight: 19,
  },
  allOfRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 46,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Studently.color.border,
    backgroundColor: Studently.color.surface,
    marginTop: 4,
    marginBottom: 4,
    ...webPointer,
  },
  allOfTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: Studently.color.ink,
  },
  sectionDivider: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingTop: 10,
    paddingBottom: 6,
  },
  sectionDividerText: {
    fontSize: 11.5,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: Studently.color.inkMuted,
  },
  sectionDividerCount: {
    fontSize: 11.5,
    color: Studently.color.inkFaint,
    fontVariant: ["tabular-nums"],
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 46,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 9,
    ...webPointer,
  },
  rowHover: {
    backgroundColor: Studently.color.surfaceMuted,
  },
  rowSelected: {
    backgroundColor: Studently.color.primaryMist,
  },
  rowSelectedSoft: {
    backgroundColor: "#FFF5F6",
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  rowInlineCopy: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 5,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: "500",
    color: Studently.color.ink,
    flexShrink: 0,
  },
  rowTitleSelected: {
    fontWeight: "700",
    color: Studently.color.primaryDeep,
  },
  rowSecondary: {
    fontSize: 12.5,
    color: Studently.color.inkMuted,
    flexShrink: 1,
  },
  rowSubMeta: {
    fontSize: 12,
    color: Studently.color.inkMuted,
  },
  rowRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  checkbox: {
    width: 19,
    height: 19,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  checkboxChecked: {
    borderColor: Studently.color.primary,
    backgroundColor: Studently.color.primary,
  },
  countBadge: {
    minWidth: 24,
    height: 22,
    paddingHorizontal: 7,
    borderRadius: 999,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  countBadgeActive: {
    backgroundColor: "#F1F5F9",
  },
  countBadgeSelected: {
    backgroundColor: Studently.color.primary,
  },
  countText: {
    fontSize: 11.5,
    fontWeight: "600",
    color: Studently.color.inkFaint,
    fontVariant: ["tabular-nums"],
  },
  countTextActive: {
    color: Studently.color.ink,
  },
  countTextSelected: {
    color: "#FFFFFF",
  },
  stateBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 18,
  },
  retryBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    ...webPointer,
  },
  retryText: {
    color: Studently.color.primary,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.88,
  },

  /* Full-screen mobile sheet */
  sheetShell: {
    flex: 1,
    backgroundColor: Studently.color.surface,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Studently.color.border,
  },
  sheetCloseBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    ...webPointer,
  },
  sheetHeaderTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: Studently.color.ink,
  },
  sheetResetBtn: {
    minWidth: 44,
    height: 40,
    alignItems: "flex-end",
    justifyContent: "center",
    ...webPointer,
  },
  sheetResetText: {
    fontSize: 14,
    fontWeight: "700",
    color: Studently.color.primary,
  },
  sheetResetDisabled: {
    color: Studently.color.inkFaint,
  },
  sheetBody: {
    flex: 1,
    minHeight: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  sheetFooter: {
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Studently.color.border,
    backgroundColor: Studently.color.surface,
  },
  sheetDoneBtn: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: Studently.color.primary,
    alignItems: "center",
    justifyContent: "center",
    ...webPointer,
  },
  sheetDoneText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});
