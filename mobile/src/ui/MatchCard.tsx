import { clockLabel, formatFinnishDate, helsinkiYmd, LEAGUES, matchCardView, type Match, type Team } from '@tulospalvelu/shared';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { logoUri } from '../api';
import { theme, type } from '../theme';

function LiveDot() {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.3, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View style={[styles.dot, { opacity }]} />;
}

export function TeamBadge({ team, size = 30 }: { team?: Team; size?: number }) {
  const letters = (team?.abbrev || team?.shortName || team?.name || '?').slice(0, 3).toUpperCase();
  const uri = logoUri(team?.logoUrl);
  const [failed, setFailed] = useState(false);
  return (
    <View style={[styles.crest, { width: size, height: size, borderRadius: size / 2 }]}>
      {uri && !failed ? (
        <Image source={{ uri }} style={{ width: size - 6, height: size - 6 }} contentFit="contain" onError={() => setFailed(true)} />
      ) : (
        <Text style={styles.badgeText}>{letters}</Text>
      )}
    </View>
  );
}

/** The whole card opens the match. Only the star is a separate button. */
export function MatchCard({
  match,
  favorite,
  onToggle,
  onPress,
  showDate = false,
}: {
  match: Match;
  favorite: (teamId: string) => boolean;
  onToggle: (teamId: string) => void;
  onPress: () => void;
  showDate?: boolean;
}) {
  const view = matchCardView(match);
  const league = match.competition ?? LEAGUES[match.leagueId]?.name ?? match.leagueId;
  const final = match.status === 'finished';
  const homeWon = final && (match.home.score ?? 0) > (match.away.score ?? 0);
  const awayWon = final && (match.away.score ?? 0) > (match.home.score ?? 0);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${match.awayTeam?.name ?? 'Vieras'} ${view.awayScore} – ${match.homeTeam?.name ?? 'Koti'} ${view.homeScore}. Avaa ottelu`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, view.live && styles.cardLive, pressed && styles.pressed]}
      testID="match-card"
    >
      <View style={styles.metaRow}>
        <Text style={styles.league} numberOfLines={1}>
          {league}
          {showDate ? ` · ${formatFinnishDate(helsinkiYmd(new Date(match.startUtc)))}` : ''}
          {match.simulated ? ' · simulaatio' : ''}
        </Text>
        <View style={styles.stateWrap}>
          {match.status === 'live' ? <LiveDot /> : null}
          {view.badge ? (
            <Text testID="match-status" style={[styles.badge, view.live && styles.badgeLive]}>
              {view.badge}
            </Text>
          ) : null}
          <Text testID="match-clock" style={[styles.state, view.live && styles.stateLive]}>
            {view.clock || clockLabel(match)}
          </Text>
        </View>
      </View>
      <TeamRow
        team={match.awayTeam}
        score={view.awayScore}
        scoreId="match-score-away"
        winner={awayWon}
        dim={homeWon}
        favorite={match.awayTeam ? favorite(match.awayTeam.id) : false}
        onToggle={() => match.awayTeam && onToggle(match.awayTeam.id)}
      />
      <TeamRow
        team={match.homeTeam}
        score={view.homeScore}
        scoreId="match-score-home"
        winner={homeWon}
        dim={awayWon}
        favorite={match.homeTeam ? favorite(match.homeTeam.id) : false}
        onToggle={() => match.homeTeam && onToggle(match.homeTeam.id)}
      />
      {match.venue ? (
        <Text style={styles.venue} numberOfLines={1}>
          {match.venue}
        </Text>
      ) : null}
    </Pressable>
  );
}

function TeamRow({
  team,
  score,
  scoreId,
  winner,
  dim,
  favorite,
  onToggle,
}: {
  team?: Team;
  score: string;
  scoreId: string;
  winner: boolean;
  dim: boolean;
  favorite: boolean;
  onToggle: () => void;
}) {
  return (
    <View style={styles.teamRow}>
      <TeamBadge team={team} />
      <Text style={[styles.teamName, dim && styles.dim, winner && styles.win]} numberOfLines={1}>
        {team?.name ?? 'Joukkue'}
      </Text>
      <Text testID={scoreId} style={[type.score, dim && styles.dim]}>
        {score}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${favorite ? 'Poista suosikeista' : 'Lisää suosikkeihin'} ${team?.name ?? 'joukkue'}`}
        hitSlop={10}
        onPress={onToggle}
        testID="favorite-toggle"
        style={styles.star}
      >
        <Text style={[styles.starText, favorite && styles.starOn]}>{favorite ? '★' : '☆'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.line,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 6,
  },
  cardLive: { backgroundColor: theme.cardLive, borderColor: '#5A2A24' },
  pressed: { opacity: 0.85 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 2 },
  league: { color: theme.ice, fontSize: 13, fontWeight: '700', flex: 1 },
  stateWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badge: {
    color: theme.muted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  badgeLive: { color: theme.live, borderColor: theme.live },
  state: { ...type.meta, color: theme.muted },
  stateLive: { color: theme.live },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.live },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  teamName: { ...type.body, flex: 1 },
  win: { fontWeight: '800' },
  dim: { color: theme.muted },
  crest: { backgroundColor: '#0C121A', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  badgeText: { color: theme.ice, fontSize: 10, fontWeight: '800' },
  star: { width: 28, height: 32, alignItems: 'center', justifyContent: 'center' },
  starText: { color: theme.faint, fontSize: 19 },
  starOn: { color: theme.gold },
  venue: { color: theme.faint, fontSize: 13, marginTop: 2 },
});
