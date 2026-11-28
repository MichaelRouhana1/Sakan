import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type ListRenderItemInfo,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useDesktopDesign, useLayoutWidth } from "@/components/ui/DesktopDesign";
import { LText } from "@/components/lister/Typography";
import { AreaDropdownPortal } from "@/components/listings/create/AreaDropdownPortal";
import { LockedCluster } from "@/components/listings/create/LockedCluster";
import { LocationPicker } from "@/components/listings/LocationPicker";
import { WizardCampusSearch } from "@/components/listings/create/WizardCampusSearch";
import {
  WizardFieldLabel,
  useWizardFieldInvalid,
} from "@/components/listings/create/WizardField";
import type { LebanonArea } from "@/constants/areas";
import { Lister } from "@/constants/listerTheme";
import { useListingForm } from "@/features/listings/forms/ListingFormContext";
import type { SearchLocationOption } from "@/features/search/types";
import {
  detectLocationFromPin,
  useSearchLocationByArea,
  useSearchLocations,
} from "@/features/search/useSearchLocations";
import { useUniversities } from "@/features/universities/useUniversities";
import { formatCampusWalkLine } from "@/lib/listingCardMeta";
import { useReducedMotion } from "@/lib/useReducedMotion";

function haversineMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) *
      Math.cos(toRad(b.lat)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function CreateStepLocation() {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const layoutWidth = useLayoutWidth();
  const sideBySide = layoutWidth >= 480;
  const reducedMotion = useReducedMotion();

  const { draft, patch } = useListingForm();
  const areaInvalid = useWizardFieldInvalid("area");
  const pinInvalid = useWizardFieldInvalid("pin");
  const campusInvalid = useWizardFieldInvalid("primaryCampusId");
  const [areaQuery, setAreaQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [focusedField, setFocusedField] = useState<"building" | "street" | "area" | null>(
    null,
  );
  const [detectedLocation, setDetectedLocation] = useState<SearchLocationOption | null>(null);
  const [dismissedDetectedKey, setDismissedDetectedKey] = useState<string | null>(null);

  const areaTriggerRef = useRef<View | null>(null);
  const areaSearchRef = useRef<TextInput | null>(null);

  const locationsQuery = useSearchLocations(areaQuery, dropdownOpen);
  const selectedAreaQuery = useSearchLocationByArea(draft.area);
  const campuses = useUniversities();
  const uni = (campuses.data ?? []).find((c) => c.id === draft.primaryCampusId);
  const walk =
    draft.pin.confirmed && uni?.lat != null && uni.lng != null
      ? formatCampusWalkLine(
          haversineMeters(
            { lat: draft.pin.lat, lng: draft.pin.lng },
            { lat: uni.lat, lng: uni.lng },
          ),
          uni.displayName ?? uni.name,
        )
      : null;

  useEffect(() => {
    if (!dropdownOpen || Platform.OS !== "web" || layoutWidth < 600) return;
    const frame = requestAnimationFrame(() => {
      areaSearchRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [dropdownOpen, layoutWidth]);

  // Suggest area from pin using PostGIS ST_Covers — never overwrite what the host picked.
  useEffect(() => {
    if (!draft.pin.confirmed || !Number.isFinite(draft.pin.lat) || !Number.isFinite(draft.pin.lng)) {
      setDetectedLocation(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      detectLocationFromPin(draft.pin.lat, draft.pin.lng, controller.signal)
        .then((loc) => {
          if (!controller.signal.aborted) {
            setDetectedLocation(loc);
          }
        })
        .catch(() => {
          // Ignore cancellations or out-of-bounds pins silently.
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [draft.pin.confirmed, draft.pin.lat, draft.pin.lng]);

  const closeDropdown = useCallback(() => {
    setDropdownOpen(false);
    setAreaQuery("");
  }, []);

  const trimmedQuery = areaQuery.trim();
  const isSearching = trimmedQuery.length > 0;
  const locations = locationsQuery.items;

  const selectedItem = useMemo(() => {
    const raw = draft.area?.trim();
    if (!raw) return null;
    if (
      selectedAreaQuery.data &&
      selectedAreaQuery.data.canonicalArea.toLowerCase() === raw.toLowerCase()
    ) {
      return selectedAreaQuery.data;
    }
    const lower = raw.toLowerCase();
    return (
      locations.find(
        (item) =>
          item.canonicalArea.toLowerCase() === lower ||
          item.label.en.toLowerCase() === lower,
      ) ?? null
    );
  }, [draft.area, selectedAreaQuery.data, locations]);

  const selectedLabel = selectedItem?.label.en ?? (draft.area?.trim() || null);
  const selectedSecondary = selectedItem?.secondaryLabel.en ?? null;
  const selectedTriggerSecondary =
    selectedSecondary && selectedSecondary !== selectedLabel ? selectedSecondary : null;

  const currentAreaLower = (draft.area ?? "").trim().toLowerCase();
  const detectedKey = detectedLocation ? `${detectedLocation.id}:${currentAreaLower}` : null;
  const pinCloseToSelected = Boolean(
    draft.pin.confirmed &&
      selectedItem?.center &&
      haversineMeters(
        { lat: draft.pin.lat, lng: draft.pin.lng },
        selectedItem.center,
      ) <= 1000,
  );
  const showPinSuggestion = Boolean(
    detectedLocation &&
      detectedLocation.canonicalArea.toLowerCase() !== currentAreaLower &&
      !pinCloseToSelected &&
      dismissedDetectedKey !== detectedKey,
  );

  const selectArea = useCallback(
    (item: SearchLocationOption) => {
      patch({ area: item.canonicalArea as LebanonArea });
      setAreaQuery("");
      setDropdownOpen(false);
    },
    [patch],
  );

  function submitAreaSearch() {
    if (!isSearching || locations.length === 0) return;
    const lower = trimmedQuery.toLowerCase();
    const exact = locations.find(
      (item) =>
        item.label.en.toLowerCase() === lower ||
        item.canonicalArea.toLowerCase() === lower,
    );
    if (exact) {
      selectArea(exact);
    } else if (locations.length === 1) {
      selectArea(locations[0]);
    }
  }

  const handleEndReached = useCallback(() => {
    if (locationsQuery.hasNextPage && !locationsQuery.isFetchingNextPage) {
      void locationsQuery.fetchNextPage();
    }
  }, [locationsQuery]);

  const renderLocationRow = useCallback(
    ({ item, index }: ListRenderItemInfo<SearchLocationOption>) => {
      const selected =
        currentAreaLower.length > 0 &&
        currentAreaLower === item.canonicalArea.toLowerCase();
      const secondary = item.secondaryLabel.en;
      const showSecondary = Boolean(secondary);
      return (
        <Pressable
          testID={`location-area-option-${item.slug}`}
          accessibilityRole="button"
          accessibilityLabel={
            showSecondary ? `${item.label.en}, ${secondary}` : item.label.en
          }
          accessibilityState={{ selected }}
          onPress={() => selectArea(item)}
          style={({
            pressed,
            hovered,
          }: {
            pressed: boolean;
            hovered?: boolean;
          }) => [
            styles.dirRow,
            index > 0 && styles.dirRowDivided,
            !reducedMotion && webTransition,
            hovered && !selected && styles.dirRowHover,
            selected && styles.dirRowSelected,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.dirRowCopy}>
            <LText
              variant="caption"
              numberOfLines={1}
              style={[
                styles.dirRowLabel,
                selected && styles.dirRowLabelSelected,
              ]}
            >
              {item.label.en}
            </LText>
            {showSecondary ? (
              <LText
                variant="caption"
                numberOfLines={1}
                style={styles.dirRowCity}
              >
                · {secondary}
              </LText>
            ) : null}
          </View>
          <View
            style={[
              styles.dirRadio,
              selected && styles.dirRadioSelected,
            ]}
          >
            {selected ? (
              <Ionicons
                name="checkmark"
                size={designSize(11)}
                color={Lister.color.surface}
              />
            ) : null}
          </View>
        </Pressable>
      );
    },
    [currentAreaLower, designSize, reducedMotion, selectArea, styles],
  );

  const keyExtractor = useCallback((item: SearchLocationOption) => item.id, []);

  return (
    <LockedCluster
      fields={[
        "area",
        "pin",
        "landmark",
        "addressLine",
        "buildingName",
        "primaryCampusId",
      ]}
    >
      <View style={styles.root}>
        {/* 1. Area */}
        <View style={styles.section}>
          <WizardFieldLabel required>Area</WizardFieldLabel>

          <View ref={areaTriggerRef} collapsable={false} testID="location-area-picker">
            <Pressable
              testID="location-area-trigger"
              accessibilityRole="button"
              accessibilityLabel={
                selectedLabel
                  ? selectedTriggerSecondary
                    ? `Area: ${selectedLabel}, ${selectedTriggerSecondary}`
                    : `Area: ${selectedLabel}`
                  : "Select an area"
              }
              accessibilityState={{ expanded: dropdownOpen }}
              onPress={() => setDropdownOpen((open) => !open)}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.areaTrigger,
                !reducedMotion && webTransition,
                hovered && !dropdownOpen && !areaInvalid && styles.areaTriggerHover,
                dropdownOpen && styles.areaTriggerOpen,
                areaInvalid && !draft.area && styles.areaTriggerInvalid,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name={selectedLabel ? "location" : "location-outline"}
                size={designSize(17)}
                color={
                  areaInvalid && !draft.area
                    ? Lister.color.danger
                    : selectedLabel
                      ? Lister.color.primary
                      : Lister.color.inkMuted
                }
              />
              <View style={styles.areaTriggerTextRow}>
                {selectedLabel ? (
                  <>
                    <LText
                      variant="caption"
                      numberOfLines={1}
                      style={styles.areaTriggerValue}
                    >
                      {selectedLabel}
                    </LText>
                    {selectedTriggerSecondary ? (
                      <LText
                        variant="caption"
                        numberOfLines={1}
                        style={styles.areaTriggerContext}
                      >
                        · {selectedTriggerSecondary}
                      </LText>
                    ) : null}
                  </>
                ) : (
                  <LText
                    variant="caption"
                    numberOfLines={1}
                    style={styles.areaTriggerPlaceholder}
                  >
                    Select an area
                  </LText>
                )}
              </View>
              <View
                style={[
                  styles.areaTriggerChevron,
                  !reducedMotion && webChevronTransition,
                  dropdownOpen && styles.areaTriggerChevronOpen,
                ]}
              >
                <Ionicons
                  name="chevron-down"
                  size={designSize(16)}
                  color={dropdownOpen ? Lister.color.ink : Lister.color.inkMuted}
                />
              </View>
            </Pressable>

            {areaInvalid && !draft.area ? (
              <View style={styles.areaErrorInline} accessibilityRole="alert">
                <Ionicons
                  name="alert-circle-outline"
                  size={designSize(14)}
                  color={Lister.color.danger}
                />
                <LText variant="caption" style={styles.areaErrorText}>
                  Select an area to continue and load the map.
                </LText>
              </View>
            ) : null}

            <AreaDropdownPortal
              open={dropdownOpen}
              triggerRef={areaTriggerRef}
              onClose={closeDropdown}
              reducedMotion={reducedMotion}
            >
              <View style={styles.areaSearchRow}>
                <Ionicons
                  name="search"
                  size={designSize(15)}
                  color={Lister.color.inkMuted}
                />
                <TextInput
                  ref={areaSearchRef}
                  value={areaQuery}
                  onChangeText={setAreaQuery}
                  onFocus={() => setFocusedField("area")}
                  onBlur={() => setFocusedField((f) => (f === "area" ? null : f))}
                  onSubmitEditing={submitAreaSearch}
                  returnKeyType="search"
                  placeholder="Search area, town or district"
                  placeholderTextColor={Lister.color.inkMuted}
                  style={styles.areaSearchInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                  accessibilityLabel="Search areas"
                />
                {locationsQuery.isFetching || locationsQuery.isDebouncing ? (
                  <ActivityIndicator size="small" color={Lister.color.inkMuted} />
                ) : isSearching ? (
                  <LText variant="caption" style={styles.searchCount}>
                    {locationsQuery.total}
                  </LText>
                ) : null}
                {areaQuery ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear area search"
                    onPress={() => setAreaQuery("")}
                    hitSlop={8}
                    style={styles.clearBtn}
                  >
                    <Ionicons
                      name="close-circle"
                      size={designSize(16)}
                      color={Lister.color.inkMuted}
                    />
                  </Pressable>
                ) : null}
              </View>

              <FlatList
                testID="location-area-list"
                data={locations}
                keyExtractor={keyExtractor}
                renderItem={renderLocationRow}
                style={styles.directoryScroll}
                contentContainerStyle={styles.directoryBody}
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator
                initialNumToRender={16}
                maxToRenderPerBatch={20}
                windowSize={5}
                onEndReached={handleEndReached}
                onEndReachedThreshold={0.4}
                ListEmptyComponent={
                  locationsQuery.isLoading || locationsQuery.isDebouncing ? (
                    <View style={styles.stateBox}>
                      <ActivityIndicator size="small" color={Lister.color.primary} />
                      <LText variant="caption" tone="muted">
                        Loading areas…
                      </LText>
                    </View>
                  ) : locationsQuery.isError ? (
                    <View style={styles.emptyAreasBox}>
                      <LText variant="caption" style={styles.emptyAreasTitle}>
                        Couldn’t load areas.
                      </LText>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => void locationsQuery.refetch()}
                        style={styles.emptyAreasReset}
                      >
                        <LText variant="caption" style={styles.emptyAreasResetText}>
                          Retry
                        </LText>
                      </Pressable>
                    </View>
                  ) : (
                    <View style={styles.emptyAreasBox}>
                      <LText variant="caption" style={styles.emptyAreasTitle}>
                        {isSearching
                          ? `No area matches “${trimmedQuery}”.`
                          : "No areas available."}
                      </LText>
                      {isSearching ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => setAreaQuery("")}
                          style={styles.emptyAreasReset}
                        >
                          <LText variant="caption" style={styles.emptyAreasResetText}>
                            Clear search
                          </LText>
                        </Pressable>
                      ) : null}
                    </View>
                  )
                }
                ListFooterComponent={
                  locationsQuery.isFetchingNextPage ? (
                    <View style={styles.footerLoader}>
                      <ActivityIndicator size="small" color={Lister.color.primary} />
                    </View>
                  ) : null
                }
              />
            </AreaDropdownPortal>
          </View>
        </View>

        {/* 2. Address details */}
        <View style={styles.sectionDivided}>
          <View style={styles.sectionHeader}>
            <LText variant="subtitle">Address details</LText>
            <LText variant="caption" tone="faint">
              Optional
            </LText>
          </View>

          <View style={[styles.addressRow, sideBySide && styles.addressRowSide]}>
            <View style={styles.fieldCol}>
              <LText variant="caption" style={styles.fieldLabel}>
                Building name
              </LText>
              <TextInput
                accessibilityLabel="Building name"
                placeholder="e.g. Cedar House"
                placeholderTextColor={Lister.color.inkFaint}
                value={draft.buildingName}
                onFocus={() => setFocusedField("building")}
                onBlur={() => setFocusedField((f) => (f === "building" ? null : f))}
                onChangeText={(buildingName) => patch({ buildingName })}
                style={[
                  styles.fieldInput,
                  focusedField === "building" && styles.fieldInputFocused,
                ]}
              />
            </View>

            <View style={styles.fieldCol}>
              <LText variant="caption" style={styles.fieldLabel}>
                Street or address
              </LText>
              <TextInput
                accessibilityLabel="Street or address"
                placeholder="e.g. Bliss Street"
                placeholderTextColor={Lister.color.inkFaint}
                value={draft.addressLine}
                onFocus={() => setFocusedField("street")}
                onBlur={() => setFocusedField((f) => (f === "street" ? null : f))}
                onChangeText={(addressLine) => patch({ addressLine })}
                style={[
                  styles.fieldInput,
                  focusedField === "street" && styles.fieldInputFocused,
                ]}
              />
            </View>
          </View>
        </View>

        {/* 3. Map pin */}
        <View style={styles.sectionDivided}>
          <WizardFieldLabel required>Map pin</WizardFieldLabel>

          {draft.area ? (
            <>
              <LocationPicker
                variant="refined"
                area={draft.area}
                areaCenter={selectedItem?.center ?? null}
                value={draft.pin}
                invalid={pinInvalid}
                onChange={(pin) =>
                  patch({
                    pin,
                    landmark: pin.landmarkLabel || draft.landmark,
                  })
                }
              />
              {showPinSuggestion && detectedLocation ? (
                <View
                  testID="pin-area-suggestion"
                  style={styles.pinSuggestBanner}
                  accessibilityRole="summary"
                >
                  <Ionicons
                    name="navigate-circle-outline"
                    size={designSize(17)}
                    color={Lister.color.primary}
                  />
                  <LText variant="caption" style={styles.pinSuggestText}>
                    Pin is in{" "}
                    <LText variant="caption" style={styles.pinSuggestBold}>
                      {detectedLocation.label.en}
                      {detectedLocation.secondaryLabel.en
                        ? ` · ${detectedLocation.secondaryLabel.en}`
                        : ""}
                    </LText>
                  </LText>
                  <Pressable
                    testID="pin-area-suggestion-accept"
                    accessibilityRole="button"
                    accessibilityLabel={`Use ${detectedLocation.label.en} as area`}
                    onPress={() => selectArea(detectedLocation)}
                    style={({ pressed }) => [
                      styles.pinSuggestAction,
                      pressed && styles.pressed,
                    ]}
                  >
                    <LText variant="caption" style={styles.pinSuggestActionText}>
                      Use area
                    </LText>
                  </Pressable>
                  <Pressable
                    testID="pin-area-suggestion-dismiss"
                    accessibilityRole="button"
                    accessibilityLabel="Dismiss area suggestion"
                    hitSlop={8}
                    onPress={() => setDismissedDetectedKey(detectedKey)}
                    style={styles.pinSuggestDismiss}
                  >
                    <Ionicons
                      name="close"
                      size={designSize(15)}
                      color={Lister.color.inkMuted}
                    />
                  </Pressable>
                </View>
              ) : null}
            </>
          ) : (
            <View style={[styles.mapEmpty, pinInvalid && styles.mapEmptyInvalid]}>
              <View style={styles.mapEmptyIcon}>
                <Ionicons
                  name="map-outline"
                  size={designSize(20)}
                  color={pinInvalid ? Lister.color.danger : Lister.color.inkMuted}
                />
              </View>
              <View style={styles.mapEmptyCopy}>
                <LText variant="caption" style={styles.mapEmptyTitle}>
                  Choose an area first
                </LText>
              </View>
            </View>
          )}
        </View>

        {/* 4. Primary campus */}
        <View style={styles.sectionDivided}>
          <WizardFieldLabel required>Primary campus</WizardFieldLabel>

          <WizardCampusSearch
            variant="refined"
            selectedCampusId={draft.primaryCampusId}
            onSelectCampusId={(primaryCampusId) => patch({ primaryCampusId })}
            invalid={campusInvalid}
            walkLabel={walk}
          />
        </View>
      </View>
    </LockedCluster>
  );
}

const webPointer =
  Platform.OS === "web" ? ({ cursor: "pointer" } as ViewStyle) : {};

const webTransition =
  Platform.OS === "web"
    ? ({
        transitionProperty: "border-color, background-color, box-shadow",
        transitionDuration: "140ms",
        transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
      } as unknown as ViewStyle)
    : null;

const webChevronTransition =
  Platform.OS === "web"
    ? ({
        transitionProperty: "transform",
        transitionDuration: "160ms",
        transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
      } as unknown as ViewStyle)
    : null;

const baseStyles = StyleSheet.create({
  root: {
    gap: 24,
  },
  section: {
    gap: 10,
  },
  sectionDivided: {
    gap: 10,
    paddingTop: 22,
    borderTopWidth: 1,
    borderTopColor: Lister.color.border,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },

  /* Area select dropdown */
  areaTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 46,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Lister.color.border,
    backgroundColor: Lister.color.surface,
    ...webPointer,
  },
  areaTriggerHover: {
    borderColor: Lister.color.borderStrong,
  },
  areaTriggerOpen: {
    borderColor: Lister.color.ink,
    ...(Platform.OS === "web"
      ? ({ boxShadow: "0 0 0 3px rgba(26, 26, 26, 0.08)" } as ViewStyle)
      : null),
  },
  areaTriggerInvalid: {
    borderWidth: 1.5,
    borderColor: Lister.color.danger,
  },
  areaTriggerTextRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
  },
  areaTriggerValue: {
    fontFamily: Lister.type.bodyMedium,
    fontSize: 14.5,
    lineHeight: 20,
    color: Lister.color.ink,
    flexShrink: 0,
  },
  areaTriggerContext: {
    fontFamily: Lister.type.body,
    fontSize: 13,
    lineHeight: 18,
    color: Lister.color.inkMuted,
    flexShrink: 1,
  },
  areaTriggerPlaceholder: {
    fontFamily: Lister.type.body,
    fontSize: 14.5,
    lineHeight: 20,
    color: Lister.color.inkMuted,
  },
  areaTriggerChevron: {
    width: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    transform: [{ rotate: "0deg" }],
  },
  areaTriggerChevronOpen: {
    transform: [{ rotate: "180deg" }],
  },
  areaErrorInline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 6,
  },
  directoryScroll: {
    maxHeight: 292,
  },
  areaSearchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Lister.color.border,
    backgroundColor: Lister.color.surface,
  },
  areaSearchInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: Lister.type.body,
    fontSize: 14,
    color: Lister.color.ink,
    paddingVertical: 2,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null),
  },
  searchCount: {
    fontFamily: Lister.type.bodyMedium,
    fontSize: 12,
    lineHeight: 16,
    color: Lister.color.inkMuted,
    fontVariant: ["tabular-nums"],
  },
  clearBtn: {
    padding: 2,
    ...webPointer,
  },
  directoryBody: {
    backgroundColor: Lister.color.surface,
  },
  footerLoader: {
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  stateBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 20,
  },
  dirRow: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: Lister.color.surface,
    ...webPointer,
  },
  dirRowDivided: {
    borderTopWidth: 1,
    borderTopColor: Lister.color.surfaceMuted,
  },
  dirRowHover: {
    backgroundColor: Lister.color.bg,
  },
  dirRowSelected: {
    backgroundColor: Lister.color.primaryMist,
  },
  dirRowCopy: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
  },
  dirRowLabel: {
    fontFamily: Lister.type.bodyMedium,
    fontSize: 14,
    lineHeight: 19,
    color: Lister.color.ink,
    flexShrink: 0,
  },
  dirRowLabelSelected: {
    fontFamily: Lister.type.bodySemi,
    color: Lister.color.ink,
  },
  dirRowCity: {
    fontFamily: Lister.type.body,
    fontSize: 12.5,
    lineHeight: 17,
    color: Lister.color.inkMuted,
    flexShrink: 1,
  },
  dirRadio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: Lister.color.borderStrong,
    backgroundColor: Lister.color.surface,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  dirRadioSelected: {
    borderWidth: 0,
    backgroundColor: Lister.color.primary,
  },
  emptyAreasBox: {
    paddingHorizontal: 16,
    paddingVertical: 20,
    gap: 4,
    alignItems: "flex-start",
  },
  emptyAreasTitle: {
    fontFamily: Lister.type.bodySemi,
    fontSize: 13.5,
    lineHeight: 19,
    color: Lister.color.ink,
  },
  emptyAreasReset: {
    marginTop: 6,
    paddingVertical: 4,
    ...webPointer,
  },
  emptyAreasResetText: {
    fontFamily: Lister.type.bodySemi,
    fontSize: 13,
    color: Lister.color.primary,
    textDecorationLine: "underline",
  },
  areaErrorText: {
    fontFamily: Lister.type.bodyMedium,
    fontSize: 12.5,
    lineHeight: 17,
    color: Lister.color.danger,
  },
  pressed: {
    opacity: 0.9,
  },

  /* Pin ST_Covers area suggestion banner */
  pinSuggestBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Lister.color.border,
    backgroundColor: Lister.color.primaryMist,
  },
  pinSuggestText: {
    flex: 1,
    minWidth: 0,
    fontFamily: Lister.type.body,
    fontSize: 13,
    lineHeight: 18,
    color: Lister.color.ink,
  },
  pinSuggestBold: {
    fontFamily: Lister.type.bodySemi,
    fontSize: 13,
    lineHeight: 18,
    color: Lister.color.ink,
  },
  pinSuggestAction: {
    minHeight: 32,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: Lister.color.primary,
    alignItems: "center",
    justifyContent: "center",
    ...webPointer,
  },
  pinSuggestActionText: {
    fontFamily: Lister.type.bodySemi,
    fontSize: 12.5,
    lineHeight: 16,
    color: Lister.color.surface,
  },
  pinSuggestDismiss: {
    padding: 4,
    ...webPointer,
  },

  /* Address details */
  addressRow: {
    gap: 12,
  },
  addressRowSide: {
    flexDirection: "row",
    gap: 12,
  },
  fieldCol: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  fieldLabel: {
    fontFamily: Lister.type.bodySemi,
    fontSize: 13,
    lineHeight: 18,
    color: Lister.color.ink,
  },
  fieldInput: {
    borderWidth: 1,
    borderColor: Lister.color.border,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontFamily: Lister.type.body,
    fontSize: 14.5,
    color: Lister.color.ink,
    backgroundColor: Lister.color.surface,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null),
  },
  fieldInputFocused: {
    borderColor: Lister.color.ink,
  },

  /* Map empty state */
  mapEmpty: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: Lister.color.borderStrong,
    backgroundColor: Lister.color.bg,
  },
  mapEmptyInvalid: {
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: Lister.color.danger,
    backgroundColor: Lister.color.dangerSoft,
  },
  mapEmptyIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: Lister.color.surface,
    borderWidth: 1,
    borderColor: Lister.color.border,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  mapEmptyCopy: {
    flex: 1,
    minWidth: 0,
  },
  mapEmptyTitle: {
    fontFamily: Lister.type.bodySemi,
    fontSize: 13.5,
    color: Lister.color.ink,
  },
});
