import {
  BOX_GOALIE_COLUMNS,
  BOX_SKATER_COLUMNS,
  boxTotals,
  clockLabel,
  describeEvent,
  LEAGUES,
  periodShort,
  periodTitle,
  type BoxGoalie,
  type BoxSkater,
  type BoxTeam,
  type Match,
  type MatchEvent,
  type SortDir,
  type StatColumn,
  type Team,
} from '@tulospalvelu/shared';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getMatch } from '../../../api';
import { playerPath, teamPath } from '../../../links';
import { theme } from '../../../theme';
import { LoadingBlock, StatusBlock, UpdatedLine } from '../../../ui/chrome';
import { useContentWidth } from '../../../ui/layout';
import { TeamBadge } from '../../../ui/MatchCard';
import { PlayerName } from '../../../ui/PlayerName';
import { StatTable } from '../../../ui/StatTable';

type Tab = 'events' | 'players';

function teamLabel(team: Team | undefined, fallback: string) {
  return team?.abbrev || team?.shortName || team?.name || fallback;
}

export default function GameScreen() {
  const params = useLocalSearchParams<{ league: string; id: string }>();
  const league = String(params.league || '');
  const key = decodeURIComponent(String(params.id || ''));
  const { max } = useContentWidth(640, 1100);
  const [tab, setTab] = useState<Tab>('events');
  const query = useQuery({
    queryKey: ['match', league, key],
    queryFn: () => getMatch(league, key),
    refetchInterval: (current) => {
      const status = current.state.data?.match.status;
      return status === 'live' || status === 'intermission' ? 15_000 : 60_000;
    },
  });
  const match = query.data?.match;
  const hasBox = Boolean(match?.boxscore && (match.boxscore.home.skaters.length || match.boxscore.away.skaters.length));

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={[styles.content, { maxWidth: max }]}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={theme.ice} />}
      >
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back} hitSlop={8}>
          <Text style={styles.backText}>‹ Takaisin</Text>
        </Pressable>
        {query.isLoading ? <LoadingBlock label="Haetaan ottelua" /> : null}
        {query.isError ? <StatusBlock title="Ottelua ei saatu auki" action="Yritä uudelleen" onAction={() => query.refetch()} /> : null}
        {match ? (
          <>
            <Scoreboard match={match} />
            <Summary match={match} />
            {hasBox ? (
              <View style={styles.segment}>
                {(['events', 'players'] as Tab[]).map((id) => (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: tab === id }}
                    onPress={() => setTab(id)}
                    style={[styles.segmentItem, tab === id && styles.segmentOn]}
                    testID={`game-tab-${id}`}
                  >
                    <Text style={[styles.segmentText, tab === id && styles.segmentTextOn]}>{id === 'events' ? 'Tapahtumat' : 'Pelaajat'}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {tab === 'players' && hasBox && match.boxscore ? <BoxScoreView match={match} /> : <Events match={match} />}
            <UpdatedLine fetchedAt={query.data?.fetchedAt} stale={query.data?.stale} />
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Scoreboard({ match }: { match: Match }) {
  const live = match.status === 'live' || match.status === 'intermission';
  const showScore = match.status !== 'scheduled' && match.status !== 'postponed';
  const competition = match.competition ?? LEAGUES[match.leagueId]?.name ?? match.leagueId;
  return (
    <View style={styles.card}>
      <Text style={styles.competition}>{competition}</Text>
      <View style={styles.scoreRow}>
        <SideHead team={match.awayTeam} fallback="Vieras" national={Boolean(match.competition)} />
        <View style={styles.scoreMid}>
          <Text style={styles.bigScore} testID="game-score">
            {showScore ? `${match.away.score ?? 0} – ${match.home.score ?? 0}` : '–'}
          </Text>
          <Text style={[styles.state, live && styles.stateLive]}>{clockLabel(match)}</Text>
        </View>
        <SideHead team={match.homeTeam} fallback="Koti" national={Boolean(match.competition)} />
      </View>
      {match.venue ? <Text style={styles.venue}>{match.venue}</Text> : null}
    </View>
  );
}

function SideHead({ team, fallback, national }: { team?: Team; fallback: string; national: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={!team?.id || national}
      onPress={() => team?.id && router.push(teamPath(team.id))}
      style={styles.sideHead}
    >
      <TeamBadge team={team} size={52} />
      <Text style={styles.sideName} numberOfLines={2}>
        {team?.name ?? fallback}
      </Text>
    </Pressable>
  );
}

function Summary({ match }: { match: Match }) {
  const periods = match.periodScores ?? [];
  const penalties = (match.events ?? []).filter((event): event is Extract<MatchEvent, { type: 'penalty' }> => event.type === 'penalty');
  const pim = (teamId: string) => penalties.filter((event) => event.teamId === teamId).reduce((total, event) => total + event.minutes, 0);
  const awayBox = boxTotals(match.boxscore?.away);
  const homeBox = boxTotals(match.boxscore?.home);
  const shots = match.shots ?? (awayBox.shots != null && homeBox.shots != null ? { away: awayBox.shots, home: homeBox.shots } : null);
  const pp = (teamId: string) =>
    (match.events ?? []).filter((event) => event.type === 'goal' && event.teamId === teamId && event.strength === 'pp').length;
  const bars: { label: string; away: number; home: number }[] = [];
  if (shots) bars.push({ label: 'Laukaukset maalia kohti', away: shots.away, home: shots.home });
  if (match.status !== 'scheduled') {
    const awayPim = penalties.length ? pim(match.away.teamId) : awayBox.penaltyMinutes;
    const homePim = penalties.length ? pim(match.home.teamId) : homeBox.penaltyMinutes;
    if (awayPim != null && homePim != null) bars.push({ label: 'Jäähyminuutit', away: awayPim, home: homePim });
    if (match.events?.length) bars.push({ label: 'Ylivoimamaalit', away: pp(match.away.teamId), home: pp(match.home.teamId) });
  }
  if (!periods.length && !bars.length) return null;
  return (
    <View style={styles.card}>
      {periods.length ? (
        <View style={styles.periodTable}>
          <View style={styles.periodRow}>
            <Text style={[styles.periodTeam, styles.periodHead]}> </Text>
            {periods.map((period) => (
              <Text key={`h-${period.kind}-${period.period}`} style={[styles.periodCell, styles.periodHead]}>
                {periodShort(period.kind, period.period)}
              </Text>
            ))}
            <Text style={[styles.periodCell, styles.periodHead]}>Yht.</Text>
          </View>
          {(['away', 'home'] as const).map((side) => (
            <View key={side} style={styles.periodRow}>
              <Text style={styles.periodTeam} numberOfLines={1}>
                {teamLabel(side === 'away' ? match.awayTeam : match.homeTeam, side === 'away' ? 'Vieras' : 'Koti')}
              </Text>
              {periods.map((period) => (
                <Text key={`${side}-${period.kind}-${period.period}`} style={styles.periodCell}>
                  {period[side]}
                </Text>
              ))}
              <Text style={[styles.periodCell, styles.periodTotal]}>{match[side].score ?? 0}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {bars.map((bar) => (
        <CompareBar key={bar.label} {...bar} />
      ))}
    </View>
  );
}

function CompareBar({ label, away, home }: { label: string; away: number; home: number }) {
  const total = away + home;
  const awayShare = total ? away / total : 0.5;
  return (
    <View style={styles.compare}>
      <View style={styles.compareHead}>
        <Text style={styles.compareValue}>{away}</Text>
        <Text style={styles.compareLabel}>{label}</Text>
        <Text style={styles.compareValue}>{home}</Text>
      </View>
      <View style={styles.compareTrack}>
        <View style={[styles.compareAway, { flex: Math.max(awayShare, 0.02) }]} />
        <View style={[styles.compareHome, { flex: Math.max(1 - awayShare, 0.02) }]} />
      </View>
    </View>
  );
}

function Events({ match }: { match: Match }) {
  const events = match.events ?? [];
  const goals = events.filter((event) => event.type === 'goal');
  const penalties = events.filter((event) => event.type === 'penalty');
  const other = events.filter((event) => event.type === 'card' || event.type === 'substitution');
  const abbrevOf = (teamId: string) =>
    teamId === match.home.teamId ? teamLabel(match.homeTeam, 'Koti') : teamId === match.away.teamId ? teamLabel(match.awayTeam, 'Vieras') : '';
  if (match.status === 'scheduled') return <Text style={styles.empty}>Ottelu ei ole vielä alkanut.</Text>;
  return (
    <View style={styles.section}>
      <Text style={styles.heading}>Maalit</Text>
      {goals.length === 0 ? <Text style={styles.empty}>Ei maaleja.</Text> : null}
      <EventList events={goals} abbrevOf={abbrevOf} />
      <Text style={styles.heading}>Jäähyt</Text>
      {penalties.length === 0 ? <Text style={styles.empty}>Ei jäähyjä.</Text> : null}
      <EventList events={penalties} abbrevOf={abbrevOf} />
      {other.length ? <Text style={styles.heading}>Muut</Text> : null}
      <EventList events={other} abbrevOf={abbrevOf} />
    </View>
  );
}

function EventList({ events, abbrevOf }: { events: MatchEvent[]; abbrevOf: (teamId: string) => string }) {
  let lastPeriod = '';
  return (
    <View style={styles.eventList}>
      {events.map((event, index) => {
        const described = describeEvent(event);
        const period = 'period' in event ? periodTitle(event.periodKind ?? 'regulation', event.period) : '';
        const header = period && period !== lastPeriod ? period : '';
        lastPeriod = period || lastPeriod;
        return (
          <View key={`${event.type}-${index}`}>
            {header ? <Text style={styles.periodHeader}>{header}</Text> : null}
            <View style={styles.event}>
              <Text style={styles.eventTime}>{described.time}</Text>
              <Text style={styles.eventTeam}>{abbrevOf(event.teamId)}</Text>
              <View style={styles.eventBody}>
                <Text style={styles.eventTitle}>{described.title}</Text>
                {described.detail ? <Text style={styles.eventDetail}>{described.detail}</Text> : null}
              </View>
              {event.type === 'goal' ? <Text style={styles.eventScore}>{`${event.score[1]}–${event.score[0]}`}</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function useSorted<Row>(rows: Row[], columns: StatColumn<Row>[], initial: string) {
  const [sort, setSort] = useState<{ key: string; dir: SortDir }>({ key: initial, dir: 'desc' });
  const sorted = useMemo(() => {
    const column = columns.find((item) => item.key === sort.key);
    if (!column) return rows;
    return [...rows].sort((a, b) => {
      const av = column.value(a);
      const bv = column.value(b);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      return sort.dir === 'asc' ? av - bv : bv - av;
    });
  }, [columns, rows, sort]);
  const onSort = (key: string) => {
    const column = columns.find((item) => item.key === key);
    setSort((current) => (current.key === key ? { key, dir: current.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: column?.ascending ? 'asc' : 'desc' }));
  };
  return { sorted, sort, onSort };
}

function BoxScoreView({ match }: { match: Match }) {
  const [side, setSide] = useState<'away' | 'home'>('away');
  const box = match.boxscore;
  if (!box) return null;
  const team: BoxTeam = box[side];
  return (
    <View style={styles.section}>
      <View style={styles.segment}>
        {(['away', 'home'] as const).map((id) => {
          const info = id === 'away' ? match.awayTeam : match.homeTeam;
          return (
            <Pressable key={id} accessibilityRole="button" onPress={() => setSide(id)} style={[styles.segmentItem, side === id && styles.segmentOn]}>
              <Text style={[styles.segmentText, side === id && styles.segmentTextOn]} numberOfLines={1}>
                {info?.shortName || info?.name || (id === 'away' ? 'Vieras' : 'Koti')}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {box.partial ? <Text style={styles.note}>Liigan ottelukohtaisista tilastoista saatavilla vain kokoonpano, tehopisteet, +/- ja jäähyt.</Text> : null}
      <TeamBox key={side} team={team} leagueId={match.leagueId} national={Boolean(match.competition)} />
    </View>
  );
}

function TeamBox({ team, leagueId, national }: { team: BoxTeam; leagueId: string; national: boolean }) {
  const { width } = useContentWidth(640, 1100);
  const skaters = useSorted<BoxSkater>(team.skaters, BOX_SKATER_COLUMNS, 'points');
  const goalies = useSorted<BoxGoalie>(team.goalies, BOX_GOALIE_COLUMNS, 'toi');
  const open = (playerId: string) => (national ? undefined : () => router.push(playerPath(playerId.includes(':') ? playerId : `${leagueId}:${playerId}`)));
  return (
    <>
      <Text style={styles.heading}>Kenttäpelaajat</Text>
      <StatTable
        rows={skaters.sorted}
        columns={BOX_SKATER_COLUMNS}
        width={width}
        nameMin={130}
        sortKey={skaters.sort.key}
        sortDir={skaters.sort.dir}
        onSort={skaters.onSort}
        rowKey={(row) => row.playerId}
        onPressRow={national ? undefined : (row) => open(row.playerId)?.()}
        renderName={(row) => (
          <PlayerName name={row.name} nationality={row.nationality} sub={[row.number != null ? `#${row.number}` : '', row.group === 'defense' ? 'Puolustaja' : 'Hyökkääjä'].filter(Boolean).join(' · ')} />
        )}
      />
      {team.goalies.length ? (
        <>
          <Text style={styles.heading}>Maalivahdit</Text>
          <StatTable
            rows={goalies.sorted}
            columns={BOX_GOALIE_COLUMNS}
            width={width}
            nameMin={130}
            sortKey={goalies.sort.key}
            sortDir={goalies.sort.dir}
            onSort={goalies.onSort}
            rowKey={(row) => row.playerId}
            onPressRow={national ? undefined : (row) => open(row.playerId)?.()}
            renderName={(row) => <PlayerName name={row.name} nationality={row.nationality} sub={row.number != null ? `#${row.number}` : undefined} />}
          />
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  content: { paddingHorizontal: 16, paddingBottom: 48, gap: 12, width: '100%', alignSelf: 'center' },
  back: { alignSelf: 'flex-start', paddingVertical: 8 },
  backText: { color: theme.ice, fontSize: 16, fontWeight: '700' },
  card: { backgroundColor: theme.card, borderRadius: 16, borderWidth: 1, borderColor: theme.line, padding: 14, gap: 12 },
  competition: { color: theme.ice, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sideHead: { flex: 1, alignItems: 'center', gap: 8 },
  sideName: { color: theme.text, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  scoreMid: { alignItems: 'center', gap: 4, minWidth: 110 },
  bigScore: { color: theme.text, fontSize: 38, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -0.5 },
  state: { color: theme.muted, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  stateLive: { color: theme.live },
  venue: { color: theme.faint, fontSize: 13, textAlign: 'center' },
  periodTable: { gap: 6 },
  periodRow: { flexDirection: 'row', alignItems: 'center' },
  periodTeam: { flex: 1, color: theme.text, fontSize: 15, fontWeight: '700' },
  periodHead: { color: theme.faint, fontSize: 12, fontWeight: '800' },
  periodCell: { width: 40, textAlign: 'center', color: theme.muted, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  periodTotal: { color: theme.text, fontWeight: '800' },
  compare: { gap: 6 },
  compareHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  compareLabel: { color: theme.muted, fontSize: 13, fontWeight: '600' },
  compareValue: { color: theme.text, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'], minWidth: 28 },
  compareTrack: { flexDirection: 'row', height: 6, gap: 3 },
  compareAway: { backgroundColor: theme.ice, borderRadius: 3 },
  compareHome: { backgroundColor: theme.faint, borderRadius: 3 },
  segment: { flexDirection: 'row', backgroundColor: theme.pill, borderRadius: 12, padding: 3, gap: 3 },
  segmentItem: { flex: 1, minHeight: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segmentOn: { backgroundColor: theme.text },
  segmentText: { color: theme.muted, fontSize: 14, fontWeight: '700' },
  segmentTextOn: { color: theme.bg },
  section: { gap: 8 },
  heading: { color: theme.text, fontSize: 18, fontWeight: '800', marginTop: 8 },
  empty: { color: theme.muted, fontSize: 15 },
  note: { color: theme.muted, fontSize: 13, lineHeight: 19 },
  eventList: { gap: 0 },
  periodHeader: { color: theme.faint, fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', marginTop: 10, marginBottom: 2 },
  event: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.line },
  eventTime: { width: 46, color: theme.ice, fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  eventTeam: { width: 40, color: theme.muted, fontSize: 13, fontWeight: '800' },
  eventBody: { flex: 1, gap: 2 },
  eventTitle: { color: theme.text, fontSize: 15, fontWeight: '700' },
  eventDetail: { color: theme.muted, fontSize: 13, lineHeight: 19 },
  eventScore: { color: theme.text, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
