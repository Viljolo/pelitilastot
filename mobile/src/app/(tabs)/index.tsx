import {
  defaultScheduleDate,
  formatFinnishDate,
  scheduleRefreshMs,
  scheduleSections,
  type LeagueFilter as LeagueFilterId,
  type Match,
} from '@tulospalvelu/shared';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getMatches } from '../../api';
import { useFavorites } from '../../favorites';
import { matchPath } from '../../links';
import { theme } from '../../theme';
import { DateSwitch, LeagueFilter, LoadingBlock, ScreenHeader, SectionLabel, StatusBlock, UpdatedLine, WarningLine } from '../../ui/chrome';
import { MatchCard } from '../../ui/MatchCard';

function openMatch(match: Match) {
  router.push(matchPath(match.id));
}

export default function MatchesScreen() {
  const today = defaultScheduleDate();
  const [date, setDate] = useState(today);
  const [league, setLeague] = useState<LeagueFilterId>('all');
  const favorites = useFavorites();
  const query = useQuery({
    queryKey: ['matches', date],
    queryFn: () => getMatches(date),
    refetchInterval: (current) => scheduleRefreshMs(date, today, current.state.data?.matches ?? []),
  });

  const sections = useMemo(
    () => scheduleSections(query.data?.matches ?? [], favorites.list, league),
    [favorites.list, league, query.data?.matches],
  );
  const empty = !query.isLoading && !query.isError && sections.live.length + sections.favorites.length + sections.leagues.length === 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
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
        <ScreenHeader title="Tulostaulu" action={date !== today ? 'Tänään' : undefined} onAction={date !== today ? () => setDate(today) : undefined} />
        <Text testID="selected-date" style={styles.date}>
          {formatFinnishDate(date)}
        </Text>
        <DateSwitch value={date} today={today} onChange={setDate} />
        <LeagueFilter value={league} onChange={setLeague} />
        <UpdatedLine fetchedAt={query.data?.fetchedAt} stale={query.data?.stale} />
        <WarningLine warnings={query.data?.warnings} />

        {query.isLoading ? <LoadingBlock /> : null}
        {query.isError ? (
          <StatusBlock
            title="Tuloksia ei saatu juuri nyt"
            body="Yhteys tulospalveluun katkesi. Yritä uudelleen."
            action="Yritä uudelleen"
            onAction={() => query.refetch()}
          />
        ) : null}
        {empty ? <StatusBlock title="Ei otteluita tänä päivänä" body="Valitse toinen päivä tai sarja." /> : null}

        {sections.live.length > 0 ? (
          <View testID="live-section" style={styles.group}>
            <Text style={styles.liveLabel}>Käynnissä</Text>
            {sections.live.map((match) => (
              <MatchCard
                key={`live-${match.id}`}
                match={match}
                favorite={favorites.has}
                onToggle={favorites.toggle}
                onPress={() => openMatch(match)}
              />
            ))}
          </View>
        ) : null}

        {sections.favorites.length > 0 ? (
          <View style={styles.group}>
            <SectionLabel>Suosikit</SectionLabel>
            {sections.favorites.map((match) => (
              <MatchCard
                key={`fav-${match.id}`}
                match={match}
                favorite={favorites.has}
                onToggle={favorites.toggle}
                onPress={() => openMatch(match)}
              />
            ))}
          </View>
        ) : null}

        {sections.leagues.map((group) => (
          <View key={group.leagueId} style={styles.group}>
            <SectionLabel>{group.name}</SectionLabel>
            {group.matches.map((match) => (
              <MatchCard
                key={match.id}
                match={match}
                favorite={favorites.has}
                onToggle={favorites.toggle}
                onPress={() => openMatch(match)}
              />
            ))}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 120, gap: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  date: { color: theme.muted, fontSize: 15, fontWeight: '600', marginTop: -8 },
  group: { gap: 8 },
  liveLabel: { color: theme.live, fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', marginTop: 4 },
});
