import { qualifiedGoalies, type BoxGoalie, type BoxScore, type BoxSkater, type BoxTeam, type GoalieLine, type GoalieStatRow, type LeaderGroup, type Match, type RosterGroup, type SkaterStatRow, type StatsTable, type Team } from '@tulospalvelu/shared';
import { num, numOrNull, text } from '../util.js';
import { asRecord, finnishDecimal } from './people.js';

const LIIGA = 'https://liiga.fi/api/v2';

export function liigaGoalStatsUrl(season: number): string {
  return `${LIIGA}/players/stats/summed/${season}/${season}/runkosarja/true?dataType=goalStats`;
}

function records(payload: unknown): Record<string, unknown>[] {
  return (Array.isArray(payload) ? payload : []).map((item) => asRecord(item)).filter((item): item is Record<string, unknown> => Boolean(item));
}

function teamLookup(teams: Team[]): Map<string, Team> {
  const map = new Map<string, Team>();
  for (const team of teams) {
    const numeric = team.id.split(':')[1];
    if (numeric) map.set(numeric, team);
  }
  return map;
}

function liigaGroup(role: string, roleCode: string): RosterGroup {
  const r = role.toUpperCase();
  const c = roleCode.toUpperCase();
  if (r === 'GOALIE' || r === 'GOALKEEPER' || c === 'MV') return 'goalie';
  if (r.includes('DEFENSEMAN') || c === 'P' || c === 'VP' || c === 'OP' || c.endsWith(' P')) return 'defense';
  return 'forward';
}

/** Skater stats from the summed basicStats list (one row per player and team). */
export function parseLiigaSkaterRows(payload: unknown, teams: Team[]): SkaterStatRow[] {
  const byNumeric = teamLookup(teams);
  return records(payload)
    .filter((row) => !row.goalkeeper && row.playerId != null && num(row.playedGames) > 0)
    .map((row) => {
      const team = byNumeric.get(String(row.teamId));
      const role = text(row.role);
      const group = liigaGroup('', role) === 'defense' ? 'defense' : 'forward';
      const games = num(row.playedGames);
      const shots = numOrNull(row.shots);
      const goals = num(row.goals);
      const toi = numOrNull(row.timeOnIce);
      return {
        playerId: `liiga:${row.playerId}`,
        name: `${text(row.firstName)} ${text(row.lastName)}`.trim(),
        teamId: team?.id ?? null,
        teamName: text(row.teamName) || team?.name || '',
        teamAbbrev: text(row.teamShortName),
        group,
        positionCode: role,
        nationality: text(row.nationality) || null,
        gamesPlayed: games,
        goals,
        assists: num(row.assists),
        points: num(row.points),
        plusMinus: numOrNull(row.plusMinus),
        penaltyMinutes: numOrNull(row.penaltyMinutes),
        shots,
        shootingPct: shots ? goals / shots : null,
        powerPlayGoals: numOrNull(row.powerplayGoals),
        toiPerGame: toi != null && games > 0 ? toi / games : null,
        faceoffPct: null,
        pointsPerGame: games > 0 ? num(row.points) / games : null,
      };
    });
}

/** Goalies who have played, from the goalStats list (has goalkeeper flag + team). */
export function liigaGoaliesFromList(payload: unknown): Record<string, unknown>[] {
  return records(payload).filter((row) => row.goalkeeper === true && num(row.playedGames) > 0);
}

/** One goalie's season line from players/info/{id} (historical.regular). */
export function parseLiigaGoalieRow(listRow: Record<string, unknown>, infoPayload: unknown, season: number, teams: Team[]): GoalieStatRow {
  const byNumeric = teamLookup(teams);
  const team = byNumeric.get(String(listRow.teamId));
  const historical = asRecord(asRecord(infoPayload)?.historical);
  const regular = records(historical?.regular).filter((row) => num(row.season) === season);
  const teamName = text(listRow.teamName);
  const line = regular.find((row) => text(row.teamName) === teamName) ?? regular[0];
  const saves = numOrNull(line?.saves);
  const against = numOrNull(line?.goalsAgainst);
  return {
    playerId: `liiga:${listRow.playerId}`,
    name: `${text(listRow.firstName)} ${text(listRow.lastName)}`.trim(),
    teamId: team?.id ?? null,
    teamName: teamName || team?.name || '',
    teamAbbrev: text(listRow.teamShortName),
    nationality: text(listRow.nationality) || text(asRecord(asRecord(infoPayload)?.nationality)?.code) || null,
    gamesPlayed: num(line?.playedGames, num(listRow.playedGames)),
    wins: line ? numOrNull(line.gkWins) : null,
    losses: line ? numOrNull(line.gkLosses) : null,
    otLosses: null,
    savePct: line ? normalizePct(finnishDecimal(line.savePercentage)) : null,
    goalsAgainstAverage: line ? finnishDecimal(line.goalsAgainstAverage) : null,
    shutouts: line ? finnishDecimal(line.shutOut) : null,
    saves,
    shotsAgainst: saves != null && against != null ? saves + against : null,
    goalsAgainst: against,
  };
}

function normalizePct(value: number | null): number | null {
  if (value == null) return null;
  return value > 1 ? value / 100 : value;
}

export function liigaStatsTable(skaters: SkaterStatRow[], goalies: GoalieStatRow[], seasonLabel: string): StatsTable {
  return {
    scope: 'liiga',
    title: 'Liiga',
    season: seasonLabel,
    skaters,
    goalies,
    note: goalies.length ? null : 'Maalivahtien tilastoja ei saatu juuri nyt.',
  };
}

