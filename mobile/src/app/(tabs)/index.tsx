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
import { matchPath, teamPath } from '../../links';
import { theme, type as font } from '../../theme';
import { DateSwitch, FilterChip, LeagueFilter, LoadingBlock, SectionLabel, StatusBlock, UpdatedLine, WarningLine } from '../../ui/chrome';
import { MatchCard } from '../../ui/MatchCard';

function openMatch(match: Match) {
  router.push(matchPath(match.id));
}

export default function MatchesScreen() {
  const today = defaultScheduleDate();
  const [date, setDate] = useState(today);
  const [league, setLeague] = useState<LeagueFilterId>('all');
  const [liveOnly, setLiveOnly] = useState(false);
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
  const visibleLive = liveOnly ? sections.live : sections.live;
  const showRest = !liveOnly;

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
        <Text style={font.title}>Tulostaulu</Text>
        <Text testID="selected-date" style={styles.date}>
          {formatFinnishDate(date)}
        </Text>
        <DateSwitch value={date} today={today} onChange={setDate} />
        <LeagueFilter value={league} onChange={setLeague} />
        <FilterChip on={liveOnly} onPress={() => setLiveOnly((value) => !value)} />
        <UpdatedLine fetchedAt={query.data?.fetchedAt} stale={query.data?.stale} />
        <WarningLine warnings={query.data?.warnings} />

        {query.isLoading ? <LoadingBlock /> : null}
        {query.isError ? (
          <StatusBlock
            title="Tuloksia ei saatu juuri nyt"
            body="Yhteys omaan tulospalveluun katkesi. Yritä uudelleen."
            action="Yritä uudelleen"
            onAction={() => query.refetch()}
          />
        ) : null}
        {!query.isLoading && !query.isError && visibleLive.length === 0 && (liveOnly || sections.leagues.length + sections.favorites.length === 0) ? (
          <StatusBlock
            title={liveOnly ? 'Ei live-otteluita' : 'Ei otteluita tänä päivänä'}
            body={liveOnly ? 'Ota suodatin pois, niin näet koko päivän.' : 'Valitse toinen päivä tai sarja.'}
          />
        ) : null}

        {visibleLive.length > 0 ? (
          <View testID="live-section" style={styles.group}>
            <Text style={styles.liveLabel}>Käynnissä</Text>
            {visibleLive.map((match) => (
              <MatchCard
                key={`live-${match.id}`}
                match={match}
                favorite={favorites.has}
                onToggle={favorites.toggle}
                onPress={() => openMatch(match)}
                onOpenTeam={(teamId) => router.push(teamPath(teamId))}
              />
            ))}
          </View>
        ) : null}

        {showRest && sections.favorites.length > 0 ? (
          <View style={styles.group}>
            <SectionLabel>Suosikit</SectionLabel>
            {sections.favorites.map((match) => (
              <MatchCard
                key={`fav-${match.id}`}
                match={match}
                favorite={favorites.has}
                onToggle={favorites.toggle}
                onPress={() => openMatch(match)}
                onOpenTeam={(teamId) => router.push(teamPath(teamId))}
              />
            ))}
          </View>
        ) : null}

        {showRest
          ? sections.leagues.map((group) => (
              <View key={group.leagueId} style={styles.group}>
                <SectionLabel>{group.name}</SectionLabel>
                {group.matches.map((match) => (
                  <MatchCard
                    key={match.id}
                    match={match}
                    favorite={favorites.has}
                    onToggle={favorites.toggle}
                    onPress={() => openMatch(match)}
                    onOpenTeam={(teamId) => router.push(teamPath(teamId))}
                  />
                ))}
              </View>
            ))
          : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  content: { paddingHorizontal: 16, paddingBottom: 120, gap: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  date: { color: theme.muted, fontSize: 16, marginTop: -4 },
  group: { gap: 10 },
  liveLabel: { color: theme.live, fontSize: 13, fontWeight: '800', letterSpacing: 1.1, textTransform: 'uppercase', marginTop: 8 },
});
