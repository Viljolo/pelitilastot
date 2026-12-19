import { clockLabel, formatFinnishDate, helsinkiYmd, LEAGUES, matchCardView, type Match, type Team } from '@tulospalvelu/shared';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { logoUri } from '../api';
import { hit, theme, type } from '../theme';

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

export function TeamBadge({ team, size = 28 }: { team?: Team; size?: number }) {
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

function teamName(team?: Team): string {
  return team?.shortName || team?.name || 'Joukkue';
}

function statusText(match: Match, view: ReturnType<typeof matchCardView>): string {
  if (match.status === 'scheduled') return view.clock || clockLabel(match);
  if (match.status === 'live') return view.clock || clockLabel(match);
  if (match.status === 'intermission') return '';
  if (match.status === 'finished') {
    if (match.outcome === 'overtime') return 'JA';
    if (match.outcome === 'shootout') return 'VL';
    return '';
  }
  if (match.status === 'postponed' || match.status === 'cancelled') return '';
  return view.clock || clockLabel(match);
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
  const upcoming = match.status === 'scheduled' || match.status === 'postponed' || match.status === 'cancelled';
  return (
    <View style={[styles.card, view.live && styles.cardLive]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${match.awayTeam?.name ?? 'Vieras'} ${view.awayScore}, ${match.homeTeam?.name ?? 'Koti'} ${view.homeScore}. Avaa ottelu`}
        onPress={onPress}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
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
            {view.badge && match.status !== 'scheduled' && match.status !== 'live' ? (
              <Text testID="match-status" style={[styles.badge, view.live && styles.badgeLive]}>
                {view.badge}
              </Text>
            ) : match.status === 'live' ? (
              <Text testID="match-status" style={[styles.badge, styles.badgeLive]}>
                LIVE
              </Text>
            ) : match.status === 'scheduled' ? (
              <Text testID="match-status" style={styles.badgeHidden}>
                {view.badge}
              </Text>
            ) : null}
            {statusText(match, view) ? (
              <Text testID="match-clock" style={[styles.state, view.live && styles.stateLive, upcoming && styles.stateTime]}>
                {statusText(match, view)}
              </Text>
            ) : (
              <Text testID="match-clock" style={styles.badgeHidden}>
                {view.clock}
              </Text>
            )}
          </View>
        </View>
        <TeamRow team={match.awayTeam} score={view.awayScore} scoreId="match-score-away" winner={awayWon} dim={homeWon} />
        <TeamRow team={match.homeTeam} score={view.homeScore} scoreId="match-score-home" winner={homeWon} dim={awayWon} />
      </Pressable>
      <View style={styles.stars}>
        <View style={styles.starSpacer} />
        <StarButton
          team={match.awayTeam}
          favorite={match.awayTeam ? favorite(match.awayTeam.id) : false}
          onToggle={() => match.awayTeam && onToggle(match.awayTeam.id)}
        />
        <StarButton
          team={match.homeTeam}
          favorite={match.homeTeam ? favorite(match.homeTeam.id) : false}
          onToggle={() => match.homeTeam && onToggle(match.homeTeam.id)}
        />
      </View>
    </View>
  );
}

function TeamRow({
  team,
  score,
  scoreId,
  winner,
  dim,
}: {
  team?: Team;
  score: string;
  scoreId: string;
  winner: boolean;
  dim: boolean;
}) {
  return (
    <View style={styles.teamRow}>
      <TeamBadge team={team} />
      <Text style={[styles.teamName, dim && styles.dim, winner && styles.win]} numberOfLines={1}>
        {teamName(team)}
      </Text>
      <Text testID={scoreId} style={[type.score, dim && styles.dim]}>
        {score}
      </Text>
    </View>
  );
}

function StarButton({ team, favorite, onToggle }: { team?: Team; favorite: boolean; onToggle: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${favorite ? 'Poista suosikeista' : 'Lisää suosikkeihin'} ${team?.name ?? 'joukkue'}`}
      hitSlop={6}
      onPress={onToggle}
      testID="favorite-toggle"
      style={styles.star}
    >
      <Text style={[styles.starText, favorite && styles.starOn]}>{favorite ? '★' : '☆'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.line,
    paddingLeft: 12,
    paddingRight: 2,
    paddingTop: 10,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  main: { flex: 1, minWidth: 0, gap: 2 },
  stars: { width: hit, justifyContent: 'flex-end' },
  starSpacer: { height: 22 },
  cardLive: { backgroundColor: theme.cardLive, borderColor: '#5A2A24' },
  pressed: { opacity: 0.85 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4, paddingRight: 8 },
  league: { color: theme.ice, fontSize: 12, fontWeight: '700', flex: 1 },
  stateWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  badge: {
    color: theme.muted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  badgeLive: { color: theme.live },
  badgeHidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  state: { ...type.meta, color: theme.muted },
  stateLive: { color: theme.live },
  stateTime: { color: theme.text, fontVariant: ['tabular-nums'] },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: theme.live },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: hit },
  teamName: { ...type.body, flex: 1, minWidth: 0 },
  win: { fontWeight: '800' },
  dim: { color: theme.muted },
  crest: { backgroundColor: '#0C121A', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  badgeText: { color: theme.ice, fontSize: 10, fontWeight: '800' },
  star: { width: hit, height: hit, alignItems: 'center', justifyContent: 'center' },
  starText: { color: theme.faint, fontSize: 18 },
  starOn: { color: theme.gold },
});
