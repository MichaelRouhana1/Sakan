import { useDesktopDesign, useLayoutWidth } from "@/components/ui/DesktopDesign";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
  type ListRenderItemInfo,
} from "react-native";
import {
  BenefitCard,
  BenefitCardSkeleton,
} from "@/components/campus/BenefitCard";
import { CampusFormSelect } from "@/components/campus/CampusFormSelect";
import { LText } from "@/components/lister/Typography";
import { ConnectionErrorState } from "@/components/network/ConnectionErrorState";
import { ContentFadeReveal } from "@/components/network/SkeletonPulse";
import { WebEmptyState } from "@/components/web/WebEmptyState";
import { MOBILE_FOOTER_CLEARANCE } from "@/constants/mobileNavConfig";
import { Studently } from "@/constants/theme";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import {
  BENEFIT_CATEGORY_ORDER,
  categoryMeta,
} from "@/features/benefits/categories";
import {
  isCampusExclusive,
  type BenefitCategory,
  type StudentBenefit,
} from "@/features/benefits/types";
import { errorStatus, useBenefits } from "@/features/benefits/useBenefits";
import { useCampusInstitutions } from "@/features/campus/useCampusInstitutions";
import { useConnectionLoadState } from "@/features/network/useConnectionLoadState";

type Scope = "all" | "lebanon" | "global";

type NativeListItem =
  | {
      kind: "section";
      key: string;
      title: string;
      subtitle: string;
      countLabel?: string;
      first: boolean;
    }
  | {
      kind: "card";
      key: string;
      benefit: StudentBenefit;
      index: number;
    }
  | {
      kind: "row";
      key: string;
      benefits: StudentBenefit[];
      startIndex: number;
    };

const ALL_UNIS = "";

const SCOPE_OPTIONS = [
  { value: "all" as const, label: "All offers", shortLabel: "All" },
  { value: "lebanon" as const, label: "In Lebanon", shortLabel: "Lebanon" },
  { value: "global" as const, label: "Global" },
];

