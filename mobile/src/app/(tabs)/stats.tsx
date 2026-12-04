import {
  filterStatRows,
  GOALIE_COLUMNS,
  nationalityOptions,
  qualifiedGoalies,
  SKATER_COLUMNS,
  sortStatRows,
  teamOptions,
  type GoalieStatRow,
  type Match,
  type SkaterStatRow,
  type SortDir,
  type StatColumn,
} from "@tulospalvelu/shared";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  getSeasons,
  getStats,
  getTournamentMatches,
  getTournamentStats,
  getTournaments,
} from "../../api";
import { useFavorites } from "../../favorites";
import { matchPath, playerPath } from "../../links";
import { theme, type as font } from "../../theme";
import { LoadingBlock, StatusBlock, UpdatedLine } from "../../ui/chrome";
import { useContentWidth } from "../../ui/layout";
import { MatchCard } from "../../ui/MatchCard";
import { PlayerName } from "../../ui/PlayerName";
import { SelectButton } from "../../ui/SelectSheet";
import { StatTable } from "../../ui/StatTable";

type Scope = "liiga" | "nhl" | "intl";
type Kind = "skaters" | "goalies";
type Group = "all" | "forward" | "defense";

const DEFAULT_SORT: Record<Kind, { key: string; dir: SortDir }> = {
  skaters: { key: "points", dir: "desc" },
  goalies: { key: "savePct", dir: "desc" },
};

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (id: T) => void;
}) {
  return (
    <View style={styles.segment}>
      {options.map((option) => {
        const on = option.id === value;
        return (
          <Pressable
            key={option.id}
            testID={`segment-${option.id}`}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(option.id)}
            style={[styles.segmentItem, on && styles.segmentOn]}
          >
            <Text
              style={[styles.segmentText, on && styles.segmentTextOn]}
              numberOfLines={1}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function StatsScreen() {
  const { width, max, landscape } = useContentWidth();
  const cell = landscape ? styles.cell : null;
  const [scope, setScope] = useState<Scope>("liiga");
  const [season, setSeason] = useState<string | null>(null);
  const [tournament, setTournament] = useState<string | null>(null);
  const [intlView, setIntlView] = useState<"stats" | "matches">("stats");
  const [kind, setKind] = useState<Kind>("skaters");
  const [group, setGroup] = useState<Group>("all");
  const [teamId, setTeamId] = useState<string | null>(null);
  const [nationality, setNationality] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [qualified, setQualified] = useState(true);
  const [sort, setSort] = useState(DEFAULT_SORT.skaters);
  const favorites = useFavorites();

  const seasons = useQuery({
    queryKey: ["seasons", scope],
    queryFn: () => getSeasons(scope),
    enabled: scope !== "intl",
    staleTime: 6 * 60 * 60_000,
  });
  const tournaments = useQuery({
    queryKey: ["tournaments"],
    queryFn: getTournaments,
    enabled: scope === "intl",
    staleTime: 6 * 60 * 60_000,
  });
  const tournamentId =
    tournament ?? tournaments.data?.tournaments[0]?.id ?? null;
  const selectedSeason =
    season ?? seasons.data?.seasons.find((item) => item.current)?.id;

  const stats = useQuery({
    queryKey: [
      "stats",
      scope,
      scope === "intl" ? tournamentId : (selectedSeason ?? "current"),
    ],
    queryFn: () =>
      scope === "intl"
        ? getTournamentStats(tournamentId ?? "")
        : getStats(scope, selectedSeason),
    enabled: scope !== "intl" || Boolean(tournamentId),
    staleTime: 5 * 60_000,
  });
  const intlMatches = useQuery({
    queryKey: ["intl-matches", tournamentId],
    queryFn: () => getTournamentMatches(tournamentId ?? ""),
    enabled:
      scope === "intl" && intlView === "matches" && Boolean(tournamentId),
  });

  const table = stats.data?.table;
  const allRows = useMemo<(SkaterStatRow | GoalieStatRow)[]>(
    () =>
      kind === "skaters" ? (table?.skaters ?? []) : (table?.goalies ?? []),
    [kind, table],
  );
  const columns = (kind === "skaters"
    ? SKATER_COLUMNS
    : GOALIE_COLUMNS) as unknown as StatColumn<SkaterStatRow | GoalieStatRow>[];
  const rows = useMemo(() => {
    let list = filterStatRows(allRows, {
      query: search,
      teamId,
      nationality,
      group: kind === "skaters" ? group : "all",
    });
    if (kind === "goalies" && qualified) {
      const ok = new Set(qualifiedGoalies(allRows as GoalieStatRow[]));
      list = list.filter((row) => ok.has(row as GoalieStatRow));
    }
    const column = columns.find((item) => item.key === sort.key) ?? columns[0];
    if (!column) return list;
    return sortStatRows(list, column, sort.dir, (row) =>
      "points" in row ? row.points : row.wins,
    );
  }, [
    allRows,
    columns,
    group,
    kind,
    nationality,
    qualified,
    search,
    sort,
    teamId,
  ]);

  const teams = useMemo(() => teamOptions(allRows), [allRows]);
  const nations = useMemo(() => nationalityOptions(allRows), [allRows]);

  function changeScope(next: Scope) {
    setScope(next);
    setSeason(null);
    setTeamId(null);
    setNationality(null);
  }

  function changeKind(next: Kind) {
    setKind(next);
    setSort(DEFAULT_SORT[next]);
  }

  function onSort(key: string) {
    const column = columns.find((item) => item.key === key);
    setSort((current) => {
      if (current.key === key)
        return { key, dir: current.dir === "desc" ? "asc" : "desc" };
      return { key, dir: column?.ascending ? "asc" : "desc" };
    });
  }

  const activeFilters = [
    teamId,
    nationality,
    search.trim() || null,
    kind === "skaters" && group !== "all" ? group : null,
  ].filter(Boolean).length;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={[styles.content, { maxWidth: max }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={stats.isRefetching}
            onRefresh={() => void stats.refetch()}
            tintColor={theme.ice}
          />
        }
      >
        <Text style={font.title}>Tilastot</Text>
        <View style={landscape ? styles.pair : styles.stack}>
          <View style={cell}>
            <Segmented
              value={scope}
              onChange={changeScope}
              options={[
                { id: "liiga", label: "Liiga" },
                { id: "nhl", label: "NHL" },
                { id: "intl", label: "Maaottelut" },
              ]}
            />
          </View>
          <View style={[styles.row, cell]}>
            {scope === "intl" ? (
              <SelectButton
                label="Turnaus"
                value={tournamentId}
                options={(tournaments.data?.tournaments ?? []).map((item) => ({
                  id: item.id,
                  label: item.name,
                }))}
                onChange={(id) => setTournament(id)}
              />
            ) : (
              <SelectButton
                label="Kausi"
                value={selectedSeason ?? null}
                options={(seasons.data?.seasons ?? [])
                  .slice(0, 40)
                  .map((item) => ({
                    id: item.id,
                    label: item.label,
                    hint: item.current ? "nyt" : undefined,
                  }))}
                onChange={(id) => setSeason(id)}
              />
            )}
          </View>
        </View>
        {scope === "intl" ? (
          <Segmented
            value={intlView}
            onChange={setIntlView}
            options={[
              { id: "stats", label: "Tilastot" },
              { id: "matches", label: "Ottelut" },
            ]}
          />
        ) : null}

        {scope === "intl" && intlView === "matches" ? (
          <IntlMatches
            loading={intlMatches.isLoading}
            error={intlMatches.isError}
            matches={intlMatches.data?.matches ?? []}
            favorites={favorites}
            onRetry={() => intlMatches.refetch()}
          />
        ) : (
          <>
            <View style={landscape ? styles.pair : styles.stack}>
              <View style={cell}>
                <Segmented
                  value={kind}
                  onChange={changeKind}
                  options={[
                    { id: "skaters", label: "Kenttäpelaajat" },
                    { id: "goalies", label: "Maalivahdit" },
                  ]}
                />
              </View>
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Hae pelaajaa tai joukkuetta"
                placeholderTextColor={theme.faint}
                style={[styles.search, cell]}
                autoCorrect={false}
                clearButtonMode="while-editing"
                returnKeyType="search"
                testID="stats-search"
              />
            </View>
            <View style={landscape ? styles.pair : styles.stack}>
              <View style={[styles.row, cell]}>
                <SelectButton
                  label="Joukkue"
                  value={teamId}
                  allLabel="Kaikki"
                  options={teams.map((team) => ({
                    id: team.id,
                    label: team.label,
                  }))}
                  onChange={setTeamId}
                  testID="filter-team"
                />
                <SelectButton
                  label="Kansallisuus"
                  value={nationality}
                  allLabel="Kaikki"
                  options={nations.map((nation) => ({
                    id: nation.code,
                    label: nation.label,
                    prefix: nation.flag,
                    hint: String(nation.count),
                  }))}
                  onChange={setNationality}
                  testID="filter-nationality"
                />
              </View>
              <View style={cell}>
                {kind === "skaters" ? (
                  <Segmented
                    value={group}
                    onChange={setGroup}
                    options={[
                      { id: "all", label: "Kaikki" },
                      { id: "forward", label: "Hyökkääjät" },
                      { id: "defense", label: "Puolustajat" },
                    ]}
                  />
                ) : (
                  <Pressable
                    accessibilityRole="switch"
                    accessibilityState={{ checked: qualified }}
                    onPress={() => setQualified((value) => !value)}
                    style={styles.toggle}
                  >
                    <View style={[styles.box, qualified && styles.boxOn]}>
                      {qualified ? <Text style={styles.boxTick}>✓</Text> : null}
                    </View>
                    <Text style={styles.toggleText}>
                      Vain vakiovahdit (vähintään 30 % otteluista)
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.count}>
                {rows.length} {kind === "skaters" ? "pelaajaa" : "maalivahtia"}
                {activeFilters ? ` · ${activeFilters} suodatinta` : ""}
              </Text>
              {activeFilters ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setTeamId(null);
                    setNationality(null);
                    setSearch("");
                    setGroup("all");
                  }}
                >
                  <Text style={styles.clear}>Tyhjennä</Text>
                </Pressable>
              ) : null}
            </View>
            {table?.note ? <Text style={styles.note}>{table.note}</Text> : null}
            {stats.isLoading ? (
              <LoadingBlock label="Haetaan tilastoja" />
            ) : null}
            {stats.isError ? (
              <StatusBlock
                title="Tilastoja ei saatu"
                action="Yritä uudelleen"
                onAction={() => stats.refetch()}
              />
            ) : null}
            {table && rows.length === 0 ? (
              <StatusBlock
                title="Ei osumia"
                body="Muuta hakua tai suodattimia."
              />
            ) : null}
            {table && rows.length > 0 ? (
              <StatTable
                key={`${scope}-${kind}`}
                testID="stats-table"
                rows={rows}
                columns={columns}
                width={width}
                sortKey={sort.key}
                sortDir={sort.dir}
                onSort={onSort}
                place={(_row, index) => index + 1}
                rowKey={(row) => `${row.playerId}-${row.teamId ?? ""}`}
                onPressRow={
                  scope === "intl"
                    ? undefined
                    : (row) => router.push(playerPath(row.playerId))
                }
                renderName={(row) => (
                  <PlayerName
                    name={row.name}
                    nationality={row.nationality}
                    sub={
                      "positionCode" in row
                        ? `${row.teamAbbrev || row.teamName} · ${positionShort(row)}`
                        : row.teamAbbrev || row.teamName
                    }
                  />
                )}
              />
            ) : null}
            <UpdatedLine
              fetchedAt={stats.data?.fetchedAt}
              stale={stats.data?.stale}
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function positionShort(row: SkaterStatRow): string {
  if (row.group === "defense") return "P";
  const code = row.positionCode.toUpperCase();
  if (code === "C" || code === "KH") return "KH";
  if (code === "L" || code === "VL") return "VL";
  if (code === "R" || code === "OL") return "OL";
  return "H";
}

function IntlMatches({
  loading,
  error,
  matches,
  favorites,
  onRetry,
}: {
  loading: boolean;
  error: boolean;
  matches: Match[];
  favorites: ReturnType<typeof useFavorites>;
  onRetry: () => void;
}) {
  if (loading) return <LoadingBlock label="Haetaan otteluita" />;
  if (error)
    return (
      <StatusBlock
        title="Otteluita ei saatu"
        action="Yritä uudelleen"
        onAction={onRetry}
      />
    );
  if (!matches.length) return <StatusBlock title="Ei otteluita" />;
  const ordered = [...matches].reverse();
  return (
    <View style={styles.list}>
      {ordered.map((match) => (
        <MatchCard
          key={match.id}
          match={match}
          favorite={favorites.has}
          onToggle={favorites.toggle}
          onPress={() => router.push(matchPath(match.id))}
          showDate
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 120,
    gap: 12,
    width: "100%",
    alignSelf: "center",
  },
  row: { flexDirection: "row", gap: 8 },
  pair: { flexDirection: "row", gap: 12, alignItems: "center" },
  stack: { gap: 12 },
  cell: { flex: 1 },
  segment: {
    flexDirection: "row",
    backgroundColor: theme.pill,
    borderRadius: 12,
    padding: 3,
    gap: 3,
  },
  segmentItem: {
    flex: 1,
    minHeight: 38,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  segmentOn: { backgroundColor: theme.text },
  segmentText: { color: theme.muted, fontSize: 14, fontWeight: "700" },
  segmentTextOn: { color: theme.bg },
  search: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.line,
    color: theme.text,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  toggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 40,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: theme.faint,
    alignItems: "center",
    justifyContent: "center",
  },
  boxOn: { backgroundColor: theme.ice, borderColor: theme.ice },
  boxTick: { color: theme.bg, fontSize: 13, fontWeight: "900" },
  toggleText: { color: theme.muted, fontSize: 14, fontWeight: "600", flex: 1 },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  count: { color: theme.faint, fontSize: 13, fontWeight: "600" },
  clear: { color: theme.ice, fontSize: 14, fontWeight: "700" },
  note: { color: theme.muted, fontSize: 13, lineHeight: 19 },
  list: { gap: 10 },
});
