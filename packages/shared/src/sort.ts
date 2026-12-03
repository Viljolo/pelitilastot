import type { Match, MatchStatus } from './types.js';

const STATUS_RANK: Record<MatchStatus, number> = {
  live: 0,
  intermission: 1,
  scheduled: 2,
  postponed: 3,
  finished: 4,
  cancelled: 5,
};

export function sortMatches(matches: Match[]): Match[] {
  return [...matches].sort((a, b) => {
    const byStatus = STATUS_RANK[a.status] - STATUS_RANK[b.status];
    if (byStatus !== 0) return byStatus;
    const byStart = a.startUtc.localeCompare(b.startUtc);
    if (byStart !== 0) return byStart;
    return a.id.localeCompare(b.id);
  });
}

export function matchPath(id: string): string {
  const [league, ...rest] = id.split(':');
  return `/v1/matches/${league}/${encodeURIComponent(rest.join(':'))}`;
}