function paramStr(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function parseScope(value: string | string[] | undefined): Scope {
  const raw = paramStr(value);
  return raw === "lebanon" || raw === "global" ? raw : "all";
}

function parseCategory(
  value: string | string[] | undefined,
): BenefitCategory | "" {
  const raw = paramStr(value) as BenefitCategory;
  return BENEFIT_CATEGORY_ORDER.includes(raw) ? raw : "";
}

const SCOPE_TO_IS_GLOBAL: Record<Scope, boolean | undefined> = {
  all: undefined,
  lebanon: false,
  global: true,
};

export function StudentBenefitsPage() {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const router = useRouter();
  const params = useLocalSearchParams<{
    q?: string;
    uni?: string;
    cat?: string;
    scope?: string;
  }>();
  const { width } = useWindowDimensions();
  const layoutWidth = useLayoutWidth();
  const { user } = useAuthSession();
  const institutions = useCampusInstitutions();

  const [query, setQuery] = useState(paramStr(params.q));
  const [uni, setUni] = useState(
    paramStr(params.uni) || user?.campus?.institutionShortName || ALL_UNIS,
  );
  const [category, setCategory] = useState<BenefitCategory | "">(
    parseCategory(params.cat),
  );
  const [scope, setScope] = useState<Scope>(parseScope(params.scope));

  const columns = layoutWidth >= 1500 ? 4 : layoutWidth >= 980 ? 3 : layoutWidth >= 640 ? 2 : 1;
  const compact = layoutWidth < 640;
  const pagePadX = width < 640 ? 16 : width < 900 ? 24 : 48;

  const syncParams = useCallback(
    (next: {
      q?: string;
      uni?: string;
      cat?: BenefitCategory | "";
      scope?: Scope;
    }) => {
      // Native has no URL bar; calling router.setParams on every keystroke/filter
      // triggers redundant navigation updates and lags the search input.
      if (Platform.OS !== "web") return;
      const nextScope = next.scope ?? scope;
      router.setParams({
        q: (next.q ?? query).trim() || undefined,
        uni: (next.uni ?? uni) || undefined,
        cat: (next.cat ?? category) || undefined,
        scope: nextScope === "all" ? undefined : nextScope,
      } as never);
    },
    [router, query, uni, category, scope],
  );

  const benefits = useBenefits({
    university: uni || undefined,
    category: category || undefined,
    isGlobal: SCOPE_TO_IS_GLOBAL[scope],
  });

  const uniOptions = useMemo(() => {
    const rows = [
      { value: ALL_UNIS, label: "All universities", shortLabel: "All" },
      ...(institutions.data ?? []).map((row) => ({
        value: row.shortName,
        label: row.shortName,
        detail: row.name,
        slug: row.slug,
        logoUrl: row.logoUrl,
        website: row.website,
      })),
    ];
    // A deep-linked acronym has to stay selectable before the catalog lands,
    // otherwise CampusFormSelect treats "All universities" as the only option
    // and resets the filter out from under the URL.
    if (uni && !rows.some((row) => row.value === uni)) {
      rows.push({ value: uni, label: uni });
    }
    return rows;
  }, [institutions.data, uni]);

  const categoryOptions = useMemo(
    () => [
      { value: "", label: "All" },
      ...BENEFIT_CATEGORY_ORDER.map((key) => {
        const meta = categoryMeta(key);
        return { value: key, label: meta.label };
      }),
    ],
    [],
  );

  // The list endpoint returns every active offer in one response, so matching
  // on company/title here beats a round-trip per keystroke.
  const searched = useMemo(() => {
    const rows = benefits.data ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (row) =>
        row.companyName.toLowerCase().includes(q) ||
        row.title.toLowerCase().includes(q),
    );
  }, [benefits.data, query]);

  const { exclusive, open } = useMemo(() => {
    const ex = searched.filter(isCampusExclusive);
    return {
      exclusive: ex,
      open: searched.filter((row) => !isCampusExclusive(row)),
    };
  }, [searched]);

  const countLabel = `${searched.length} ${searched.length === 1 ? "offer" : "offers"}${
    uni ? ` for ${uni} students` : " across Lebanon"
  }`;

  const openDetail = useCallback(
    (id: string) => {
      router.push(`/campus/benefits/${id}` as never);
    },
    [router],
  );

  const clearFilters = useCallback(() => {
    setQuery("");
    setUni(ALL_UNIS);
    setCategory("");
    setScope("all");
    if (Platform.OS === "web") {
      router.setParams({
        q: undefined,
        uni: undefined,
        cat: undefined,
        scope: undefined,
      } as never);
    }
  }, [router]);

  const unknownUniversity = errorStatus(benefits.error) === 404;
  const connection = useConnectionLoadState({
    isLoading: benefits.isLoading,
    isError: benefits.isError && !unknownUniversity,
    error: benefits.error,
    fetchStatus: benefits.fetchStatus,
    hasData: benefits.data !== undefined,
    onRetry: () => Promise.all([benefits.refetch(), institutions.refetch()]),
  });
  const hasFilters = Boolean(query.trim() || uni || category || scope !== "all");

  const showResults =
    connection.phase !== "skeleton" &&
    !unknownUniversity &&
    connection.phase !== "offline_error" &&
    connection.phase !== "server_error" &&
    connection.phase !== "client_error" &&
    searched.length > 0;

  const nativeCardWidth = useMemo(() => {
    // app/campus/benefits/index.tsx (8px * 2) + FlatList content (16px * 2) = 48px
    const inner = Math.max(0, width - 48);
    return columns > 1 ? Math.floor((inner - (columns - 1) * 12) / columns) : inner;
  }, [width, columns]);

  const nativeItems = useMemo<NativeListItem[]>(() => {
    if (Platform.OS === "web" || !showResults) return [];
    const items: NativeListItem[] = [];
    const pushRows = (rows: StudentBenefit[], startOffset: number) => {
      if (columns === 1) {
        for (let i = 0; i < rows.length; i += 1) {
          const benefit = rows[i];
          items.push({
            kind: "card",
            key: benefit.id,
            benefit,
            index: startOffset + i,
          });
        }
        return;
      }
      for (let i = 0; i < rows.length; i += columns) {
        const chunk = rows.slice(i, i + columns);
        items.push({
          kind: "row",
          key: `row-${chunk.map((b) => b.id).join("-")}`,
          benefits: chunk,
          startIndex: startOffset + i,
        });
      }
    };

    if (exclusive.length > 0) {
      items.push({
        kind: "section",
        key: "section-exclusive",
        title: uni ? `Exclusive to ${uni}` : "Campus exclusives",
        subtitle: "Not available anywhere else",
        countLabel,
        first: true,
      });
      pushRows(exclusive, 0);
    }

    if (open.length > 0) {
      items.push({
        kind: "section",
        key: "section-open",
        title: "Open to all students in Lebanon",
        subtitle: "Any accredited university",
        countLabel: exclusive.length === 0 ? countLabel : undefined,
        first: exclusive.length === 0,
      });
      pushRows(open, exclusive.length);
    }

    return items;
  }, [columns, countLabel, exclusive, open, showResults, uni]);

  const renderNativeItem = useCallback(
    ({ item }: ListRenderItemInfo<NativeListItem>) => {
      if (item.kind === "section") {
        return (
          <View
            style={[
              styles.sectionHead,
              styles.nativeSectionHead,
              !item.first && styles.nativeSectionHeadGap,
            ]}
          >
            <View style={styles.sectionTitleRow}>
              <LText variant="subtitle" style={styles.sectionTitle}>
                {item.title}
              </LText>
              {item.countLabel ? (
                <LText variant="caption" tone="muted" style={styles.count}>
                  {item.countLabel}
                </LText>
              ) : null}
            </View>
            <LText variant="caption" tone="muted" style={styles.sectionSub}>
              {item.subtitle}
            </LText>
          </View>
        );
      }

      if (item.kind === "card") {
        return (
          <View style={styles.nativeCardRow}>
            <BenefitCard
              benefit={item.benefit}
              index={item.index}
              onPress={openDetail}
              initialWidth={nativeCardWidth}
            />
          </View>
        );
      }

      return (
        <View style={styles.nativeMultiRow}>
          {item.benefits.map((benefit, i) => (
            <View
              key={benefit.id}
              style={[styles.cell, { flexBasis: `${100 / columns}%` }]}
            >
              <BenefitCard
                benefit={benefit}
                index={item.startIndex + i}
                onPress={openDetail}
                initialWidth={nativeCardWidth}
              />
            </View>
          ))}
        </View>
      );
    },
    [columns, nativeCardWidth, openDetail, styles],
  );

  const renderGrid = (rows: typeof searched, offset: number) => (
    <View style={[styles.grid, compact && styles.gridCompact]}>
      {rows.map((benefit, i) => (
        <View
          key={benefit.id}
          style={[
            styles.cell,
            compact && styles.cellCompact,
            { flexBasis: `${100 / columns}%` },
          ]}
        >
          <BenefitCard
            benefit={benefit}
            index={offset + i}
            onPress={openDetail}
          />
        </View>
      ))}
    </View>
  );

  const controlsHeader = (
    <View style={[styles.page, compact && styles.pageCompact]}>
      <View style={styles.hero}>
        <View style={styles.heroRule} />
        <LText variant="label" tone="muted" style={styles.kicker}>
          Student benefits
        </LText>
        <LText
          variant="display"
          style={[styles.title, compact && styles.titleCompact]}
        >
          Perks you already qualify for
        </LText>
      </View>

      <View style={[styles.searchWrap, compact && styles.searchWrapCompact]}>
        <Ionicons name="search" size={designSize(18)} color={Studently.color.inkMuted} />
        <TextInput
          value={query}
          onChangeText={(next) => {
            setQuery(next);
            syncParams({ q: next });
          }}
          placeholder={
            compact
              ? "Search Spotify, Alfa, food…"
              : "Search a brand or offer — Spotify, Zomato, Alfa…"
          }
          placeholderTextColor={Studently.color.inkFaint}
          accessibilityLabel="Search student benefits"
          returnKeyType="search"
          style={styles.searchInput}
        />
        {query ? (
          <Pressable
            onPress={() => {
              setQuery("");
              syncParams({ q: "" });
            }}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            hitSlop={designSize(8)}
            style={styles.clearBtn}
          >
            <Ionicons
              name="close-circle"
              size={designSize(20)}
              color={Studently.color.inkMuted}
            />
          </Pressable>
        ) : null}
      </View>

      <View style={[styles.filterRail, compact && styles.filterRailRow]}>
        {compact ? (
          <>
            <View style={styles.filterCol}>
              <LText variant="label" tone="muted" style={styles.railEyebrow}>
                Studying at
              </LText>
              <CampusFormSelect
                appearance="rail"
                hideLabel
                label="University"
                value={uni}
                options={uniOptions}
                disabled={institutions.isLoading}
                searchable
                searchPlaceholder="Search universities…"
                accessibilityLabel="Filter by university"
                onChange={(next) => {
                  setUni(next);
                  syncParams({ uni: next });
                }}
              />
            </View>
            <View style={styles.filterCol}>
              <LText variant="label" tone="muted" style={styles.railEyebrow}>
                Show
              </LText>
              <CampusFormSelect
                appearance="rail"
                hideLabel
                label="Show"
                value={scope}
                options={SCOPE_OPTIONS}
                accessibilityLabel="Filter by availability"
                onChange={(next) => {
                  setScope(next as Scope);
                  syncParams({ scope: next as Scope });
                }}
              />
            </View>
            <View style={styles.filterCol}>
              <LText variant="label" tone="muted" style={styles.railEyebrow}>
                Browse
              </LText>
              <CampusFormSelect
                appearance="rail"
                hideLabel
                label="Browse"
                value={category}
                options={categoryOptions}
                accessibilityLabel="Filter by category"
                onChange={(next) => {
                  setCategory(next as BenefitCategory | "");
                  syncParams({ cat: next as BenefitCategory | "" });
                }}
              />
            </View>
          </>
        ) : (
          <>
            <View style={[styles.railBlock, styles.railUni]}>
              <LText variant="label" tone="muted" style={styles.railEyebrow}>
                Studying at
              </LText>
              <CampusFormSelect
                appearance="passport"
                hideLabel
                label="University"
                value={uni}
                options={uniOptions}
                disabled={institutions.isLoading}
                searchable
                searchPlaceholder="Search universities…"
                accessibilityLabel="Filter by university"
                onChange={(next) => {
                  setUni(next);
                  syncParams({ uni: next });
                }}
              />
            </View>

            <View style={[styles.railBlock, styles.railScope]}>
              <LText variant="label" tone="muted" style={styles.railEyebrow}>
                Show
              </LText>
              <View
                style={styles.scopeTabs}
                accessibilityRole="tablist"
                accessibilityLabel="Filter by availability"
              >
                {SCOPE_OPTIONS.map((opt) => {
                  const on = scope === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => {
                        setScope(opt.value);
                        syncParams({ scope: opt.value });
                      }}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={opt.label}
                      style={({ hovered }) => [
                        styles.scopeTab,
                        hovered && !on && styles.scopeTabHover,
                      ]}
                    >
                      <LText
                        variant="body"
                        style={[
                          styles.scopeTabLabel,
                          on && styles.scopeTabLabelOn,
                        ]}
                      >
                        {opt.label}
                      </LText>
                      <View
                        style={[
                          styles.scopeUnderline,
                          on && styles.scopeUnderlineOn,
                        ]}
                      />
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={[styles.railBlock, styles.railBrowse]}>
              <LText variant="label" tone="muted" style={styles.railEyebrow}>
                Browse
              </LText>
              <CategoryRail compact={false}>
                <CategoryPicks
                  category={category}
                  onPick={(next) => {
                    setCategory(next);
                    syncParams({ cat: next });
                  }}
                />
              </CategoryRail>
            </View>
          </>
        )}
      </View>
    </View>
  );

  const statusContent =
    connection.phase === "skeleton" ? (
      <View style={[styles.grid, compact && styles.gridCompact]}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <View
            key={i}
            style={[
              styles.cell,
              compact && styles.cellCompact,
              { flexBasis: `${100 / columns}%` },
            ]}
          >
            <BenefitCardSkeleton />
          </View>
        ))}
      </View>
    ) : unknownUniversity ? (
      <WebEmptyState
        icon="school-outline"
        title="No offers for that university yet"
        message="We don't have this campus in the benefits registry. Try browsing every university instead."
        actionLabel="Show all universities"
        onAction={clearFilters}
      />
    ) : connection.phase === "offline_error" ||
      connection.phase === "server_error" ||
      connection.phase === "client_error" ? (
      <ConnectionErrorState
        variant={
          connection.phase === "offline_error" ? "offline" : "server_error"
        }
        onAction={() => void connection.handleRetry()}
      />
    ) : searched.length === 0 ? (
      <WebEmptyState
        icon="pricetag-outline"
        title="No offers match"
        message={
          hasFilters
            ? "Try a different category, or clear your filters to see everything."
            : "No student benefits are live right now — check back soon."
        }
        actionLabel={hasFilters ? "Clear filters" : undefined}
        onAction={hasFilters ? clearFilters : undefined}
      />
    ) : null;

  if (Platform.OS === "web") {
    return (
      <View
        style={[
          styles.page,
          compact && styles.pageCompact,
          {
            width: "100vw",
            maxWidth: "100vw",
            marginLeft: "calc(50% - 50vw)",
            paddingHorizontal: pagePadX,
            boxSizing: "border-box",
          } as object,
        ]}
      >
        {controlsHeader}
        {statusContent ?? (
          <ContentFadeReveal style={styles.results}>
            {exclusive.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionHead}>
                  <View style={styles.sectionTitleRow}>
                    <LText variant="subtitle" style={styles.sectionTitle}>
                      {uni ? `Exclusive to ${uni}` : "Campus exclusives"}
                    </LText>
                    <LText variant="caption" tone="muted" style={styles.count}>
                      {countLabel}
                    </LText>
                  </View>
                  <LText
                    variant="caption"
                    tone="muted"
                    style={styles.sectionSub}
                  >
                    Not available anywhere else
                  </LText>
                </View>
                {renderGrid(exclusive, 0)}
              </View>
            ) : null}

            {open.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionHead}>
                  <View style={styles.sectionTitleRow}>
                    <LText variant="subtitle" style={styles.sectionTitle}>
                      Open to all students in Lebanon
                    </LText>
                    {exclusive.length === 0 ? (
                      <LText variant="caption" tone="muted" style={styles.count}>
                        {countLabel}
                      </LText>
                    ) : null}
                  </View>
                  <LText
                    variant="caption"
                    tone="muted"
                    style={styles.sectionSub}
                  >
                    Any accredited university
                  </LText>
                </View>
                {renderGrid(open, exclusive.length)}
              </View>
            ) : null}
          </ContentFadeReveal>
        )}
      </View>
    );
  }

  return (
    <FlatList
      style={styles.root}
      contentContainerStyle={styles.content}
      data={nativeItems}
      keyExtractor={(item) => item.key}
      renderItem={renderNativeItem}
      ListHeaderComponent={controlsHeader}
      ListHeaderComponentStyle={styles.nativeListHeader}
      ListEmptyComponent={statusContent}
      initialNumToRender={5}
      maxToRenderPerBatch={5}
      windowSize={5}
      updateCellsBatchingPeriod={40}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    />
  );
}

