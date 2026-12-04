import {
  countryName,
  type BoxGoalie,
  type BoxScore,
  type BoxSkater,
  type BoxTeam,
  type GoalieStatRow,
  type Match,
  type RosterGroup,
  type SkaterStatRow,
  type StatsTable,
  type Tournament,
} from '@tulospalvelu/shared';
import { clockToSeconds, num, numOrNull, text } from '../util.js';

const STATS = 'https://api.nhle.com/stats/rest/en';
export const NHL_STATS_PAGE = 100;

/** NHL gameType codes that are not regular club games. */
const COMPETITIONS: Record<number, string> = {
  9: 'Olympialaiset',
  19: '4 Nations Face-Off',
};

export function nhlCompetitionOf(gameType: unknown): string | undefined {
  return COMPETITIONS[num(gameType, 2)];
}

export function isNationalTeamGame(gameType: unknown): boolean {
  return nhlCompetitionOf(gameType) != null;
}

/** Finnish name for a national team abbreviation (FIN -> Suomi). */
export function nationalTeamName(abbrev: string): string {
  const name = countryName(abbrev);
  return name === abbrev ? abbrev : name;
}

export function nhlStatsReportUrl(
  report: 'skater/summary' | 'skater/bios' | 'goalie/summary' | 'goalie/bios',
  seasonId: string,
  gameTypeId: number,
  start: number,
): string {
  const sort = encodeURIComponent(JSON.stringify([{ property: 'playerId', direction: 'ASC' }]));
  const exp = encodeURIComponent(`seasonId=${seasonId} and gameTypeId=${gameTypeId}`);
  return `${STATS}/${report}?isAggregate=false&isGame=false&sort=${sort}&start=${start}&limit=${NHL_STATS_PAGE}&cayenneExp=${exp}`;
}

export function statsPageRows(payload: unknown): { rows: Record<string, unknown>[]; total: number } {
  const root = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const rows = Array.isArray(root.data) ? (root.data as unknown[]).filter((row): row is Record<string, unknown> => Boolean(row && typeof row === 'object')) : [];
  return { rows, total: num(root.total, rows.length) };
}

function lastTeam(value: unknown): string {
  const parts = text(value)
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  return parts[parts.length - 1] ?? '';
}

function groupOf(position: string): 'forward' | 'defense' {
  return position === 'D' ? 'defense' : 'forward';
}

export function parseNhlStatsTable(input: {
  skaters: Record<string, unknown>[];
  skaterBios: Record<string, unknown>[];
  goalies: Record<string, unknown>[];
  goalieBios: Record<string, unknown>[];
  teamNames: Record<string, string>;
  seasonLabel: string;
}): StatsTable {
  const nation = new Map<string, string>();
  for (const bio of [...input.skaterBios, ...input.goalieBios]) {
    const id = String(bio.playerId ?? '');
    const code = text(bio.nationalityCode) || text(bio.birthCountryCode);
    if (id && code) nation.set(id, code);
  }
  const skaters: SkaterStatRow[] = input.skaters
    .filter((row) => row.playerId != null && text(row.positionCode) !== 'G')
    .map((row) => {
      const id = String(row.playerId);
      const abbrev = lastTeam(row.teamAbbrevs);
      const position = text(row.positionCode);
      return {
        playerId: `nhl:${id}`,
        name: text(row.skaterFullName) || text(row.lastName),
        teamId: abbrev ? `nhl:${abbrev}` : null,
        teamName: input.teamNames[abbrev] ?? abbrev,
        teamAbbrev: abbrev,
        group: groupOf(position),
        positionCode: position,
        nationality: nation.get(id) ?? null,
        gamesPlayed: num(row.gamesPlayed),
        goals: num(row.goals),
        assists: num(row.assists),
        points: num(row.points),
        plusMinus: numOrNull(row.plusMinus),
        penaltyMinutes: numOrNull(row.penaltyMinutes),
        shots: numOrNull(row.shots),
        shootingPct: numOrNull(row.shootingPct),
        powerPlayGoals: numOrNull(row.ppGoals),
        toiPerGame: numOrNull(row.timeOnIcePerGame),
        faceoffPct: position === 'C' || num(row.faceoffWinPct, 0) > 0 ? numOrNull(row.faceoffWinPct) : null,
        pointsPerGame: numOrNull(row.pointsPerGame),
      };
    });
  const goalies: GoalieStatRow[] = input.goalies
    .filter((row) => row.playerId != null)
    .map((row) => {
      const id = String(row.playerId);
      const abbrev = lastTeam(row.teamAbbrevs);
      return {
        playerId: `nhl:${id}`,
        name: text(row.goalieFullName) || text(row.lastName),
        teamId: abbrev ? `nhl:${abbrev}` : null,
        teamName: input.teamNames[abbrev] ?? abbrev,
        teamAbbrev: abbrev,
        nationality: nation.get(id) ?? null,
        gamesPlayed: num(row.gamesPlayed),
        wins: numOrNull(row.wins),
        losses: numOrNull(row.losses),
        otLosses: numOrNull(row.otLosses),
        savePct: numOrNull(row.savePct),
        goalsAgainstAverage: numOrNull(row.goalsAgainstAverage),
        shutouts: numOrNull(row.shutouts),
        saves: numOrNull(row.saves),
        shotsAgainst: numOrNull(row.shotsAgainst),
        goalsAgainst: numOrNull(row.goalsAgainst),
      };
    });
  return { scope: 'nhl', title: 'NHL', season: input.seasonLabel, skaters, goalies, note: null };
}

