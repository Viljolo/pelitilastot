import { addCalendarDays, formatHelsinkiTime, helsinkiYmd, type Match, type Team } from '@tulospalvelu/shared';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getMatches, getTeams } from '../../api';
import { teamPath } from '../../links';
import { useFavorites } from '../../favorites';
import { theme, type as font } from '../../theme';
import { LoadingBlock, StatusBlock } from '../../ui/chrome';

function gamesFor(teamId: string, matches: Match[]) {
  return matches
    .filter((match) => match.home.teamId === teamId || match.away.teamId === teamId)
    .sort((a, b) => a.startUtc.localeCompare(b.startUtc));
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
        <Text style={font.title}>Suosikit</Text>
        <Text style={styles.lead}>Joukkueet pysyvät tässä laitteessa. Ei tiliä, ei pilveä.</Text>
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
                  <Text style={styles.resultName}>{team.name}</Text>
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
                  <Pressable accessibilityRole="button" onPress={() => router.push(teamPath(team.id))} style={styles.team}>
                    <Text style={styles.team}>{team.name}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => favorites.toggle(team.id)}>
                    <Text style={styles.remove}>Poista</Text>
                  </Pressable>
                </View>
                <Text style={styles.line}>
                  Seuraava: {next ? `${next.awayTeam?.shortName ?? next.awayTeam?.name} vastaan ${next.homeTeam?.shortName ?? next.homeTeam?.name}, ${formatHelsinkiTime(next.startUtc)}` : 'ei kolmen päivän sisällä'}
                </Text>
                <Text style={styles.line}>
                  Viimeisin: {last && last !== next ? `${last.away.score ?? ''}-${last.home.score ?? ''}, ${formatHelsinkiTime(last.startUtc)}` : 'ei kolmen päivän sisällä'}
                </Text>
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
  content: { paddingHorizontal: 16, paddingBottom: 120, gap: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  lead: { color: theme.muted, fontSize: 15, lineHeight: 22, marginTop: -4 },
  input: {
    backgroundColor: theme.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.line,
    color: theme.text,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  group: { gap: 8 },
  result: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.card,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  resultName: { color: theme.text, fontSize: 16, fontWeight: '700', flex: 1 },
  star: { color: theme.ice, fontSize: 14, fontWeight: '700' },
  starOn: { color: theme.gold, fontSize: 18 },
  card: { backgroundColor: theme.card, borderRadius: 16, borderWidth: 1, borderColor: theme.line, padding: 14, gap: 6 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  team: { color: theme.text, fontSize: 18, fontWeight: '700', flex: 1 },
  remove: { color: theme.muted, fontSize: 14, fontWeight: '700' },
  line: { color: theme.muted, fontSize: 14, lineHeight: 20 },
});