const baseStyles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    paddingBottom: Platform.OS === "android" ? MOBILE_FOOTER_CLEARANCE : 64,
    // Native FlatList clips horizontal overflow; keep gutter wide enough for the 12px SVG side shadow.
    ...(Platform.OS === "web" ? null : { paddingHorizontal: 16 }),
  },
  nativeListHeader: {
    marginBottom: 16,
  },
  nativeSectionHead: {
    marginBottom: 12,
  },
  nativeSectionHeadGap: {
    marginTop: 14,
  },
  nativeCardRow: {
    paddingTop: 4,
    paddingBottom: 18,
    overflow: "visible",
  },
  nativeMultiRow: {
    flexDirection: "row",
    marginHorizontal: -6,
    paddingTop: 4,
    paddingBottom: 14,
    overflow: "visible",
  },
  page: {
    gap: 24,
    width: "100%",
    alignSelf: "stretch",
    minWidth: 0,
  },
  pageCompact: {
    gap: 16,
  },
  hero: {
    gap: 10,
    maxWidth: 640,
    alignSelf: "center",
    alignItems: "center",
    width: "100%",
    paddingTop: 8,
  },
  heroRule: {
    width: 40,
    height: 3,
    borderRadius: 2,
    backgroundColor: Studently.color.primary,
    marginBottom: 2,
  },
  kicker: {
    letterSpacing: 0.6,
    textAlign: "center",
  },
  title: {
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -0.8,
    textAlign: "center",
  },
  titleCompact: {
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.5,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 18,
    minHeight: 60,
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
    borderRadius: Studently.radius.pill,
    backgroundColor: Studently.color.surface,
    borderWidth: 1.5,
    borderColor: Studently.color.border,
    ...(Platform.OS === "web"
      ? ({ boxShadow: "0 4px 16px rgba(18, 24, 38, 0.06)" } as object)
      : null),
  },
  searchWrapCompact: {
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: 18,
  },
  searchInput: {
    flex: 1,
    fontFamily: Studently.type.bodyMedium,
    fontSize: 15,
    color: Studently.color.ink,
    padding: 0,
    minWidth: 0,
    ...(Platform.OS === "web"
      ? ({ outlineStyle: "none" } as object)
      : null),
  },
  clearBtn: {
    padding: 6,
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null),
  },
  filterRail: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "flex-start",
    flexWrap: "wrap",
    columnGap: 28,
    rowGap: 16,
    width: "100%",
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  filterRailRow: {
    flexWrap: "nowrap",
    alignItems: "stretch",
    columnGap: 10,
    rowGap: 0,
    paddingBottom: 10,
  },
  filterCol: {
    flex: 1,
    minWidth: 0,
    gap: 0,
  },
  railBlock: {
    gap: 4,
    justifyContent: "flex-start",
    minWidth: 0,
  },
  railUni: {
    flexGrow: 0,
    flexShrink: 0,
    maxWidth: "100%",
  },
  railScope: {
    flexGrow: 0,
    flexShrink: 0,
    maxWidth: "100%",
  },
  railBrowse: {
    flexGrow: 1,
    flexShrink: 0,
    flexBasis: 320,
    minWidth: 0,
  },
  railEyebrow: {
    letterSpacing: 0.8,
    fontSize: 11,
    lineHeight: 14,
    height: 14,
    marginBottom: 0,
  },
  scopeTabs: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    minHeight: 44,
  },
  scopeTab: {
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 6,
    minHeight: 44,
    justifyContent: "center",
    ...(Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null),
  },
  scopeTabHover: {
    opacity: 0.75,
  },
  scopeTabLabel: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 15,
    lineHeight: 20,
    color: Studently.color.inkMuted,
  },
  scopeTabLabelOn: {
    fontFamily: Studently.type.bodyBold,
    color: Studently.color.ink,
  },
  scopeUnderline: {
    marginTop: 4,
    height: 2,
    borderRadius: 1,
    backgroundColor: "transparent",
  },
  scopeUnderlineOn: {
    backgroundColor: Studently.color.primary,
  },
  catRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    alignContent: "flex-start",
    columnGap: 4,
    rowGap: 6,
    width: "100%",
    minHeight: 44,
    flexGrow: 0,
    flexShrink: 0,
    ...(Platform.OS === "web"
      ? ({ height: "auto", minHeight: "min-content" } as object)
      : null),
  },
  catScroll: {
    width: "100%",
    flexGrow: 0,
    flexShrink: 0,
  },
  catRowScroll: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingRight: 12,
    flexGrow: 0,
  },
  catItem: {
    flexShrink: 0,
    alignItems: "stretch",
    paddingHorizontal: 8,
    paddingTop: 4,
    minHeight: 44,
    justifyContent: "center",
    ...(Platform.OS === "web"
      ? ({
          cursor: "pointer",
          transitionProperty: "opacity",
          transitionDuration: "160ms",
          transitionTimingFunction: "ease-out",
        } as object)
      : null),
  },
  catItemHover: {
    opacity: 0.72,
  },
  catItemInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingBottom: 4,
    minHeight: 32,
  },
  catMark: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Studently.color.primaryMist,
    ...(Platform.OS === "web"
      ? ({
          transitionProperty: "background-color",
          transitionDuration: "180ms",
          transitionTimingFunction: "ease-out",
        } as object)
      : null),
  },
  catMarkOnPrimary: {
    backgroundColor: Studently.color.primary,
  },
  catLabel: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 14,
    lineHeight: 18,
    color: Studently.color.inkMuted,
  },
  catLabelOn: {
    fontFamily: Studently.type.bodyBold,
    color: Studently.color.ink,
  },
  catUnderline: {
    height: 2,
    borderRadius: 1,
    backgroundColor: "transparent",
  },
  catUnderlineOn: {
    backgroundColor: Studently.color.primary,
  },
  results: {
    gap: 28,
    width: "100%",
  },
  count: {
    fontFamily: Studently.type.bodyMedium,
    flexShrink: 0,
  },
  section: {
    gap: 14,
  },
  sectionHead: {
    gap: 2,
  },
  sectionTitleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: 10,
    rowGap: 2,
  },
  sectionTitle: {
    fontFamily: Studently.type.bodyBold,
    color: Studently.color.ink,
  },
  sectionSub: {
    flexShrink: 1,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -6,
    rowGap: 14,
    width: "100%",
    overflow: "visible",
  },
  gridCompact: {
    marginHorizontal: 0,
    rowGap: 20,
  },
  cell: {
    flexGrow: 0,
    flexShrink: 0,
    paddingHorizontal: 6,
    alignSelf: "stretch",
    minWidth: 0,
    maxWidth: "100%",
    overflow: "visible",
  },
  cellCompact: {
    paddingHorizontal: 0,
  },
});

