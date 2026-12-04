import {
  formatGoalDifference,
  formatHelsinkiTime,
  GOALIE_COLUMNS,
  SKATER_COLUMNS,
  sortStatRows,
  teamStatRows,
  type GoalieStatRow,
  type SkaterStatRow,
  type SortDir,
  type StatColumn,
  type StatsTable,
  type TeamProfile,
} from '@tulospalvelu/shared';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getSeasons, getStats, getTeamProfile } from '../../../api';
import { useFavorites } from '../../../favorites';
import { matchPath, playerPath } from '../../../links';
import { theme, type as font } from '../../../theme';
import { LoadingBlock, SeasonBar, StatusBlock } from '../../../ui/chrome';
import { useContentWidth } from '../../../ui/layout';
import { TeamBadge } from '../../../ui/MatchCard';
import { PlayerName } from '../../../ui/PlayerName';
import { StatTable } from '../../../ui/StatTable';


export default function TeamScreen() {
  const params = useLocalSearchParams<{ league: string; id: string }>();
  const league = String(params.league || '');
  const key = decodeURIComponent(String(params.id || ''));
  const favorites = useFavorites();
  const [season, setSeason] = useState<string | undefined>(undefined);
  const seasons = useQuery({ queryKey: ['seasons', league], queryFn: () => getSeasons(league), staleTime: 6 * 60 * 60_000 });
  const selected = season ?? seasons.data?.seasons.find((item) => item.current)?.id;
  const query = useQuery({
    queryKey: ['team', league, key, selected ?? 'current'],
    queryFn: () => getTeamProfile(league, key, selected),
  });
  const stats = useQuery({
    queryKey: ['stats', league, selected ?? 'current'],
    queryFn: () => getStats(league, selected),
    enabled: Boolean(query.data),
    staleTime: 5 * 60_000,
  });
  const { max } = useContentWidth();
  const profile = query.data?.team;
  const teamId = profile?.team.id ?? `${league}:${key}`;
  const viewingFinished = seasons.data?.seasons.find((item) => item.id === selected)?.finished === true;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={[styles.content, { maxWidth: max }]}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
          <Text style={styles.backText}>‹ Takaisin</Text>
        </Pressable>
        {query.isLoading ? <LoadingBlock label="Haetaan joukkuetta" /> : null}
        {query.isError ? <StatusBlock title="Joukkuetta ei saatu auki" action="Yritä uudelleen" onAction={() => query.refetch()} /> : null}
        {profile ? (
          <>
            <View style={styles.head}>
              <TeamBadge team={profile.team} size={44} />
              <Text style={[font.title, styles.name]}>{profile.team.name}</Text>
              <Pressable accessibilityRole="button" onPress={() => favorites.toggle(teamId)}>
                <Text style={[styles.star, favorites.has(teamId) && styles.starOn]}>{favorites.has(teamId) ? '★' : '☆'}</Text>
              </Pressable>
            </View>
            <SeasonBar seasons={seasons.data?.seasons ?? []} value={selected ?? ''} onChange={setSeason} />
            {profile.standing ? (
              <Text style={styles.meta}>
                Sija {profile.standing.leagueSequence || profile.standing.rank} · {profile.standing.points} pistettä ·{' '}
                {profile.standing.wins}-{profile.standing.losses}-{profile.standing.otLosses ?? 0} · maaliero{' '}
                {formatGoalDifference(profile.standing.goalsFor - profile.standing.goalsAgainst)}
              </Text>
            ) : (
              <Text style={styles.meta}>Sarjasijoitusta ei saatu tästä tietolähteestä.</Text>
            )}

            <Text style={styles.heading}>Kokoonpano</Text>
            {profile.roster.length === 0 ? <Text style={styles.empty}>Kokoonpanoa ei saatu tästä tietolähteestä.</Text> : null}
            {profile.roster.length ? <Roster profile={profile} table={stats.data?.table} loadingStats={stats.isLoading} /> : null}

            <Text style={styles.heading}>Tulokset</Text>
            {profile.recent.length === 0 ? (
              <Text style={styles.empty}>
                {viewingFinished
                  ? 'Ottelukohtaista historiaa ei ole tässä näkymässä. Kauden tulos on sarjasijoituksessa ja kausilistassa.'
                  : 'Viimeisiä otteluita ei ole tällä näkymällä.'}
              </Text>
            ) : null}
            {profile.recent.map((game) => (
              <Pressable key={game.matchId} accessibilityRole="button" onPress={() => router.push(matchPath(game.matchId))} style={styles.game}>
                <Text style={styles.playerName}>
                  {game.home ? 'koti' : 'vieras'} · {game.opponent}
                </Text>
                <Text style={styles.playerMeta}>
                  {game.goalsFor ?? ''}-{game.goalsAgainst ?? ''} · {formatHelsinkiTime(game.startUtc)}
                </Text>
              </Pressable>
            ))}

            {viewingFinished ? null : (
              <>
                <Text style={styles.heading}>Tulossa</Text>
                {profile.upcoming.length === 0 ? <Text style={styles.empty}>Tulevia otteluita ei näy lähiajalla.</Text> : null}
                {profile.upcoming.map((game) => (
                  <Pressable key={game.matchId} accessibilityRole="button" onPress={() => router.push(matchPath(game.matchId))} style={styles.game}>
                    <Text style={styles.playerName}>
                      {game.home ? 'koti' : 'vieras'} · {game.opponent}
                    </Text>
                    <Text style={styles.playerMeta}>{formatHelsinkiTime(game.startUtc)}</Text>
                  </Pressable>
                ))}
              </>
            )}

            <Text style={styles.heading}>Kaudet</Text>
            {profile.historyNote ? <Text style={styles.empty}>{profile.historyNote}</Text> : null}
            {profile.seasons.map((season) => (
              <View key={season.season} style={styles.game}>
                <Text style={styles.playerName}>
                  {season.season}
                  {season.rank ? ` · sija ${season.rank}` : ''}
                </Text>
                <Text style={styles.playerMeta}>
                  {season.games} ottelua · {season.wins}-{season.losses}
                  {season.points != null ? ` · ${season.points} pistettä` : ''} · {season.goalsFor}:{season.goalsAgainst}
                </Text>
              </View>
            ))}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Roster({ profile, table, loadingStats }: { profile: TeamProfile; table?: StatsTable; loadingStats: boolean }) {
  const { width } = useContentWidth();
  const [kind, setKind] = useState<'skaters' | 'goalies'>('skaters');
  const [sort, setSort] = useState<{ key: string; dir: SortDir }>({ key: 'points', dir: 'desc' });
  const rows = useMemo(() => teamStatRows(profile.team, profile.roster, table), [profile, table]);
  const list = (kind === 'skaters' ? rows.skaters : rows.goalies) as (SkaterStatRow | GoalieStatRow)[];
  const columns = (kind === 'skaters' ? SKATER_COLUMNS : GOALIE_COLUMNS) as unknown as StatColumn<SkaterStatRow | GoalieStatRow>[];
  const column = columns.find((item) => item.key === sort.key) ?? columns[0];
  const sorted = column ? sortStatRows(list, column, sort.dir) : list;
  return (
    <View style={styles.group}>
      <View style={styles.segment}>
        {(['skaters', 'goalies'] as const).map((id) => (
          <Pressable
            key={id}
            accessibilityRole="button"
            onPress={() => {
              setKind(id);
              setSort(id === 'skaters' ? { key: 'points', dir: 'desc' } : { key: 'gamesPlayed', dir: 'desc' });
            }}
            style={[styles.segmentItem, kind === id && styles.segmentOn]}
          >
            <Text style={[styles.segmentText, kind === id && styles.segmentTextOn]}>{id === 'skaters' ? 'Kenttäpelaajat' : 'Maalivahdit'}</Text>
          </Pressable>
        ))}
      </View>
      {loadingStats ? <Text style={styles.playerMeta}>Haetaan tarkempia tilastoja…</Text> : null}
      <StatTable
        key={kind}
        rows={sorted}
        columns={columns}
        width={width}
        sortKey={sort.key}
        sortDir={sort.dir}
        onSort={(key) => {
          const picked = columns.find((item) => item.key === key);
          setSort((current) => (current.key === key ? { key, dir: current.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: picked?.ascending ? 'asc' : 'desc' }));
        }}
        rowKey={(row) => row.playerId}
        onPressRow={(row) => router.push(playerPath(row.playerId))}
        renderName={(row) => {
          const number = profile.roster.find((player) => player.id === row.playerId)?.sweaterNumber;
          const position = 'group' in row ? (row.group === 'defense' ? 'Puolustaja' : 'Hyökkääjä') : 'Maalivahti';
          return <PlayerName name={row.name} nationality={row.nationality} sub={[number != null ? `#${number}` : '', position].filter(Boolean).join(' · ')} />;
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  content: { paddingHorizontal: 16, paddingBottom: 48, gap: 10, width: '100%', alignSelf: 'center' },
  back: { alignSelf: 'flex-start', paddingVertical: 8 },
  backText: { color: theme.ice, fontSize: 16, fontWeight: '700' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1 },
  star: { color: theme.faint, fontSize: 28 },
  starOn: { color: theme.gold },
  meta: { color: theme.muted, fontSize: 15, lineHeight: 22 },
  heading: { color: theme.text, fontSize: 18, fontWeight: '800', marginTop: 10 },
  empty: { color: theme.muted, fontSize: 15, lineHeight: 22 },
  group: { gap: 6 },
  groupLabel: { color: theme.ice, fontSize: 14, fontWeight: '800', marginTop: 4 },
  player: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.card, borderRadius: 12, padding: 10, borderWidth: 1, borderColor: theme.line },
  number: { width: 28, color: theme.faint, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  playerBody: { flex: 1 },
  playerName: { color: theme.text, fontSize: 16, fontWeight: '700' },
  playerMeta: { color: theme.muted, fontSize: 14, marginTop: 2 },
  segment: { flexDirection: 'row', backgroundColor: theme.pill, borderRadius: 12, padding: 3, gap: 3 },
  segmentItem: { flex: 1, minHeight: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: theme.text },
  segmentText: { color: theme.muted, fontSize: 14, fontWeight: '700' },
  segmentTextOn: { color: theme.bg },
  game: { backgroundColor: theme.card, borderRadius: 12, borderWidth: 1, borderColor: theme.line, padding: 12, gap: 2 },
});
