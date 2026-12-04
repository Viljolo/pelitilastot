import { type PlayerProfile, type PlayerSeasonLine } from '@tulospalvelu/shared';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getPlayer, photoUri } from '../../../api';
import { teamPath } from '../../../links';
import { theme, type as font } from '../../../theme';
import { LoadingBlock, StatusBlock } from '../../../ui/chrome';
import { StatGrid } from '../../../ui/stats';

export default function PlayerScreen() {
  const params = useLocalSearchParams<{ league: string; id: string }>();
  const league = String(params.league || '');
  const id = decodeURIComponent(String(params.id || ''));
  const query = useQuery({
    queryKey: ['player', league, id],
    queryFn: () => getPlayer(league, id),
  });
  const player = query.data?.player;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
          <Text style={styles.backText}>Takaisin</Text>
        </Pressable>
        {query.isLoading ? <LoadingBlock label="Haetaan pelaajaa" /> : null}
        {query.isError ? <StatusBlock title="Pelaajaa ei saatu auki" action="Yritä uudelleen" onAction={() => query.refetch()} /> : null}
        {player ? <PlayerBody player={player} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function PlayerBody({ player }: { player: PlayerProfile }) {
  const photo = photoUri(player.headshotUrl);
  return (
    <>
      <View style={styles.head}>
        {photo ? <Image source={{ uri: photo }} style={styles.photo} /> : <View style={styles.photo} />}
        <View style={styles.headText}>
          <Text style={font.title}>
            {player.firstName} {player.lastName}
          </Text>
          <Text style={styles.meta}>
            {player.position}
            {player.sweaterNumber ? ` · #${player.sweaterNumber}` : ''}
          </Text>
          {player.teamId && player.teamName ? (
            <Pressable accessibilityRole="button" onPress={() => router.push(teamPath(player.teamId!))}>
              <Text style={styles.team}>{player.teamName}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <Text style={styles.heading}>Kuluva kausi</Text>
      {player.season ? <StatGrid line={player.season} /> : <Text style={styles.empty}>Kauden tilastoja ei ole tässä tietolähteessä.</Text>}
      {player.career ? (
        <>
          <Text style={styles.heading}>Ura</Text>
          <StatGrid line={player.career} />
        </>
      ) : null}
      <Text style={styles.heading}>Seurat ja kaudet</Text>
      {player.seasons.length === 0 ? <Text style={styles.empty}>Aiempia seuroja ei saatu tästä tietolähteestä.</Text> : null}
      {player.seasons.map((season) => (
        <SeasonRow key={`${season.season}-${season.league}-${season.teamName}`} season={season} />
      ))}
    </>
  );
}

function SeasonRow({ season }: { season: PlayerSeasonLine }) {
  const line = season.stats;
  const summary =
    line.kind === 'goalie'
      ? `${line.gamesPlayed} ottelua`
      : `${line.gamesPlayed} ottelua, ${line.goals}+${line.assists}=${line.points}`;
  return (
    <View style={styles.season}>
      <Text style={styles.seasonTitle}>
        {season.season} · {season.teamName}
      </Text>
      <Text style={styles.meta}>
        {season.league} · {summary}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  content: { paddingHorizontal: 16, paddingBottom: 48, gap: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  back: { alignSelf: 'flex-start', paddingVertical: 8 },
  backText: { color: theme.ice, fontSize: 16, fontWeight: '700' },
  head: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  headText: { flex: 1, gap: 4 },
  photo: { width: 72, height: 72, borderRadius: 36, backgroundColor: theme.card },
  meta: { color: theme.muted, fontSize: 15 },
  team: { color: theme.ice, fontSize: 16, fontWeight: '700' },
  heading: { color: theme.text, fontSize: 18, fontWeight: '800', marginTop: 8 },
  empty: { color: theme.muted, fontSize: 15, lineHeight: 22 },
  season: { backgroundColor: theme.card, borderRadius: 12, borderWidth: 1, borderColor: theme.line, padding: 12, gap: 4 },
  seasonTitle: { color: theme.text, fontSize: 16, fontWeight: '700' },
});