/* ---------- box score from game detail (lineups + events) ---------- */

function jerseys(value: unknown): number[] {
  return text(value)
    .split(/\s+/)
    .map((part) => Number(part))
    .filter((part) => Number.isFinite(part) && part > 0);
}

export function parseLiigaBoxscore(payload: unknown, match: Pick<Match, 'home' | 'away' | 'status'>): BoxScore | undefined {
  const root = asRecord(payload);
  const game = asRecord(root?.game) ?? root;
  if (!game) return undefined;
  const build = (players: unknown, side: Record<string, unknown> | undefined, other: Record<string, unknown> | undefined, teamId: string): BoxTeam => {
    const skaters = new Map<number, BoxSkater>();
    const goalies: BoxGoalie[] = [];
    const byJersey = new Map<number, BoxSkater>();
    for (const row of records(players)) {
      if (row.id == null || row.removed === true) continue;
      const group = liigaGroup(text(row.role), text(row.roleCode));
      const name = `${text(row.firstName)} ${text(row.lastName)}`.trim();
      const number = numOrNull(row.jersey);
      const nationality = text(row.nationality) || null;
      if (group === 'goalie') {
        goalies.push({ playerId: `liiga:${row.id}`, name, number, nationality, saves: null, shotsAgainst: null, goalsAgainst: null, savePct: null, toiSeconds: null });
        continue;
      }
      const line: BoxSkater = {
        playerId: `liiga:${row.id}`,
        name,
        number,
        group,
        nationality,
        goals: 0,
        assists: 0,
        points: 0,
        plusMinus: 0,
        penaltyMinutes: 0,
        shots: null,
        toiSeconds: null,
      };
      skaters.set(num(row.id), line);
      if (number != null) byJersey.set(number, line);
    }
    for (const goal of records(side?.goalEvents)) {
      const types = Array.isArray(goal.goalTypes) ? goal.goalTypes.map(String) : [];
      // Shootout goals (VL) are not player goals.
      if (types.some((type) => type === 'VL' || type === 'VT' || type === 'VT0') || num(goal.period) >= 5) continue;
      const scorer = skaters.get(num(goal.scorerPlayerId, NaN));
      if (scorer) {
        scorer.goals += 1;
        scorer.points += 1;
      }
      for (const id of Array.isArray(goal.assistantPlayerIds) ? goal.assistantPlayerIds : []) {
        const assistant = skaters.get(num(id, NaN));
        if (assistant) {
          assistant.assists += 1;
          assistant.points += 1;
        }
      }
      for (const jersey of jerseys(goal.plusPlayerIds)) {
        const line = byJersey.get(jersey);
        if (line) line.plusMinus = (line.plusMinus ?? 0) + 1;
      }
    }
    for (const goal of records(other?.goalEvents)) {
      for (const jersey of jerseys(goal.minusPlayerIds)) {
        const line = byJersey.get(jersey);
        if (line) line.plusMinus = (line.plusMinus ?? 0) - 1;
      }
    }
    for (const penalty of records(side?.penaltyEvents)) {
      const line = skaters.get(num(penalty.playerId, NaN));
      if (line) line.penaltyMinutes = (line.penaltyMinutes ?? 0) + num(penalty.penaltyMinutes);
    }
    return { teamId, skaters: [...skaters.values()], goalies };
  };
  const homeSide = asRecord(game.homeTeam);
  const awaySide = asRecord(game.awayTeam);
  const home = build(root?.homeTeamPlayers, homeSide, awaySide, match.home.teamId);
  const away = build(root?.awayTeamPlayers, awaySide, homeSide, match.away.teamId);
  if (!home.skaters.length && !away.skaters.length) return undefined;
  if (match.status === 'scheduled') {
    for (const side of [home, away]) for (const line of side.skaters) line.plusMinus = null;
  }
  return { home, away, partial: true };
}

export function goalieStatLine(row: GoalieStatRow): GoalieLine {
  return {
    kind: 'goalie',
    gamesPlayed: row.gamesPlayed,
    wins: row.wins,
    losses: row.losses,
    otLosses: row.otLosses,
    savePct: row.savePct,
    goalsAgainstAverage: row.goalsAgainstAverage,
    shutouts: row.shutouts,
  };
}

export function liigaGoalieLeaders(rows: GoalieStatRow[]): LeaderGroup[] {
  if (!rows.length) return [];
  const qualified = qualifiedGoalies(rows);
  const entry = (row: GoalieStatRow, value: number, valueText: string) => ({
    playerId: row.playerId,
    name: row.name,
    teamId: row.teamId,
    teamName: row.teamName,
    position: 'MV',
    value,
    valueText,
  });
  const top = (list: GoalieStatRow[], pick: (row: GoalieStatRow) => number | null, format: (value: number) => string, ascending = false) =>
    list
      .filter((row) => pick(row) != null)
      .sort((a, b) => ((pick(a) ?? 0) - (pick(b) ?? 0)) * (ascending ? 1 : -1))
      .slice(0, 10)
      .map((row) => entry(row, pick(row) ?? 0, format(pick(row) ?? 0)));
  return [
    { id: 'savePct', label: 'Torjunta%', rows: top(qualified, (row) => row.savePct, (value) => `${(value * 100).toFixed(1).replace('.', ',')} %`) },
    { id: 'gaa', label: 'Päästettyjen keskiarvo', rows: top(qualified, (row) => row.goalsAgainstAverage, (value) => value.toFixed(2).replace('.', ','), true) },
    { id: 'wins', label: 'Voitot', rows: top(rows, (row) => row.wins, String) },
  ].filter((group) => group.rows.length > 0);
}
