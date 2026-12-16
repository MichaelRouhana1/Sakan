import { Ionicons } from "@expo/vector-icons";
import { memo, useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { LText } from "@/components/lister/Typography";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { InstitutionLogo } from "@/components/universities/InstitutionLogo";
import { Studently } from "@/constants/theme";
import {
  useInstitutions,
  type Institution,
} from "@/features/universities/useInstitutions";

type Props = {
  selectedCampusSlug: string | null;
  onSelectCampusSlug: (slug: string | null) => void;
  /** Institution slug kept while user still picking a campus. */
  selectedInstitutionSlug?: string | null;
  onSelectInstitutionSlug?: (slug: string | null) => void;
  hideHeading?: boolean;
  /** Called when the compact All control is pressed. Defaults to clearing campus. */
  onSelectAll?: () => void;
};

function institutionSubtitle(inst: Institution): string {
  const campusNote =
    inst.campuses.length > 1 ? ` · ${inst.campuses.length} campuses` : "";
  return `${inst.shortName}${campusNote}`;
}

const InstitutionRow = memo(function InstitutionRow({
  inst,
  selected,
  expanded,
  selectedCampusSlug,
  onPressInstitution,
  onPressCampus,
}: {
  inst: Institution;
  selected: boolean;
  expanded: boolean;
  selectedCampusSlug: string | null;
  onPressInstitution: (inst: Institution) => void;
  onPressCampus: (inst: Institution, slug: string | null) => void;
}) {
  const { size: designSize } = useDesktopDesign();
  const multi = inst.campuses.length > 1;
  return (
    <View style={styles.rowWrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: multi ? expanded : undefined }}
        onPress={() => onPressInstitution(inst)}
        style={[styles.row, selected && styles.rowOn]}
      >
        <InstitutionLogo
          slug={inst.slug}
          shortName={inst.shortName}
          website={inst.website}
          logoUrl={inst.logoUrl}
          size={designSize(32)}
        />
        <View style={styles.rowText}>
          <LText
            variant="caption"
            style={selected ? styles.rowTitleOn : styles.rowTitle}
          >
            {inst.name}
          </LText>
          <LText variant="caption" tone="muted">
            {institutionSubtitle(inst)}
          </LText>
        </View>
        {multi ? (
          <Ionicons
            name={expanded ? "chevron-up" : "chevron-down"}
            size={16}
            color={selected ? Studently.color.primary : Studently.color.inkFaint}
          />
        ) : selected ? (
          <Ionicons name="checkmark" size={16} color={Studently.color.primary} />
        ) : null}
      </Pressable>
      {expanded
        ? inst.campuses.map((campus) => {
            const on = selectedCampusSlug === campus.slug;
            return (
              <Pressable
                key={campus.slug}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => onPressCampus(inst, on ? null : campus.slug)}
                style={[styles.campusRow, on && styles.rowOn]}
              >
                <Ionicons
                  name="location-outline"
                  size={16}
                  color={on ? Studently.color.primary : Studently.color.inkMuted}
                />
                <View style={styles.rowText}>
                  <LText
                    variant="caption"
                    style={on ? styles.rowTitleOn : styles.rowTitle}
                  >
                    {campus.name}
                  </LText>
                  {campus.city ? (
                    <LText variant="caption" tone="muted">
                      {campus.city}
                    </LText>
                  ) : null}
                </View>
                {on ? (
                  <Ionicons name="checkmark" size={16} color={Studently.color.primary} />
                ) : null}
              </Pressable>
            );
          })
        : null}
    </View>
  );
});

