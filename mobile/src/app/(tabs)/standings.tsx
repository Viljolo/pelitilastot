import {
  formatGoalDifference,
  formatPlusMinus,
  groupNhlStandings,
  overallStandings,
  type LeaderBoard,
  type SortDir,
  type StatColumn,
  type StandingRow,
  type Team,
} from '@tulospalvelu/shared';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getLeaders, getSeasons, getStandings } from '../../api';
import { useFavorites } from '../../favorites';
import { playerPath, teamPath } from '../../links';
import { theme, type as font } from '../../theme';
import { LoadingBlock, SeasonBar, SectionLabel, StatusBlock, UpdatedLine } from '../../ui/chrome';
import { useContentWidth } from '../../ui/layout';
import { TeamBadge } from '../../ui/MatchCard';
import { StatTable } from '../../ui/StatTable';

type LeaguePick = 'liiga' | 'nhl';
type NhlView = 'divisions' | 'wildcard' | 'overall';
type Mode = 'table' | 'leaders';

export default function StandingsScreen() {
  const [league, setLeague] = useState<LeaguePick>('liiga');
  const [season, setSeason] = useState<string | undefined>(undefined);
  const [nhlView, setNhlView] = useState<NhlView>('divisions');
  const [mode, setMode] = useState<Mode>('table');
  const favorites = useFavorites();
  const { max } = useContentWidth();
  const seasons = useQuery({ queryKey: ['seasons', league], queryFn: () => getSeasons(league), staleTime: 6 * 60 * 60_000 });
  const selected = season ?? seasons.data?.seasons.find((item) => item.current)?.id;
  const query = useQuery({
    queryKey: ['standings', league, selected ?? 'current'],
    queryFn: () => getStandings(league, selected),
    refetchInterval: seasons.data?.seasons.find((item) => item.id === selected)?.finished ? false : 60_000,
  });
  const leaders = useQuery({
    queryKey: ['leaders', league],
    queryFn: () => getLeaders(league),
    enabled: mode === 'leaders',
  });
  const teams = new Map((query.data?.teams ?? []).map((team) => [team.id, team]));
  const rows = query.data?.rows ?? [];
  const groups = league === 'nhl' ? groupNhlStandings(rows) : [];
  const flat = groups.length === 0;
  const showTies = rows.some((row) => row.draws != null);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={[styles.content, { maxWidth: max }]}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => {
              void query.refetch();
            }}
            tintColor={theme.ice}
          />
        }
      >
        <Text style={font.title}>Sarjataulukot</Text>
        <View style={styles.switch}>
          {(['liiga', 'nhl'] as LeaguePick[]).map((id) => (
            <Pressable
              key={id}
              onPress={() => {
                setLeague(id);
                setSeason(undefined);
                setMode('table');
              }}
              style={[styles.pill, league === id && styles.pillOn]}
            >
              <Text style={[styles.pillText, league === id && styles.pillTextOn]}>{id === 'liiga' ? 'Liiga' : 'NHL'}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.switch}>
          <Pressable onPress={() => setMode('table')} style={[styles.pill, mode === 'table' && styles.pillOn]}>
            <Text style={[styles.pillText, mode === 'table' && styles.pillTextOn]}>Taulukko</Text>
          </Pressable>
          <Pressable onPress={() => setMode('leaders')} style={[styles.pill, mode === 'leaders' && styles.pillOn]}>
            <Text style={[styles.pillText, mode === 'leaders' && styles.pillTextOn]}>Pistepörssi</Text>
          </Pressable>
        </View>
        <SeasonBar seasons={seasons.data?.seasons ?? []} value={selected ?? ''} onChange={setSeason} />
        {mode === 'table' && league === 'nhl' && !flat ? (
          <View style={styles.switch}>
            {(['divisions', 'wildcard', 'overall'] as NhlView[]).map((id) => (
              <Pressable key={id} onPress={() => setNhlView(id)} style={[styles.pill, nhlView === id && styles.pillOn]}>
                <Text style={[styles.pillText, nhlView === id && styles.pillTextOn]}>
                  {id === 'divisions' ? 'Divisioonat' : id === 'wildcard' ? 'Wild card' : 'Koko liiga'}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <UpdatedLine fetchedAt={query.data?.fetchedAt} stale={query.data?.stale} />
        {query.isLoading || seasons.isLoading ? <LoadingBlock label="Haetaan sarjataulukkoa" /> : null}
        {query.isError ? <StatusBlock title="Sarjataulukkoa ei saatu" action="Yritä uudelleen" onAction={() => query.refetch()} /> : null}

        {mode === 'leaders' ? <Leaders board={leaders.data} loading={leaders.isLoading} error={leaders.isError} onRetry={() => leaders.refetch()} /> : null}

        {mode === 'table' && query.data && (flat || league === 'liiga' || nhlView === 'overall') ? (
          <Table
            rows={league === 'nhl' && nhlView === 'overall' ? overallStandings(rows) : [...rows].sort((a, b) => a.rank - b.rank || b.points - a.points)}
            teams={teams}
            showTies={showTies}
            place={(row, index) => (nhlView === 'overall' ? index + 1 : row.rank || index + 1)}
            favorite={favorites.has}
            onToggle={favorites.toggle}
          />
        ) : null}
        {mode === 'table' && league === 'nhl' && !flat && nhlView === 'divisions'
          ? groups.map((conference) => (
              <View key={conference.conference} style={styles.group}>
                <SectionLabel>{conference.label}</SectionLabel>
                {conference.divisions.map((division) => (
                  <View key={division.division} style={styles.group}>
                    <Text style={styles.division}>{division.label}</Text>
                    <Table
                      rows={division.rows}
                      teams={teams}
                      showTies={showTies}
                      place={(row) => row.divisionSequence || row.rank}
                      favorite={favorites.has}
                      onToggle={favorites.toggle}
                    />
                  </View>
                ))}
              </View>
            ))
          : null}
        {mode === 'table' && league === 'nhl' && !flat && nhlView === 'wildcard'
          ? groups.map((conference) => (
              <View key={conference.conference} style={styles.group}>
                <SectionLabel>{conference.label}</SectionLabel>
                <Table
                  rows={conference.wildcard}
                  teams={teams}
                  showTies={showTies}
                  place={(row) => row.wildcardSequence || row.rank}
                  favorite={favorites.has}
                  onToggle={favorites.toggle}
                />
              </View>
            ))
          : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function standingColumns(showTies: boolean): StatColumn<StandingRow>[] {
  const num = (pick: (row: StandingRow) => number | null | undefined) => (row: StandingRow) => {
    const value = pick(row);
    return value == null ? null : value;
  };
  const columns: StatColumn<StandingRow>[] = [
    { key: 'played', label: 'O', title: 'Ottelut', priority: 0, width: 26, value: num((row) => row.played), format: (row) => String(row.played) },
    { key: 'wins', label: 'V', title: 'Voitot', priority: 1, width: 26, value: num((row) => row.wins), format: (row) => String(row.wins) },
    { key: 'losses', label: 'H', title: 'Häviöt', priority: 1, width: 26, ascending: true, value: num((row) => row.losses), format: (row) => String(row.losses) },
    { key: 'otLosses', label: 'JA', title: 'Jatkoaikahäviöt', priority: 3, width: 26, ascending: true, value: num((row) => row.otLosses ?? 0), format: (row) => String(row.otLosses ?? 0) },
    { key: 'diff', label: 'ME', title: 'Maaliero', priority: 2, width: 36, value: (row) => row.goalsFor - row.goalsAgainst, format: (row) => formatGoalDifference(row.goalsFor - row.goalsAgainst) },
    { key: 'goals', label: 'M', title: 'Tehdyt–päästetyt', priority: 4, width: 58, value: (row) => row.goalsFor, format: (row) => `${row.goalsFor}–${row.goalsAgainst}` },
    { key: 'ppg', label: 'P/O', title: 'Pisteet per ottelu', priority: 5, width: 38, value: (row) => (row.played ? row.points / row.played : null), format: (row) => (row.played ? (row.points / row.played).toFixed(2).replace('.', ',') : '–') },
    { key: 'points', label: 'P', title: 'Pisteet', priority: 0, width: 30, value: num((row) => row.points), format: (row) => String(row.points) },
  ];
  if (showTies) {
    columns.splice(3, 0, { key: 'draws', label: 'T', title: 'Tasapelit', priority: 3, width: 26, value: num((row) => row.draws ?? 0), format: (row) => String(row.draws ?? 0) });
  }
  return columns;
}

function Table({
  rows,
  teams,
  showTies,
  place,
  favorite,
  onToggle,
}: {
  rows: StandingRow[];
  teams: Map<string, Team>;
  showTies: boolean;
  place: (row: StandingRow, index: number) => number;
  favorite: (id: string) => boolean;
  onToggle: (id: string) => void;
}) {
  const { width } = useContentWidth();
  const [sort, setSort] = useState<{ key: string; dir: SortDir } | null>(null);
  const columns = standingColumns(showTies);
  const placeOf = new Map(rows.map((row, index) => [row.teamId, place(row, index)]));
  const column = sort ? columns.find((item) => item.key === sort.key) : undefined;
  const ordered = column && sort
    ? [...rows].sort((a, b) => {
        const diff = (column.value(a) ?? -Infinity) - (column.value(b) ?? -Infinity);
        return (sort.dir === 'asc' ? diff : -diff) || (placeOf.get(a.teamId) ?? 0) - (placeOf.get(b.teamId) ?? 0);
      })
    : rows;
  return (
    <StatTable
      rows={ordered}
      columns={columns}
      width={width}
      nameMin={136}
      nameLabel="Joukkue"
      sortKey={sort?.key ?? null}
      sortDir={sort?.dir}
      onSort={(key) =>
        setSort((current) => {
          const picked = columns.find((item) => item.key === key);
          if (current?.key === key) return current.dir === (picked?.ascending ? 'asc' : 'desc') ? { key, dir: picked?.ascending ? 'desc' : 'asc' } : null;
          return { key, dir: picked?.ascending ? 'asc' : 'desc' };
        })
      }
      place={(row) => placeOf.get(row.teamId) ?? ''}
      rowKey={(row) => row.teamId}
      onPressRow={(row) => router.push(teamPath(row.teamId))}
      highlight={(row) => favorite(row.teamId)}
      pageSize={100}
      renderName={(row) => {
        const team = teams.get(row.teamId);
        const on = favorite(row.teamId);
        return (
          <View style={styles.nameRow}>
            <View style={[styles.zone, row.zone === 'playoff' && styles.zoneIn, row.zone === 'relegation' && styles.zoneOut]} />
            <TeamBadge team={team} size={24} />
            <Text numberOfLines={1} style={styles.teamName}>
              {team?.shortName || team?.name || row.teamId}
            </Text>
            {on ? <Text style={styles.starOn}>★</Text> : null}
          </View>
        );
      }}
    />
  );
}

function Leaders({
  board,
  loading,
  error,
  onRetry,
}: {
  board?: LeaderBoard;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}) {
  if (loading) return <LoadingBlock label="Haetaan pistepörssiä" />;
  if (error) return <StatusBlock title="Pistepörssiä ei saatu" action="Yritä uudelleen" onAction={onRetry} />;
  if (!board) return null;
  const groups = [...board.skaters, ...board.goalies];
  return (
    <View style={styles.group}>
      {board.goalieNote ? <Text style={styles.note}>{board.goalieNote}</Text> : null}
      {groups.map((group) => (
        <View key={group.id} style={styles.group}>
          <SectionLabel>{group.label}</SectionLabel>
          {group.rows.map((row, index) => (
            <Pressable key={row.playerId} accessibilityRole="button" onPress={() => router.push(playerPath(row.playerId))} style={styles.leader}>
              <Text style={styles.rankText}>{index + 1}</Text>
              <View style={styles.leaderBody}>
                <Text style={styles.teamName}>{row.name}</Text>
                <Text style={styles.note}>{row.teamName}</Text>
              </View>
              <Text style={styles.points}>{row.valueText || formatPlusMinus(row.value) || row.value}</Text>
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  content: { paddingHorizontal: 16, paddingBottom: 120, gap: 12, width: '100%', alignSelf: 'center' },
  switch: { flexDirection: 'row', gap: 8 },
  pill: { flex: 1, minHeight: 44, borderRadius: 999, backgroundColor: theme.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  pillOn: { backgroundColor: theme.text },
  pillText: { color: theme.muted, fontSize: 14, fontWeight: '700' },
  pillTextOn: { color: theme.bg },
  group: { gap: 8 },
  division: { color: theme.ice, fontSize: 15, fontWeight: '700', marginTop: 4 },
  teamName: { color: theme.text, fontSize: 15, fontWeight: '700', flexShrink: 1 },
  zone: { width: 3, height: 22, borderRadius: 2, backgroundColor: 'transparent' },
  zoneIn: { backgroundColor: theme.gold },
  zoneOut: { backgroundColor: theme.live },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  points: { color: theme.text, fontSize: 16, fontWeight: '800' },
  star: { color: theme.faint, fontSize: 18, width: 22, textAlign: 'center' },
  starOn: { color: theme.gold },
  note: { color: theme.muted, fontSize: 14, lineHeight: 20 },
  leader: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.card, borderRadius: 12, padding: 10, borderWidth: 1, borderColor: theme.line },
  leaderBody: { flex: 1 },
  rankText: { width: 24, color: theme.muted, fontWeight: '800' },
});
