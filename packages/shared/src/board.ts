import type { LeagueId, Match, MatchStatus } from './types.js';
import { LEAGUES } from './types.js';
import { addCalendarDays, formatHelsinkiTime, helsinkiYmd } from './time.js';
import { clockLabel } from './present.js';
import { sortMatches } from './sort.js';

export type LeagueFilter = 'all' | 'liiga' | 'nhl';

export function defaultScheduleDate(now: Date = new Date()): string {
  return helsinkiYmd(now);
}

export function dateStripDays(selected: string, count = 7): string[] {
  const span = Math.max(1, count);
  const half = Math.floor(span / 2);
  return Array.from({ length: span }, (_, index) => addCalendarDays(selected, index - half));
}

export function filterMatchesByLeague(matches: Match[], league: LeagueFilter): Match[] {
  if (league === 'all') return matches;
  return matches.filter((match) => match.leagueId === league);
}

export function isLiveMatch(match: Match): boolean {
  return match.status === 'live' || match.status === 'intermission';
}

export function scheduleRefreshMs(selected: string, today: string, matches: Match[]): number | false {
  if (selected === today || matches.some(isLiveMatch)) return 15_000;
  return false;
}

export interface ScheduleSections {
  live: Match[];
  favorites: Match[];
  leagues: { leagueId: LeagueId; name: string; matches: Match[] }[];
}

function involvesFavorite(match: Match, ids: Set<string>): boolean {
  return ids.has(match.home.teamId) || ids.has(match.away.teamId);
}

export function scheduleSections(matches: Match[], favoriteIds: Iterable<string>, league: LeagueFilter): ScheduleSections {
  const filtered = sortMatches(filterMatchesByLeague(matches, league));
  const favorites = new Set(favoriteIds);
  const live = filtered.filter(isLiveMatch);
  const rest = filtered.filter((match) => !isLiveMatch(match));
  const pinned = rest.filter((match) => involvesFavorite(match, favorites));
  const pinnedIds = new Set(pinned.map((match) => match.id));
  const leagueIds: LeagueId[] = league === 'all' ? ['liiga', 'nhl'] : [league];
  return {
    live,
    favorites: pinned,
    leagues: leagueIds
      .map((leagueId) => ({
        leagueId,
        name: LEAGUES[leagueId].name,
        matches: rest.filter((match) => match.leagueId === leagueId && !pinnedIds.has(match.id)),
      }))
      .filter((group) => group.matches.length > 0),
  };
}

export interface MatchCardView {
  awayName: string;
  homeName: string;
  awayScore: string;
  homeScore: string;
  badge: string;
  clock: string;
  live: boolean;
  status: MatchStatus;
}

const BADGE: Record<MatchStatus, string> = {
  live: 'LIVE',
  intermission: 'Erätauko',
  finished: 'Päättynyt',
  scheduled: 'Alkaa',
  postponed: 'Siirretty',
  cancelled: 'Peruttu',
};

export function matchCardView(match: Match): MatchCardView {
  const live = isLiveMatch(match);
  const started = live || match.status === 'finished';
  let clock = clockLabel(match);
  if (match.status === 'live') {
    clock = match.clock ? clockLabel(match) : 'käynnissä';
  } else if (match.status === 'scheduled') {
    clock = formatHelsinkiTime(match.startUtc);
  }
  return {
    awayName: match.awayTeam?.name ?? 'Vieras',
    homeName: match.homeTeam?.name ?? 'Koti',
    awayScore: started && match.away.score != null ? String(match.away.score) : '',
    homeScore: started && match.home.score != null ? String(match.home.score) : '',
    badge: BADGE[match.status],
    clock,
    live,
    status: match.status,
  };
}
