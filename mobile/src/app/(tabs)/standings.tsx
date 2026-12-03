import {
  formatGoalDifference,
  formatPlusMinus,
  groupNhlStandings,
  overallStandings,
  type LeaderBoard,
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

type LeaguePick = 'liiga' | 'nhl';
type NhlView = 'divisions' | 'wildcard' | 'overall';
type Mode = 'table' | 'leaders';

export default function StandingsScreen() {
  const [league, setLeague] = useState<LeaguePick>('liiga');
  const [season, setSeason] = useState<string | undefined>(undefined);
  const [nhlView, setNhlView] = useState<NhlView>('divisions');
  const [mode, setMode] = useState<Mode>('table');
  const favorites = useFavorites();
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
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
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
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={styles.table}>
        <View style={styles.header}>
          <Text style={[styles.cell, styles.rank]}>#</Text>
          <Text style={[styles.cell, styles.teamHead]}>Joukkue</Text>
          <Text style={styles.cell}>O</Text>
          <Text style={styles.cell}>V</Text>
          <Text style={styles.cell}>H</Text>
          {showTies ? <Text style={styles.cell}>T</Text> : null}
          <Text style={styles.cell}>JA</Text>
          <Text style={styles.cell}>ME</Text>
          <Text style={styles.cell}>PST</Text>
        </View>
        {rows.map((row, index) => {
          const team = teams.get(row.teamId);
          const on = favorite(row.teamId);
          return (
            <View key={row.teamId} style={styles.header}>
              <Text style={[styles.cell, styles.rank, row.zone === 'playoff' && styles.rankIn]}>{place(row, index)}</Text>
              <Pressable accessibilityRole="button" onPress={() => router.push(teamPath(row.teamId))} style={styles.teamHead}>
                <Text numberOfLines={1} style={styles.teamName}>
                  {team?.name ?? row.teamId}
                </Text>
              </Pressable>
              <Text style={styles.cell}>{row.played}</Text>
              <Text style={styles.cell}>{row.wins}</Text>
              <Text style={styles.cell}>{row.losses}</Text>
              {showTies ? <Text style={styles.cell}>{row.draws ?? 0}</Text> : null}
              <Text style={styles.cell}>{row.otLosses ?? 0}</Text>
              <Text style={styles.cell}>{formatGoalDifference(formatGoalDifferenceNumber(row))}</Text>
              <Text style={[styles.cell, styles.points]}>{row.points}</Text>
              <Pressable accessibilityRole="button" onPress={() => onToggle(row.teamId)}>
                <Text style={[styles.star, on && styles.starOn]}>{on ? '★' : '☆'}</Text>
              </Pressable>
              {row.form ? <Text style={styles.form}>{row.form}</Text> : null}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

function formatGoalDifferenceNumber(row: StandingRow): number {
  return row.goalsFor - row.goalsAgainst;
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
  content: { paddingHorizontal: 16, paddingBottom: 120, gap: 12, width: '100%', maxWidth: 860, alignSelf: 'center' },
  switch: { flexDirection: 'row', gap: 8 },
  pill: { flex: 1, minHeight: 44, borderRadius: 999, backgroundColor: theme.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  pillOn: { backgroundColor: theme.text },
  pillText: { color: theme.muted, fontSize: 14, fontWeight: '700' },
  pillTextOn: { color: theme.bg },
  group: { gap: 8 },
  division: { color: theme.ice, fontSize: 15, fontWeight: '700', marginTop: 4 },
  table: { minWidth: 560, gap: 4 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 },
  cell: { width: 36, color: theme.muted, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'], textAlign: 'right' },
  rank: { width: 28, textAlign: 'left', color: theme.muted },
  rankIn: { color: theme.gold },
  teamHead: { width: 160 },
  teamName: { color: theme.text, fontSize: 15, fontWeight: '700' },
  points: { color: theme.text, fontSize: 16, fontWeight: '800' },
  star: { color: theme.faint, fontSize: 18, width: 22, textAlign: 'center' },
  starOn: { color: theme.gold },
  form: { color: theme.faint, fontSize: 12, width: 36 },
  note: { color: theme.muted, fontSize: 14, lineHeight: 20 },
  leader: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.card, borderRadius: 12, padding: 10, borderWidth: 1, borderColor: theme.line },
  leaderBody: { flex: 1 },
  rankText: { width: 24, color: theme.muted, fontWeight: '800' },
});
