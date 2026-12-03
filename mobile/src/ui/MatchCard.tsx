import { clockLabel, LEAGUES, matchCardView, type Match, type Team } from '@tulospalvelu/shared';
import { useEffect, useRef, useState } from 'react';
import { Image } from 'expo-image';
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

function Badge({ team }: { team?: Team }) {
  const letters = (team?.abbrev || team?.shortName || team?.name || '?').slice(0, 3).toUpperCase();
  const uri = logoUri(team?.logoUrl);
  const [failed, setFailed] = useState(false);
  return (
    <View style={styles.crest}>
      {uri && !failed ? (
        <Image source={{ uri }} style={styles.logo} contentFit="contain" onError={() => setFailed(true)} />
      ) : (
        <Text style={styles.badgeText}>{letters}</Text>
      )}
    </View>
  );
}

export function MatchCard({
  match,
  favorite,
  onToggle,
  onPress,
  onOpenTeam,
}: {
  match: Match;
  favorite: (teamId: string) => boolean;
  onToggle: (teamId: string) => void;
  onPress: () => void;
  onOpenTeam?: (teamId: string) => void;
}) {
  const view = matchCardView(match);
  const league = LEAGUES[match.leagueId]?.name ?? match.leagueId;
  return (
    <View style={[styles.card, view.live && styles.cardLive]} testID="match-card">
      <Pressable accessibilityRole="button" onPress={onPress}>
        <View style={styles.metaRow}>
          <Text style={styles.league}>
            {league}
            {match.simulated ? ' · simulaatio' : ''}
          </Text>
          <View style={styles.stateWrap}>
            {match.status === 'live' ? <LiveDot /> : null}
            <Text testID="match-status" style={[styles.badge, view.live && styles.badgeLive]}>
              {view.badge}
            </Text>
            <Text testID="match-clock" style={[styles.state, view.live && styles.stateLive]}>
              {view.clock || clockLabel(match)}
            </Text>
          </View>
        </View>
      </Pressable>
      <TeamRow
        team={match.awayTeam}
        score={view.awayScore}
        scoreId="match-score-away"
        favorite={match.awayTeam ? favorite(match.awayTeam.id) : false}
        onToggle={() => match.awayTeam && onToggle(match.awayTeam.id)}
        onOpen={() => (match.awayTeam && onOpenTeam ? onOpenTeam(match.awayTeam.id) : onPress())}
        onPress={onPress}
      />
      <TeamRow
        team={match.homeTeam}
        score={view.homeScore}
        scoreId="match-score-home"
        favorite={match.homeTeam ? favorite(match.homeTeam.id) : false}
        onToggle={() => match.homeTeam && onToggle(match.homeTeam.id)}
        onOpen={() => (match.homeTeam && onOpenTeam ? onOpenTeam(match.homeTeam.id) : onPress())}
        onPress={onPress}
      />
      {match.venue ? (
        <Pressable accessibilityRole="button" onPress={onPress}>
          <Text style={styles.venue}>{match.venue}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function TeamRow({
  team,
  score,
  scoreId,
  favorite,
  onToggle,
  onOpen,
  onPress,
}: {
  team?: Team;
  score: string;
  scoreId: string;
  favorite: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onPress: () => void;
}) {
  return (
    <View style={styles.teamRow}>
      <Pressable accessibilityRole="button" onPress={onOpen} style={styles.teamHit}>
        <Badge team={team} />
        <Text style={styles.teamName} numberOfLines={1}>
          {team?.name ?? 'Joukkue'}
        </Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onPress} style={styles.scoreHit}>
        <Text testID={scoreId} style={type.score}>
          {score}
        </Text>
      </Pressable>
      <StarButton name={team?.name} on={favorite} onPress={onToggle} />
    </View>
  );
}

function StarButton({ name, on, onPress }: { name?: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${on ? 'Poista suosikeista' : 'Lisää suosikkeihin'} ${name ?? 'joukkue'}`}
      hitSlop={8}
      onPress={onPress}
      testID="favorite-toggle"
      style={styles.star}
    >
      <Text style={[styles.starText, on && styles.starOn]}>{on ? '★' : '☆'}</Text>
    </Pressable>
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
    gap: 8,
  },
  cardLive: { backgroundColor: theme.cardLive, borderColor: '#5A2A24' },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  league: { color: theme.ice, fontSize: 14, fontWeight: '700', flex: 1 },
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
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 },
  teamHit: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  scoreHit: { minWidth: 36, alignItems: 'flex-end' },
  teamName: { ...type.body, flex: 1 },
  crest: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#0C121A',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  badgeText: { color: theme.ice, fontSize: 11, fontWeight: '800' },
  logo: { width: 26, height: 26 },
  star: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  starText: { color: theme.faint, fontSize: 20 },
  starOn: { color: theme.gold },
  venue: { color: theme.faint, fontSize: 14 },
});