export function UniversityCampusFilter({
  selectedCampusSlug,
  onSelectCampusSlug,
  selectedInstitutionSlug,
  onSelectInstitutionSlug,
  hideHeading,
  onSelectAll,
}: Props) {
  const catalog = useInstitutions();
  const institutions = catalog.data ?? [];
  const [query, setQuery] = useState("");
  /** undefined = follow the selected campus; string/null = user toggle. */
  const [expandedSlug, setExpandedSlug] = useState<string | null | undefined>(
    undefined,
  );

  const derivedFromCampus = useMemo(() => {
    if (!selectedCampusSlug) return null;
    return (
      institutions.find((i) =>
        i.campuses.some((c) => c.slug === selectedCampusSlug),
      ) ?? null
    );
  }, [institutions, selectedCampusSlug]);

  const expandedInstSlug =
    expandedSlug === undefined
      ? derivedFromCampus?.slug ?? selectedInstitutionSlug ?? null
      : expandedSlug;

  const filteredUnis = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return institutions;
    return institutions.filter(
      (inst) =>
        inst.name.toLowerCase().includes(q) ||
        inst.shortName.toLowerCase().includes(q) ||
        inst.campuses.some(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            (c.city ?? "").toLowerCase().includes(q),
        ),
    );
  }, [institutions, query]);

  const pickCampus = useCallback((inst: Institution, campusSlug: string | null) => {
    onSelectInstitutionSlug?.(campusSlug ? inst.slug : null);
    onSelectCampusSlug(campusSlug);
  }, [onSelectCampusSlug, onSelectInstitutionSlug]);

  const pickInstitution = useCallback((inst: Institution) => {
    if (inst.campuses.length <= 1) {
      const slug = inst.campuses[0]?.slug ?? null;
      const alreadyOn = slug != null && selectedCampusSlug === slug;
      pickCampus(inst, alreadyOn ? null : slug);
      setExpandedSlug(null);
      return;
    }
    setExpandedSlug((prev) => {
      const current =
        prev === undefined
          ? derivedFromCampus?.slug ?? selectedInstitutionSlug ?? null
          : prev;
      return current === inst.slug ? null : inst.slug;
    });
  }, [derivedFromCampus?.slug, pickCampus, selectedCampusSlug, selectedInstitutionSlug]);

  const actions = useRef({ pickCampus, pickInstitution });
  actions.current = { pickCampus, pickInstitution };
  const onPressInstitution = useCallback((inst: Institution) => {
    actions.current.pickInstitution(inst);
  }, []);
  const onPressCampus = useCallback((inst: Institution, slug: string | null) => {
    actions.current.pickCampus(inst, slug);
  }, []);
  const renderInstitution = useCallback((item: Institution) => {
    const expanded = item.campuses.length > 1 && expandedInstSlug === item.slug;
    return (
      <InstitutionRow
        key={item.id}
        inst={item}
        selected={item.campuses.some((campus) => campus.slug === selectedCampusSlug)}
        expanded={expanded}
        selectedCampusSlug={expanded ? selectedCampusSlug : null}
        onPressInstitution={onPressInstitution}
        onPressCampus={onPressCampus}
      />
    );
  }, [expandedInstSlug, onPressCampus, onPressInstitution, selectedCampusSlug]);
  const [windowState, setWindowState] = useState({ query: "", extra: 0 });
  const extra = windowState.query === query ? windowState.extra : 0;
  const anchor = filteredUnis.findIndex((inst) =>
    inst.slug === expandedInstSlug || inst.campuses.some((campus) => campus.slug === selectedCampusSlug),
  );
  const visibleCount = Math.min(filteredUnis.length, Math.max(8 + extra, anchor + 1));
  const shownUnis = filteredUnis.slice(0, visibleCount);

  const allSelected = selectedCampusSlug == null;

  const selectAll = () => {
    if (onSelectAll) {
      onSelectAll();
      return;
    }
    onSelectInstitutionSlug?.(null);
    onSelectCampusSlug(null);
  };

  if (catalog.isLoading) {
    return <ActivityIndicator color={Studently.color.primary} />;
  }

  return (
    <View>
      {hideHeading ? null : (
        <LText variant="label" tone="muted" style={styles.sectionLabel}>
          University
        </LText>
      )}
      <View style={styles.searchRow}>
        <TextInput
          style={styles.search}
          placeholder="Search university…"
          placeholderTextColor={Studently.color.inkFaint}
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Search universities"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: allSelected }}
          accessibilityLabel="All universities"
          onPress={selectAll}
          style={[styles.allBtn, allSelected && styles.allBtnOn]}
        >
          <LText
            variant="caption"
            style={allSelected ? styles.allLabelOn : styles.allLabel}
          >
            All
          </LText>
        </Pressable>
      </View>
      <View style={styles.list}>
        {shownUnis.map(renderInstitution)}
        {visibleCount < filteredUnis.length ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Show ${filteredUnis.length - visibleCount} more universities`}
            onPress={() => setWindowState({ query, extra: extra + 12 })}
            style={styles.moreBtn}
          >
            <LText variant="caption" style={styles.moreLabel}>
              Show {filteredUnis.length - visibleCount} more
            </LText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionLabel: {
    marginBottom: 8,
    textTransform: "uppercase",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },
  search: {
    flex: 1,
    borderWidth: 1,
    borderColor: Studently.color.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: Studently.color.ink,
  },
  allBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Studently.color.border,
    alignItems: "center",
    justifyContent: "center",
  },
  allBtnOn: {
    backgroundColor: Studently.color.primaryMist,
    borderColor: Studently.color.primary,
  },
  allLabel: {
    color: Studently.color.ink,
    fontWeight: "600",
  },
  allLabelOn: {
    color: Studently.color.primary,
    fontWeight: "700",
  },
  list: { gap: 2 },
  rowWrap: { marginBottom: 2 },
  moreBtn: { paddingVertical: 12, alignItems: "center" },
  moreLabel: { color: Studently.color.primary, fontWeight: "700" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 10,
  },
  campusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 9,
    paddingRight: 6,
    paddingLeft: 44,
    borderRadius: 10,
  },
  rowOn: { backgroundColor: Studently.color.primaryMist },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { color: Studently.color.ink, fontWeight: "600" },
  rowTitleOn: { color: Studently.color.primary, fontWeight: "700" },
});
