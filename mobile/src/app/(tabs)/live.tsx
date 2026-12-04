import { addCalendarDays, formatCountdown, formatHelsinkiTime, helsinkiYmd, type Match } from '@tulospalvelu/shared';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getLive, getMatches } from '../../api';
import { useFavorites } from '../../favorites';
import { theme, type as font } from '../../theme';
import { LoadingBlock, StatusBlock, UpdatedLine } from '../../ui/chrome';
import { MatchCard } from '../../ui/MatchCard';

function openMatch(match: Match) {
  const key = match.id.split(':').slice(1).join(':');
  router.push(`/game/${match.leagueId}/${encodeURIComponent(key)}`);
}

export default function LiveScreen() {
  const today = helsinkiYmd();
  const favorites = useFavorites();
  const [now, setNow] = useState(Date.now());
  const query = useQuery({
    queryKey: ['live', today],
    queryFn: () => getLive(today),
    refetchInterval: 15_000,
  });
  const tomorrow = useQuery({
    queryKey: ['matches', addCalendarDays(today, 1)],
    queryFn: () => getMatches(addCalendarDays(today, 1)),
    enabled: Boolean(query.data && query.data.matches.length === 0 && !query.data.next),
    refetchInterval: 60_000,
  });

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const next =
    query.data?.next ?? tomorrow.data?.matches.find((match) => match.status === 'scheduled' || match.status === 'live');

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => {
            void query.refetch();
          }} tintColor={theme.ice} />}
      >
        <Text style={font.title}>Live</Text>
        <Text style={styles.lead}>Käynnissä olevat ottelut. Lista päivittyy itse.</Text>
        <UpdatedLine fetchedAt={query.data?.fetchedAt} stale={query.data?.stale} />
        {query.isLoading ? <LoadingBlock label="Haetaan live-otteluita" /> : null}
        {query.isError ? (
          <StatusBlock
            title="Live-tilanne ei päivittynyt"
            body="Yritä hetken päästä uudelleen."
            action="Yritä uudelleen"
            onAction={() => query.refetch()}
          />
        ) : null}
        {query.data && query.data.matches.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Ei live-otteluita</Text>
            {next ? (
              <>
                <Text style={styles.emptyBody}>
                  Seuraava ottelu alkaa {formatCountdown(next.startUtc, now)}.
                </Text>
                <Text style={styles.nextTeams}>
                  {next.awayTeam?.name} vastaan {next.homeTeam?.name}
                </Text>
                <Text style={styles.nextTime}>{formatHelsinkiTime(next.startUtc)}</Text>
              </>
            ) : (
              <Text style={styles.emptyBody}>Seuraavaa ottelua ei ole näköpiirissä.</Text>
            )}
          </View>
        ) : null}
        <View style={styles.list}>
          {query.data?.matches.map((match) => (
            <MatchCard
              key={match.id}
              match={match}
              favorite={favorites.has}
              onToggle={favorites.toggle}
              onPress={() => openMatch(match)}
            />
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  content: { paddingHorizontal: 16, paddingBottom: 120, gap: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  lead: { color: theme.muted, fontSize: 15, marginTop: -4 },
  list: { gap: 10 },
  empty: {
    backgroundColor: theme.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.line,
    padding: 18,
    gap: 8,
  },
  emptyTitle: { color: theme.text, fontSize: 18, fontWeight: '700' },
  emptyBody: { color: theme.muted, fontSize: 15, lineHeight: 22 },
  nextTeams: { color: theme.text, fontSize: 16, fontWeight: '700' },
  nextTime: { color: theme.ice, fontSize: 15, fontWeight: '700' },
});
