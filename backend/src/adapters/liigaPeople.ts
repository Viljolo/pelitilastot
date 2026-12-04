import {
  LIIGA_GOALIE_LEADERS_NOTE,
  formatPlusMinus,
  seasonLabelFromSpan,
  type LeaderBoard,
  type LeaderEntry,
  type PlayerProfile,
  type PlayerSeasonLine,
  type RosterPlayer,
  type StatLine,
  type TeamSeasonSummary,
} from '@tulospalvelu/shared';
import { num, text } from '../util.js';
import { asRecord, finnishDecimal, skaterLine, statLineFor } from './people.js';

const LIIGA = 'https://liiga.fi/api/v2';

export function liigaPlayerUrl(id: string): string {
  return `${LIIGA}/players/info/${encodeURIComponent(id)}`;
}

export function liigaPlayerListUrl(season: number): string {
  return `${LIIGA}/players/info?tournament=runkosarja&fromSeason=${season}&toSeason=${season}`;
}

export function liigaSummedStatsUrl(season: number): string {
  return `${LIIGA}/players/stats/summed/${season}/${season}/runkosarja/true?dataType=basicStats`;
}

export function liigaTeamHistoryUrl(teamKey: string): string {
  return `${LIIGA}/teams/info?team=${encodeURIComponent(teamKey)}`;
}

function positionLabel(code: string): string {
  const value = code.toUpperCase();
  if (value === 'MV' || value === 'G' || value === 'GOALIE') return 'Maalivahti';
  if (value === 'P' || value === 'D' || value === 'DEFENSEMAN') return 'Puolustaja';
  return 'Hyökkääjä';
}

function isGoaliePosition(code: string): boolean {
  const value = code.toUpperCase();
  return value === 'MV' || value === 'G' || value === 'GOALIE';
}

function liigaStatRaw(row: Record<string, unknown>, goalie: boolean): Record<string, unknown> {
  return {
    gamesPlayed: row.playedGames ?? row.games,
    goals: row.goals,
    assists: row.assists,
    points: row.points,
    plusMinus: row.plusMinus,
    penaltyMinutes: row.penaltyMinutes,
    wins: row.gkWins ?? row.wins,
    losses: row.gkLosses ?? row.losses,
    otLosses: null,
    savePctg: goalie ? finnishDecimal(row.savePercentage) : null,
    goalsAgainstAverage: goalie ? finnishDecimal(row.goalsAgainstAverage) : null,
    shutouts: goalie ? finnishDecimal(row.shutOut) : null,
  };
}

export function parseLiigaPlayer(payload: unknown, playerId: string): { profile: PlayerProfile; headshotUpstream?: string } {
  const root = asRecord(payload);
  if (!root || !text(root.firstName) && !text(root.lastName)) throw new Error('Pelaajan tietoja ei saatu');
  const teams = asRecord(root.teams) ?? {};
  const seasonKeys = Object.keys(teams).sort((a, b) => Number(b) - Number(a));
  const current = asRecord(teams[seasonKeys[0] ?? '']);
  const position = text(current?.position);
  const goalie = isGoaliePosition(position);
  const historical = asRecord(root.historical) ?? {};
  const seasons: PlayerSeasonLine[] = [];
  const regularLines: StatLine[] = [];
  const teamList = asRecord(root.teamList) ?? {};
  for (const bucket of ['regular', 'playoffs'] as const) {
    const rows = Array.isArray(historical[bucket]) ? historical[bucket] : [];
    for (const item of rows) {
      const row = asRecord(item);
      if (!row) continue;
      if (num(row.playedGames ?? row.games) <= 0) continue;
      const stats = statLineFor(liigaStatRaw(row, goalie), goalie);
      if (!stats) continue;
      const slug = text(teamList[text(row.teamName)]) || text(asRecord(teams[String(num(row.season))])?.slug);
      if (bucket === 'regular') regularLines.push(stats);
      seasons.push({
        season: seasonLabelFromSpan(num(row.season)),
        league: bucket === 'playoffs' ? `${text(row.leagueName) || 'Liiga'}, pudotuspelit` : text(row.leagueName) || 'Liiga',
        teamName: text(row.teamName) || text(current?.teamName),
        teamId: slug ? `liiga:${slug}` : undefined,
        stats,
      });
    }
  }
  seasons.sort((a, b) => b.season.localeCompare(a.season) || Number(a.league.includes('pudotuspelit')) - Number(b.league.includes('pudotuspelit')));
  const currentSeason = seasons.find((item) => !item.league.includes('pudotuspelit')) ?? seasons[0] ?? null;
  const image = text(current?.imageUrl);
  const slug = text(current?.slug);
  return {
    headshotUpstream: image.startsWith('https://') ? image : undefined,
    profile: {
      id: `liiga:${playerId}`,
      leagueId: 'liiga',
      firstName: text(root.firstName),
      lastName: text(root.lastName),
      position: positionLabel(position),
      sweaterNumber: num(current?.jersey, 0) || null,
      shoots: text(root.handedness) || null,
      birthDate: text(root.dateOfBirth) || null,
      birthPlace: text(asRecord(root.birthLocality)?.name) || null,
      heightCm: num(root.height, 0) || null,
      weightKg: num(root.weight, 0) || null,
      teamId: slug ? `liiga:${slug}` : null,
      teamName: text(current?.teamName) || null,
      headshotUrl: image ? `/v1/player-photo/liiga/${playerId}` : null,
      season: currentSeason?.stats ?? null,
      career: goalie ? null : sumSkater(regularLines),
      seasons,
    },
  };
}