/* ---------- box score ---------- */

function boxSkater(raw: Record<string, unknown>, group: RosterGroup, nationality: string | null): BoxSkater {
  return {
    playerId: `nhl:${raw.playerId}`,
    name: text(raw.name),
    number: numOrNull(raw.sweaterNumber),
    group,
    nationality,
    goals: num(raw.goals),
    assists: num(raw.assists),
    points: num(raw.points, num(raw.goals) + num(raw.assists)),
    plusMinus: numOrNull(raw.plusMinus),
    penaltyMinutes: numOrNull(raw.pim),
    shots: numOrNull(raw.sog),
    toiSeconds: raw.toi != null ? clockToSeconds(raw.toi) : null,
  };
}

function boxGoalie(raw: Record<string, unknown>, nationality: string | null): BoxGoalie | null {
  const toi = raw.toi != null ? clockToSeconds(raw.toi) : null;
  const shots = numOrNull(raw.shotsAgainst);
  const against = numOrNull(raw.goalsAgainst);
  if (!toi && !shots) return null;
  return {
    playerId: `nhl:${raw.playerId}`,
    name: text(raw.name),
    number: numOrNull(raw.sweaterNumber),
    nationality,
    saves: numOrNull(raw.saves) ?? (shots != null && against != null ? shots - against : null),
    shotsAgainst: shots,
    goalsAgainst: against,
    savePct: shots ? numOrNull(raw.savePctg) : null,
    toiSeconds: toi,
  };
}

function boxTeam(side: unknown, teamId: string, nationality: string | null): BoxTeam {
  const record = side && typeof side === 'object' ? (side as Record<string, unknown>) : {};
  const list = (key: string) => (Array.isArray(record[key]) ? (record[key] as Record<string, unknown>[]) : []);
  return {
    teamId,
    skaters: [
      ...list('forwards').map((row) => boxSkater(row, 'forward', nationality)),
      ...list('defense').map((row) => boxSkater(row, 'defense', nationality)),
    ],
    goalies: list('goalies')
      .map((row) => boxGoalie(row, nationality))
      .filter((row): row is BoxGoalie => Boolean(row)),
  };
}

export function parseNhlBoxscore(payload: unknown, match: Pick<Match, 'home' | 'away'>, national = false): BoxScore | undefined {
  const root = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : undefined;
  const stats = root?.playerByGameStats as Record<string, unknown> | undefined;
  if (!stats) return undefined;
  const homeAbbrev = match.home.teamId.split(':')[1] ?? '';
  const awayAbbrev = match.away.teamId.split(':')[1] ?? '';
  const box: BoxScore = {
    home: boxTeam(stats.homeTeam, match.home.teamId, national ? homeAbbrev : null),
    away: boxTeam(stats.awayTeam, match.away.teamId, national ? awayAbbrev : null),
    partial: false,
  };
  if (!box.home.skaters.length && !box.away.skaters.length) return undefined;
  return box;
}

/* ---------- international tournaments carried by the NHL API ---------- */

export interface NhlTournament extends Tournament {
  gameType: number;
  seasonId: string;
}

export const NHL_TOURNAMENTS: NhlTournament[] = [
  {
    id: 'olympics-2026',
    name: 'Olympialaiset 2026 · Milano Cortina',
    shortName: 'OK 2026',
    start: '2026-02-11',
    end: '2026-02-22',
    gameType: 9,
    seasonId: '20252026',
    note: 'Miesten olympiaturnaus NHL:n julkisesta rajapinnasta. Tilastot lasketaan otteluiden pöytäkirjoista.',
  },
  {
    id: '4nations-2025',
    name: '4 Nations Face-Off 2025',
    shortName: '4 Nations',
    start: '2025-02-12',
    end: '2025-02-20',
    gameType: 19,
    seasonId: '20242025',
    note: 'Suomi, Ruotsi, Kanada ja USA. Tilastot lasketaan otteluiden pöytäkirjoista.',
  },
];

