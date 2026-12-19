import { addCalendarDays, formatHelsinkiTime, helsinkiYmd, type Match, type Team } from '@tulospalvelu/shared';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getMatches, getTeams } from '../../api';
import { matchPath, teamPath } from '../../links';
import { useFavorites } from '../../favorites';
import { hit, theme } from '../../theme';
import { LoadingBlock, ScreenHeader, StatusBlock } from '../../ui/chrome';
import { TeamBadge } from '../../ui/MatchCard';

function gamesFor(teamId: string, matches: Match[]) {
  return matches
    .filter((match) => match.home.teamId === teamId || match.away.teamId === teamId)
    .sort((a, b) => a.startUtc.localeCompare(b.startUtc));
}

function opponentName(match: Match, teamId: string): string {
  const opponent = match.home.teamId === teamId ? match.awayTeam : match.homeTeam;
  return opponent?.shortName || opponent?.name || 'Vastustaja';
}

function scoreLine(match: Match, teamId: string): string {
  const home = match.home.teamId === teamId;
  const own = home ? match.home.score : match.away.score;
  const opp = home ? match.away.score : match.home.score;
  if (own == null || opp == null) return formatHelsinkiTime(match.startUtc);
  return `${own}–${opp}`;
}

export default function FavoritesScreen() {
  const favorites = useFavorites();
  const [search, setSearch] = useState('');
  const today = helsinkiYmd();
  const dates = [addCalendarDays(today, -1), today, addCalendarDays(today, 1)];
  const teamsQuery = useQuery({ queryKey: ['teams'], queryFn: getTeams, staleTime: 15 * 60_000 });
  const dayQueries = [
    useQuery({ queryKey: ['matches', dates[0]], queryFn: () => getMatches(dates[0]!), refetchInterval: 20_000 }),
    useQuery({ queryKey: ['matches', dates[1]], queryFn: () => getMatches(dates[1]!), refetchInterval: 20_000 }),
    useQuery({ queryKey: ['matches', dates[2]], queryFn: () => getMatches(dates[2]!), refetchInterval: 20_000 }),
  ];
  const matches = dayQueries.flatMap((query) => query.data?.matches ?? []);
  const teams = teamsQuery.data?.teams ?? [];
  const byId = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);
  const favoriteTeams = favorites.list.map((id) => byId.get(id)).filter((team): team is Team => Boolean(team));
  const queryText = search.trim().toLocaleLowerCase('fi');
  const results = queryText
    ? teams.filter((team) => team.name.toLocaleLowerCase('fi').includes(queryText)).slice(0, 12)
    : [];

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ScreenHeader title="Suosikit" />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Hae joukkue"
          placeholderTextColor={theme.faint}
          style={styles.input}
          autoCorrect={false}
          accessibilityLabel="Hae joukkue"
        />
        {teamsQuery.isLoading ? <LoadingBlock label="Haetaan joukkueita" /> : null}
        {teamsQuery.isError ? (
          <StatusBlock title="Joukkuelistaa ei saatu" action="Yritä uudelleen" onAction={() => teamsQuery.refetch()} />
        ) : null}
        {results.length > 0 ? (
          <View style={styles.group}>
            {results.map((team) => {
              const on = favorites.has(team.id);
              return (
                <Pressable key={team.id} onPress={() => favorites.toggle(team.id)} style={styles.result}>
                  <TeamBadge team={team} size={28} />
                  <Text style={styles.resultName} numberOfLines={1}>
                    {team.shortName || team.name}
                  </Text>
                  <Text style={[styles.star, on && styles.starOn]}>{on ? '★' : 'Lisää'}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        {favorites.list.length === 0 && !queryText ? (
          <StatusBlock title="Ei suosikkeja vielä" body="Merkitse joukkue tähdellä otteluista tai hae se tästä." />
        ) : null}
        <View testID="favorite-list" style={styles.group}>
          {favoriteTeams.map((team) => {
            const related = gamesFor(team.id, matches);
            const nowIso = new Date().toISOString();
            const last = [...related].reverse().find((match) => match.startUtc <= nowIso || match.status === 'finished');
            const next = related.find((match) => match.status === 'scheduled' || match.status === 'live' || match.startUtc > nowIso);
            return (
              <View key={team.id} style={styles.card}>
                <View style={styles.cardHead}>
                  <Pressable accessibilityRole="button" onPress={() => router.push(teamPath(team.id))} style={styles.teamBtn}>
                    <TeamBadge team={team} size={32} />
                    <Text style={styles.team} numberOfLines={1}>
                      {team.shortName || team.name}
                    </Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => favorites.toggle(team.id)} style={styles.removeBtn}>
                    <Text style={styles.remove}>Poista</Text>
                  </Pressable>
                </View>
                {next ? (
                  <Pressable accessibilityRole="button" onPress={() => router.push(matchPath(next.id))} style={styles.game}>
                    <Text style={styles.gameLabel}>Seuraava</Text>
                    <Text style={styles.gameBody} numberOfLines={1}>
                      {opponentName(next, team.id)} · {next.status === 'live' ? 'käynnissä' : formatHelsinkiTime(next.startUtc)}
                    </Text>
                  </Pressable>
                ) : (
                  <Text style={styles.line}>Ei ottelua kolmen päivän sisällä</Text>
                )}
                {last && last !== next ? (
                  <Pressable accessibilityRole="button" onPress={() => router.push(matchPath(last.id))} style={styles.game}>
                    <Text style={styles.gameLabel}>Viimeisin</Text>
                    <Text style={styles.gameBody} numberOfLines={1}>
                      {opponentName(last, team.id)} · {scoreLine(last, team.id)}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 120, gap: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  input: {
    minHeight: hit,
    backgroundColor: theme.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.line,
    color: theme.text,
    fontSize: 16,
    paddingHorizontal: 14,
  },
  group: { gap: 8 },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: hit,
    backgroundColor: theme.card,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  resultName: { color: theme.text, fontSize: 16, fontWeight: '700', flex: 1 },
  star: { color: theme.ice, fontSize: 14, fontWeight: '700' },
  starOn: { color: theme.gold, fontSize: 18 },
  card: { backgroundColor: theme.card, borderRadius: 14, borderWidth: 1, borderColor: theme.line, padding: 12, gap: 8 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  teamBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minHeight: hit, minWidth: 0 },
  team: { color: theme.text, fontSize: 17, fontWeight: '700', flex: 1 },
  removeBtn: { minHeight: hit, justifyContent: 'center', paddingHorizontal: 4 },
  remove: { color: theme.muted, fontSize: 14, fontWeight: '700' },
  game: { minHeight: 40, justifyContent: 'center', gap: 2 },
  gameLabel: { color: theme.faint, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  gameBody: { color: theme.text, fontSize: 15, fontWeight: '600' },
  line: { color: theme.muted, fontSize: 14, lineHeight: 20 },
});
