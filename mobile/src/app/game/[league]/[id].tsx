import {
  clockLabel,
  describeEvent,
  LEAGUES,
  periodShort,
  periodTitle,
  type Match,
  type MatchEvent,
} from '@tulospalvelu/shared';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getMatch } from '../../../api';
import { theme, type as font } from '../../../theme';
import { LoadingBlock, StatusBlock, UpdatedLine } from '../../../ui/chrome';

function eventsOf(match: Match | undefined, type: MatchEvent['type']) {
  return (match?.events ?? []).filter((event) => event.type === type);
}

export default function GameScreen() {
  const params = useLocalSearchParams<{ league: string; id: string }>();
  const league = String(params.league || '');
  const key = decodeURIComponent(String(params.id || ''));
  const query = useQuery({
    queryKey: ['match', league, key],
    queryFn: () => getMatch(league, key),
    refetchInterval: (current) => {
      const status = current.state.data?.match.status;
      return status === 'live' || status === 'intermission' ? 15_000 : 60_000;
    },
  });
  const match = query.data?.match;
  const goals = eventsOf(match, 'goal');
  const penalties = eventsOf(match, 'penalty');
  const cards = eventsOf(match, 'card');
  const subs = eventsOf(match, 'substitution');

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
          <Text style={styles.backText}>Takaisin</Text>
        </Pressable>
        {query.isLoading ? <LoadingBlock label="Haetaan ottelua" /> : null}
        {query.isError ? (
          <StatusBlock title="Ottelua ei saatu auki" action="Yritä uudelleen" onAction={() => query.refetch()} />
        ) : null}
        {match ? (
          <>
            <Text style={styles.league}>{LEAGUES[match.leagueId]?.name ?? match.leagueId}</Text>
            <Text style={styles.state}>{clockLabel(match)}</Text>
            <View style={styles.scoreboard}>
              <ScoreSide name={match.awayTeam?.name ?? 'Vieras'} score={match.away.score} />
              <Text style={styles.dash}> </Text>
              <ScoreSide name={match.homeTeam?.name ?? 'Koti'} score={match.home.score} align="right" />
            </View>
            {match.periodScores && match.periodScores.length > 0 ? (
              <View style={styles.periodTable}>
                <View style={styles.periodNames}>
                  <Text style={styles.periodLabel}> </Text>
                  <Text style={styles.periodTeam} numberOfLines={1}>
                    {match.awayTeam?.abbrev || match.awayTeam?.shortName || 'Vieras'}
                  </Text>
                  <Text style={styles.periodTeam} numberOfLines={1}>
                    {match.homeTeam?.abbrev || match.homeTeam?.shortName || 'Koti'}
                  </Text>
                </View>
                {match.periodScores.map((period) => (
                  <View key={`${period.kind}-${period.period}`} style={styles.period}>
                    <Text style={styles.periodLabel}>{periodShort(period.kind, period.period)}</Text>
                    <Text style={styles.periodScore}>{period.away}</Text>
                    <Text style={styles.periodScore}>{period.home}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            {match.shots ? (
              <Text style={styles.shots}>
                Laukaukset {match.shots.away} - {match.shots.home}
              </Text>
            ) : null}
            {match.venue ? <Text style={styles.venue}>{match.venue}</Text> : null}
            <UpdatedLine fetchedAt={query.data?.fetchedAt} stale={query.data?.stale} />

            <Text style={styles.heading}>Maalit</Text>
            {goals.length === 0 ? <Text style={styles.empty}>Ei maaleja vielä.</Text> : null}
            {goals.map((event, index) => (
              <EventRow key={`g-${index}`} event={event} side={event.type === 'goal' && event.teamId === match.home.teamId ? 'home' : 'away'} />
            ))}

            <Text style={styles.heading}>Jäähyt</Text>
            {penalties.length === 0 ? <Text style={styles.empty}>Ei jäähyjä.</Text> : null}
            {penalties.map((event, index) => (
              <EventRow key={`p-${index}`} event={event} />
            ))}

            {cards.length + subs.length > 0 ? <Text style={styles.heading}>Kortit ja vaihdot</Text> : null}
            {[...cards, ...subs].map((event, index) => (
              <EventRow key={`f-${index}`} event={event} />
            ))}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function ScoreSide({ name, score, align = 'left' }: { name: string; score: number | null; align?: 'left' | 'right' }) {
  return (
    <View style={[styles.side, align === 'right' && styles.sideRight]}>
      <Text style={[styles.team, align === 'right' && styles.alignRight]} numberOfLines={2}>
        {name}
      </Text>
      <Text style={[font.title, styles.bigScore, align === 'right' && styles.alignRight]}>{score == null ? '' : score}</Text>
    </View>
  );
}

function EventRow({ event }: { event: MatchEvent; side?: 'home' | 'away' }) {
  const described = describeEvent(event);
  const period = 'period' in event ? periodTitle(event.periodKind ?? 'regulation', event.period) : '';
  return (
    <View style={styles.event}>
      <Text style={styles.eventTime}>
        {described.time}
        {period ? `  ${period}` : ''}
      </Text>
      <View style={styles.eventBody}>
        <Text style={styles.eventTitle}>{described.title}</Text>
        {described.detail ? <Text style={styles.eventDetail}>{described.detail}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  content: { paddingHorizontal: 16, paddingBottom: 40, gap: 10, width: '100%', maxWidth: 640, alignSelf: 'center' },
  back: { alignSelf: 'flex-start', paddingVertical: 8 },
  backText: { color: theme.ice, fontSize: 16, fontWeight: '700' },
  league: { color: theme.ice, fontSize: 14, fontWeight: '700' },
  state: { color: theme.live, fontSize: 16, fontWeight: '700' },
  scoreboard: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  side: { flex: 1, gap: 4 },
  sideRight: { alignItems: 'flex-end' },
  team: { color: theme.text, fontSize: 18, fontWeight: '700' },
  alignRight: { textAlign: 'right' },
  bigScore: { fontVariant: ['tabular-nums'] },
  dash: { width: 8 },
  periodTable: { flexDirection: 'row', gap: 8, marginTop: 4 },
  periodNames: { width: 72, justifyContent: 'flex-end' },
  periodTeam: { color: theme.muted, fontSize: 14, fontWeight: '700', lineHeight: 22 },
  period: {
    minWidth: 48,
    backgroundColor: theme.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.line,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  periodLabel: { color: theme.faint, fontSize: 14, fontWeight: '700' },
  periodScore: { color: theme.text, fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  shots: { color: theme.muted, fontSize: 15 },
  venue: { color: theme.faint, fontSize: 14 },
  heading: { color: theme.text, fontSize: 18, fontWeight: '700', marginTop: 12 },
  empty: { color: theme.muted, fontSize: 15 },
  event: { flexDirection: 'row', gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.line },
  eventTime: { width: 118, color: theme.ice, fontSize: 14, fontWeight: '700' },
  eventBody: { flex: 1, gap: 2 },
  eventTitle: { color: theme.text, fontSize: 16, fontWeight: '700' },
  eventDetail: { color: theme.muted, fontSize: 14, lineHeight: 20 },
});