const CATEGORY_PICKS: {
  key: BenefitCategory | "";
  label: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  accent: string;
  tint: string;
}[] = [
  {
    key: "",
    label: "All",
    icon: "apps-outline",
    accent: Studently.color.primary,
    tint: Studently.color.primaryMist,
  },
  ...BENEFIT_CATEGORY_ORDER.map((key) => {
    const meta = categoryMeta(key);
    return {
      key,
      label: meta.label,
      icon: meta.icon,
      accent: meta.accent,
      tint: meta.tint,
    };
  }),
];

function CategoryPicks({
  category,
  onPick,
}: {
  category: BenefitCategory | "";
  onPick: (next: BenefitCategory | "") => void;
}) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  return (
    <>
      {CATEGORY_PICKS.map((item) => {
        const on = category === item.key;
        const a11y =
          item.key === "" ? "All categories" : `${item.label} offers`;
        return (
          <Pressable
            key={item.key || "all"}
            onPress={() => {
              if (item.key === "") onPick("");
              else onPick(on ? "" : item.key);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={a11y}
            hitSlop={designSize(6)}
            style={({ hovered, pressed }) => [
              styles.catItem,
              (hovered || pressed) && !on && styles.catItemHover,
            ]}
          >
            <View style={styles.catItemInner}>
              <View
                style={[
                  styles.catMark,
                  { backgroundColor: item.tint },
                  on && { backgroundColor: item.accent },
                  item.key === "" && on && styles.catMarkOnPrimary,
                ]}
              >
                <Ionicons
                  name={item.icon}
                  size={designSize(14)}
                  color={on ? Studently.color.surface : item.accent}
                />
              </View>
              <LText
                variant="body"
                style={[styles.catLabel, on && styles.catLabelOn]}
              >
                {item.label}
              </LText>
            </View>
            <View
              style={[
                styles.catUnderline,
                on && { backgroundColor: item.accent },
              ]}
            />
          </Pressable>
        );
      })}
    </>
  );
}

function CategoryRail({
  compact,
  children,
}: {
  compact: boolean;
  children: ReactNode;
}) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  if (compact) {
    return (
      <ScrollView
        horizontal
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        style={styles.catScroll}
        contentContainerStyle={styles.catRowScroll}
        accessibilityRole="tablist"
        accessibilityLabel="Filter by category"
      >
        {children}
      </ScrollView>
    );
  }

  return (
    <View
      style={styles.catRow}
      accessibilityRole="tablist"
      accessibilityLabel="Filter by category"
    >
      {children}
    </View>
  );
}