/** Sums per-game box scores into a tournament stats table. */
export function aggregateBoxscores(boxes: BoxScore[], tournament: Tournament, matches: Match[]): StatsTable {
  const skaters = new Map<string, SkaterStatRow & { toiTotal: number }>();
  const goalies = new Map<string, GoalieStatRow & { toiTotal: number }>();
  const teamName = (teamId: string) => {
    const abbrev = teamId.split(':')[1] ?? teamId;
    return nationalTeamName(abbrev);
  };
  boxes.forEach((box, index) => {
    const match = matches[index];
    for (const side of [box.home, box.away]) {
      const abbrev = side.teamId.split(':')[1] ?? '';
      for (const line of side.skaters) {
        const row = skaters.get(line.playerId) ?? {
          playerId: line.playerId,
          name: line.name,
          teamId: side.teamId,
          teamName: teamName(side.teamId),
          teamAbbrev: abbrev,
          group: line.group === 'defense' ? 'defense' : 'forward',
          positionCode: line.group === 'defense' ? 'D' : 'F',
          nationality: abbrev || null,
          gamesPlayed: 0,
          goals: 0,
          assists: 0,
          points: 0,
          plusMinus: 0,
          penaltyMinutes: 0,
          shots: 0,
          shootingPct: null,
          powerPlayGoals: null,
          toiPerGame: null,
          faceoffPct: null,
          pointsPerGame: null,
          toiTotal: 0,
        };
        if ((line.toiSeconds ?? 1) > 0) row.gamesPlayed += 1;
        row.goals += line.goals;
        row.assists += line.assists;
        row.points += line.points;
        row.plusMinus = (row.plusMinus ?? 0) + (line.plusMinus ?? 0);
        row.penaltyMinutes = (row.penaltyMinutes ?? 0) + (line.penaltyMinutes ?? 0);
        row.shots = (row.shots ?? 0) + (line.shots ?? 0);
        row.toiTotal += line.toiSeconds ?? 0;
        skaters.set(line.playerId, row);
      }
      const ownScore = match ? (side === box.home ? match.home.score : match.away.score) : null;
      const oppScore = match ? (side === box.home ? match.away.score : match.home.score) : null;
      const starter = [...side.goalies].sort((a, b) => (b.toiSeconds ?? 0) - (a.toiSeconds ?? 0))[0];
      for (const line of side.goalies) {
        const row = goalies.get(line.playerId) ?? {
          playerId: line.playerId,
          name: line.name,
          teamId: side.teamId,
          teamName: teamName(side.teamId),
          teamAbbrev: abbrev,
          nationality: abbrev || null,
          gamesPlayed: 0,
          wins: 0,
          losses: 0,
          otLosses: 0,
          savePct: null,
          goalsAgainstAverage: null,
          shutouts: 0,
          saves: 0,
          shotsAgainst: 0,
          goalsAgainst: 0,
          toiTotal: 0,
        };
        row.gamesPlayed += 1;
        row.saves = (row.saves ?? 0) + (line.saves ?? 0);
        row.shotsAgainst = (row.shotsAgainst ?? 0) + (line.shotsAgainst ?? 0);
        row.goalsAgainst = (row.goalsAgainst ?? 0) + (line.goalsAgainst ?? 0);
        row.toiTotal += line.toiSeconds ?? 0;
        if (starter === line && match?.status === 'finished' && ownScore != null && oppScore != null) {
          if (ownScore > oppScore) row.wins = (row.wins ?? 0) + 1;
          else if (match.outcome === 'overtime' || match.outcome === 'shootout') row.otLosses = (row.otLosses ?? 0) + 1;
          else row.losses = (row.losses ?? 0) + 1;
          if (oppScore === 0 && side.goalies.length === 1) row.shutouts = (row.shutouts ?? 0) + 1;
        }
        goalies.set(line.playerId, row);
      }
    }
  });
  const skaterRows = [...skaters.values()].map(({ toiTotal, ...row }) => ({
    ...row,
    toiPerGame: row.gamesPlayed && toiTotal ? toiTotal / row.gamesPlayed : null,
    shootingPct: row.shots ? row.goals / row.shots : null,
    pointsPerGame: row.gamesPlayed ? row.points / row.gamesPlayed : null,
  }));
  const goalieRows = [...goalies.values()].map(({ toiTotal, ...row }) => ({
    ...row,
    savePct: row.shotsAgainst ? (row.saves ?? 0) / row.shotsAgainst : null,
    goalsAgainstAverage: toiTotal ? ((row.goalsAgainst ?? 0) * 3600) / toiTotal : null,
  }));
  return {
    scope: `intl:${tournament.id}`,
    title: tournament.name,
    season: null,
    skaters: skaterRows,
    goalies: goalieRows,
    note: tournament.note,
  };
}