function sumSkater(lines: StatLine[]): StatLine | null {
  const skaters = lines.filter((line) => line.kind === 'skater');
  if (!skaters.length) return null;
  return skaters.reduce(
    (sum, line) => {
      if (line.kind !== 'skater') return sum;
      return {
        kind: 'skater' as const,
        gamesPlayed: sum.gamesPlayed + line.gamesPlayed,
        goals: sum.goals + line.goals,
        assists: sum.assists + line.assists,
        points: sum.points + line.points,
        plusMinus: sum.plusMinus == null || line.plusMinus == null ? sum.plusMinus ?? line.plusMinus : sum.plusMinus + line.plusMinus,
        penaltyMinutes:
          sum.penaltyMinutes == null || line.penaltyMinutes == null
            ? sum.penaltyMinutes ?? line.penaltyMinutes
            : sum.penaltyMinutes + line.penaltyMinutes,
      };
    },
    { kind: 'skater' as const, gamesPlayed: 0, goals: 0, assists: 0, points: 0, plusMinus: 0, penaltyMinutes: 0 },
  );
}

function leader(row: Record<string, unknown>, value: number, valueText: string): LeaderEntry {
  return {
    playerId: `liiga:${row.playerId}`,
    name: `${text(row.firstName)} ${text(row.lastName)}`.trim(),
    teamId: null,
    teamName: text(row.teamName),
    position: text(row.role) || null,
    value,
    valueText,
  };
}

export function parseLiigaLeaders(payload: unknown): LeaderBoard {
  const rows = (Array.isArray(payload) ? payload : [])
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => Boolean(item))
    .filter((item) => !item.goalkeeper && num(item.playedGames) > 0);
  const top = (pick: (row: Record<string, unknown>) => number, format: (value: number) => string) =>
    [...rows]
      .sort((a, b) => pick(b) - pick(a))
      .slice(0, 10)
      .map((row) => leader(row, pick(row), format(pick(row))));
  return {
    leagueId: 'liiga',
    skaters: [
      { id: 'points', label: 'Pisteet', rows: top((row) => num(row.points), String) },
      { id: 'goals', label: 'Maalit', rows: top((row) => num(row.goals), String) },
      { id: 'assists', label: 'Syötöt', rows: top((row) => num(row.assists), String) },
      { id: 'plusMinus', label: '+/-', rows: top((row) => num(row.plusMinus), formatPlusMinus) },
    ],
    goalies: [],
    goalieNote: LIIGA_GOALIE_LEADERS_NOTE,
  };
}

export function parseLiigaRoster(playersPayload: unknown, statsPayload: unknown, teamSlug: string): { players: RosterPlayer[]; photos: { id: string; url: string }[] } {
  const numeric = teamSlug.split(':')[0];
  const stats = new Map<string, Record<string, unknown>>();
  for (const item of Array.isArray(statsPayload) ? statsPayload : []) {
    const row = asRecord(item);
    if (!row || String(row.teamId) !== numeric) continue;
    stats.set(String(row.playerId), row);
  }
  const photos: { id: string; url: string }[] = [];
  const players: RosterPlayer[] = [];
  for (const item of Array.isArray(playersPayload) ? playersPayload : []) {
    const row = asRecord(item);
    if (!row || text(row.teamId) !== teamSlug) continue;
    const id = String(row.id);
    const role = text(row.role);
    const goalie = isGoaliePosition(role) || isGoaliePosition(text(row.roleCode));
    const group: RosterPlayer['group'] = goalie ? 'goalie' : role === 'DEFENSEMAN' || text(row.roleCode) === 'P' ? 'defense' : 'forward';
    const stat = stats.get(id);
    const picture = text(row.pictureUrl);
    if (picture.startsWith('https://')) photos.push({ id, url: picture });
    const raw = stat ? liigaStatRaw(stat, goalie || Boolean(stat.goalkeeper)) : undefined;
    players.push({
      id: `liiga:${id}`,
      name: `${text(row.firstName)} ${text(row.lastName)}`.trim(),
      sweaterNumber: num(row.jersey, 0) || null,
      position: positionLabel(goalie ? 'MV' : role),
      group,
      stats: raw ? statLineFor(raw, goalie || Boolean(stat?.goalkeeper)) ?? skaterLine(raw) : null,
    });
  }
  return { players, photos };
}

export function parseLiigaTeamSeasons(payload: unknown, teamSlug: string): TeamSeasonSummary[] {
  const numeric = Number(teamSlug.split(':')[0]);
  const rows = (Array.isArray(payload) ? payload : [])
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => Boolean(item))
    .filter((item) => num(item.teamId) === numeric)
    .sort((a, b) => num(b.season) - num(a.season));
  return rows.map((row) => ({
    season: seasonLabelFromSpan(num(row.season)),
    games: num(row.games),
    wins: num(row.wins),
    losses: num(row.losses),
    otLosses: null,
    points: num(row.points),
    goalsFor: num(row.goalsScored),
    goalsAgainst: num(row.goalsAgainst),
    rank: num(row.regularSeasonRank, 0) || null,
  }));
}
