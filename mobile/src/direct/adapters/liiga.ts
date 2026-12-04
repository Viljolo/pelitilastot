import {
  helsinkiYmd,
  liigaSeasonEndingYear,
  liigaSeasonList,
  liigaSeasonYear,
  seasonCacheTtl,
  type Match,
  type MatchClock,
  type MatchEvent,
  type MatchStatus,
  type PeriodKind,
  type Player,
  type SportAdapter,
  type Stage,
  type StandingRow,
  type Strength,
  type Team,
  type GoalieStatRow,
  type StatsTable,
} from '@tulospalvelu/shared';
import type { TtlCache } from '../cache.js';
import type { JsonFetcher } from '../http.js';
import type { LogoStore } from '../logos.js';
import { num, personName, text } from '../util.js';
import {
  liigaPlayerListUrl,
  liigaPlayerUrl,
  liigaSummedStatsUrl,
  liigaTeamHistoryUrl,
  parseLiigaLeaders,
  parseLiigaPlayer,
  parseLiigaRoster,
  parseLiigaTeamSeasons,
} from './liigaPeople.js';
import {
  goalieStatLine,
  liigaGoalieLeaders,
  liigaGoaliesFromList,
  liigaGoalStatsUrl,
  liigaStatsTable,
  parseLiigaBoxscore,
  parseLiigaGoalieRow,
  parseLiigaSkaterRows,
} from './liigaStats.js';

const LIIGA_ORIGIN = 'https://liiga.fi/api/v2';

export function liigaGamesUrl(season: number, date: string, tournament = 'runkosarja'): string {
  return `${LIIGA_ORIGIN}/games?tournament=${encodeURIComponent(tournament)}&season=${season}&date=${date}`;
}

export function liigaGameUrl(season: number, id: string): string {
  return `${LIIGA_ORIGIN}/games/${season}/${id}`;
}

export function liigaStandingsUrl(season: number): string {
  return `${LIIGA_ORIGIN}/standings?season=${season}&tournament=runkosarja`;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined;
}

function periodKind(category: unknown): PeriodKind {
  const value = text(category);
  if (value === 'OVERTIME') return 'overtime';
  if (value === 'WINNING_SHOT_COMPETITION') return 'shootout';
  return 'regulation';
}

function stageOf(serie: unknown): Stage {
  const value = text(serie);
  if (value === 'PLAYOFFS') return 'playoffs';
  if (value === 'PLAYOUT') return 'playout';
  if (value === 'QUALIFICATIONS' || value === 'QUALIFICATION') return 'qualification';
  return 'regular';
}

function strengthOf(types: unknown): Strength {
  const list = Array.isArray(types) ? types.map((item) => text(item)) : [];
  if (list.some((item) => ['VL', 'VT', 'VT0', 'RL', 'RL0'].includes(item))) return 'ps';
  if (list.includes('YV') || list.includes('YV2')) return 'pp';
  if (list.includes('AV')) return 'sh';
  if (list.includes('TM') || list.includes('IM')) return 'en';
  return 'ev';
}

function logoProxy(teamId: string): string {
  return `/v1/logo/liiga/${encodeURIComponent(teamId)}`;
}

function teamOf(side: Record<string, unknown> | undefined): Team | undefined {
  if (!side) return undefined;
  const rawId = text(side.teamId);
  const name = text(side.teamName);
  if (!rawId && !name) return undefined;
  const id = `liiga:${rawId || name}`;
  return {
    id,
    leagueId: 'liiga',
    name: name || rawId,
    shortName: name || rawId,
    logoUrl: logoProxy(rawId || name),
  };
}

function rememberTeam(logos: LogoStore, side: unknown) {
  const record = asRecord(side);
  const rawId = text(record?.teamId);
  const logosRecord = asRecord(record?.logos) ?? asRecord(record?.teamLogos);
  const url = text(logosRecord?.darkBg) || text(logosRecord?.lightBg);
  if (rawId && url) logos.remember(`liiga:${rawId}`, url);
}

interface LiigaPeriod {
  index: number;
  category?: unknown;
  startTime?: unknown;
  endTime?: unknown;
  homeTeamGoals?: unknown;
  awayTeamGoals?: unknown;
}

function periodsOf(game: Record<string, unknown>): LiigaPeriod[] {
  if (!Array.isArray(game.periods)) return [];
  return game.periods
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => Boolean(item))
    .map((item) => ({
      index: num(item.index),
      category: item.category,
      startTime: item.startTime,
      endTime: item.endTime,
      homeTeamGoals: item.homeTeamGoals,
      awayTeamGoals: item.awayTeamGoals,
    }));
}

export function deriveLiigaClock(game: Record<string, unknown>, asOf: string): { clock?: MatchClock; intermission: boolean } {
  if (game.started !== true) return { intermission: false };
  const periods = periodsOf(game);
  const gameTime = num(game.gameTime);
  const current = periods.find((period) => period.index === num(game.currentPeriod));
  const ended = game.ended === true;

  if (current && (text(current.category) === 'WINNING_SHOT_COMPETITION' || num(current.endTime) <= num(current.startTime))) {
    return {
      intermission: false,
      clock: {
        kind: 'elapsed',
        period: current.index || num(game.currentPeriod, 5),
        periodKind: 'shootout',
        seconds: 0,
        running: !ended,
        asOf,
      },
    };
  }

  if (!ended) {
    const inside = periods.find((period) => {
      const start = num(period.startTime);
      const end = num(period.endTime);
      return end > start && gameTime > start && gameTime < end;
    });
    const boundary = periods.find((period) => {
      const start = num(period.startTime);
      const end = num(period.endTime);
      return end > start && gameTime === end;
    });
    if (boundary && !inside) {
      const length = Math.max(0, num(boundary.endTime) - num(boundary.startTime));
      return {
        intermission: true,
        clock: {
          kind: 'elapsed',
          period: boundary.index,
          periodKind: periodKind(boundary.category),
          seconds: length,
          running: false,
          asOf,
        },
      };
    }
  }

  const active =
    (current && num(current.endTime) > num(current.startTime) ? current : undefined) ??
    periods.find((period) => {
      const start = num(period.startTime);
      const end = num(period.endTime);
      return end > start && gameTime >= start && gameTime <= end;
    });
  if (!active) return { intermission: false };
  const start = num(active.startTime);
  const end = num(active.endTime);
  let elapsed = gameTime - start;
  if (!Number.isFinite(elapsed) || elapsed < 0) elapsed = 0;
  if (end > start) elapsed = Math.min(elapsed, end - start);
  return {
    intermission: false,
    clock: {
      kind: 'elapsed',
      period: active.index || 1,
      periodKind: periodKind(active.category),
      seconds: elapsed,
      running: !ended && game.started === true,
      asOf,
    },
  };
}

function statusOf(game: Record<string, unknown>, intermission: boolean): MatchStatus {
  if (game.ended === true) return 'finished';
  if (game.started === true) return intermission ? 'intermission' : 'live';
  return 'scheduled';
}

function outcomeOf(finishedType: unknown, ended: boolean): Match['outcome'] | undefined {
  if (!ended) return undefined;
  const value = text(finishedType);
  if (value === 'ENDED_DURING_EXTENDED_GAME_TIME') return 'overtime';
  if (value === 'ENDED_DURING_WINNING_SHOT_COMPETITION') return 'shootout';
  if (value === 'ENDED_DURING_REGULAR_GAME_TIME') return 'regulation';
  return undefined;
}

function periodSeconds(gameTime: number, periods: LiigaPeriod[], periodIndex: number): number {
  const period = periods.find((item) => item.index === periodIndex);
  if (!period) return Math.max(0, gameTime);
  const start = num(period.startTime);
  const end = num(period.endTime);
  let elapsed = gameTime - start;
  if (elapsed < 0) elapsed = 0;
  if (end > start) elapsed = Math.min(elapsed, end - start);
  return elapsed;
}

function eventOrder(event: MatchEvent): number {
  if (event.type === 'goal' || event.type === 'penalty') return event.period * 100000 + event.seconds;
  return event.minute * 60;
}

function playerById(players: Map<number, Player>, id: unknown): Player | undefined {
  const numeric = num(id, NaN);
  if (!Number.isFinite(numeric)) return undefined;
  return players.get(numeric);
}

export function parseLiigaGame(
  raw: unknown,
  opts: { fetchedAt: string; players?: Map<number, Player> },
): Match | undefined {
  const game = asRecord(raw);
  if (!game || game.id == null) return undefined;
  const homeTeam = teamOf(asRecord(game.homeTeam));
  const awayTeam = teamOf(asRecord(game.awayTeam));
  if (!homeTeam || !awayTeam) return undefined;
  const start = text(game.start);
  const end = text(game.end);
  const startUtc = start || (end && end > start ? end : '');
  if (!startUtc) return undefined;
  const derived = deriveLiigaClock(game, opts.fetchedAt);
  const status = statusOf(game, derived.intermission);
  const started = status !== 'scheduled';
  const periods = periodsOf(game);
  const players = opts.players ?? new Map<number, Player>();
  const events = [
    ...goalEvents(asRecord(game.homeTeam), homeTeam.id, periods, players),
    ...goalEvents(asRecord(game.awayTeam), awayTeam.id, periods, players),
    ...penaltyEvents(asRecord(game.homeTeam), homeTeam.id, periods, players),
    ...penaltyEvents(asRecord(game.awayTeam), awayTeam.id, periods, players),
  ].sort((a, b) => eventOrder(a) - eventOrder(b));
  const currentPeriod = num(game.currentPeriod);
  const periodScores = started
    ? periods
        .filter((period) => period.index > 0 && (period.index <= currentPeriod || num(period.homeTeamGoals) + num(period.awayTeamGoals) > 0))
        .filter((period) => period.index <= Math.max(currentPeriod, 1) || num(period.homeTeamGoals) + num(period.awayTeamGoals) > 0)
        .map((period) => ({
          period: period.index,
          kind: periodKind(period.category),
          home: num(period.homeTeamGoals),
          away: num(period.awayTeamGoals),
        }))
    : undefined;
  const homeGoals = numOrNullScore(asRecord(game.homeTeam)?.goals, started);
  const awayGoals = numOrNullScore(asRecord(game.awayTeam)?.goals, started);
  return {
    id: `liiga:${num(game.season, 0) || '0'}:${game.id}`,
    leagueId: 'liiga',
    startUtc,
    status,
    home: { teamId: homeTeam.id, score: homeGoals },
    away: { teamId: awayTeam.id, score: awayGoals },
    homeTeam,
    awayTeam,
    periodScores,
    clock: status === 'live' || status === 'intermission' ? derived.clock : undefined,
    outcome: outcomeOf(game.finishedType, game.ended === true),
    venue: text(asRecord(game.iceRink)?.name) || undefined,
    stage: stageOf(game.serie),
    events: events.length ? events : undefined,
    sourceUpdatedAt: opts.fetchedAt,
    stale: false,
  };
}

function numOrNullScore(value: unknown, started: boolean): number | null {
  if (!started) return null;
  if (value == null || value === '') return 0;
  return num(value);
}

function goalEvents(
  side: Record<string, unknown> | undefined,
  teamId: string,
  periods: LiigaPeriod[],
  players: Map<number, Player>,
): MatchEvent[] {
  if (!side || !Array.isArray(side.goalEvents)) return [];
  const events: MatchEvent[] = [];
  for (const raw of side.goalEvents) {
    const goal = asRecord(raw);
    if (!goal) continue;
    const scorerRecord = asRecord(goal.scorerPlayer);
    const scorerName = personName(scorerRecord) || personName(playerById(players, goal.scorerPlayerId)) || 'Tuntematon';
    const assists = Array.isArray(goal.assistantPlayers)
      ? goal.assistantPlayers.flatMap((item) => {
          const name = personName(item);
          if (!name) return [];
          const record = asRecord(item);
          const player: Player = { name };
          if (record?.playerId != null) player.id = String(record.playerId);
          return [player];
        })
      : [];
    const period = num(goal.period, 1);
    events.push({
      type: 'goal',
      period,
      periodKind: periodKind(periods.find((item) => item.index === period)?.category),
      seconds: periodSeconds(num(goal.gameTime), periods, period),
      teamId,
      scorer: {
        id: goal.scorerPlayerId != null ? String(goal.scorerPlayerId) : undefined,
        name: scorerName,
      },
      assists,
      strength: strengthOf(goal.goalTypes),
      score: [num(goal.homeTeamScore), num(goal.awayTeamScore)],
    });
  }
  return events;
}

function penaltyEvents(
  side: Record<string, unknown> | undefined,
  teamId: string,
  periods: LiigaPeriod[],
  players: Map<number, Player>,
): MatchEvent[] {
  if (!side || !Array.isArray(side.penaltyEvents)) return [];
  const events: MatchEvent[] = [];
  for (const raw of side.penaltyEvents) {
    const penalty = asRecord(raw);
    if (!penalty) continue;
    const period = num(penalty.period, 1);
    const known = playerById(players, penalty.playerId);
    const inline = personName(penalty.player);
    events.push({
      type: 'penalty',
      period,
      periodKind: periodKind(periods.find((item) => item.index === period)?.category),
      seconds: periodSeconds(num(penalty.penaltyBegintime ?? penalty.gameTime), periods, period),
      teamId,
      player: inline || known ? { id: penalty.playerId != null ? String(penalty.playerId) : undefined, name: inline || known?.name || '' } : undefined,
      minutes: num(penalty.penaltyMinutes, 2),
      reason: text(penalty.penaltyFaultName) || text(penalty.penaltyFaultType) || 'Jäähy',
    });
  }
  return events;
}

export function parseLiigaGamesPayload(
  payload: unknown,
  opts: { fetchedAt: string; helsinkiDate?: string },
): Match[] {
  const root = asRecord(payload);
  const games = Array.isArray(root?.games) ? root.games : Array.isArray(payload) ? payload : [];
  const matches: Match[] = [];
  for (const game of games) {
    const match = parseLiigaGame(game, { fetchedAt: opts.fetchedAt });
    if (!match) continue;
    if (opts.helsinkiDate && helsinkiYmd(new Date(match.startUtc)) !== opts.helsinkiDate) continue;
    matches.push(match);
  }
  return matches;
}

export function parseLiigaDetailPayload(payload: unknown, fetchedAt: string): Match {
  const root = asRecord(payload);
  const game = asRecord(root?.game) ?? root;
  if (!game) throw new Error('Liiga-ottelun tiedot puuttuivat');
  const players = new Map<number, Player>();
  for (const list of [root?.homeTeamPlayers, root?.awayTeamPlayers]) {
    if (!Array.isArray(list)) continue;
    for (const raw of list) {
      const player = asRecord(raw);
      if (!player || player.id == null) continue;
      const name = personName(player);
      if (!name) continue;
      players.set(num(player.id), { id: String(player.id), name });
    }
  }
  const match = parseLiigaGame(game, { fetchedAt, players });
  if (!match) throw new Error('Liiga-ottelua ei voitu lukea');
  return match;
}

export function parseLiigaStandingsPayload(payload: unknown): { rows: StandingRow[]; teams: Team[] } {
  const root = asRecord(payload);
  const season = Array.isArray(root?.season) ? root.season : [];
  const rows: StandingRow[] = [];
  const teams: Team[] = [];
  for (const raw of season) {
    const row = asRecord(raw);
    if (!row) continue;
    const rawId = text(row.teamId) || text(row.teamName);
    const name = text(row.teamName) || rawId;
    if (!rawId) continue;
    const team: Team = {
      id: `liiga:${rawId}`,
      leagueId: 'liiga',
      name,
      shortName: name,
      logoUrl: logoProxy(rawId),
    };
    teams.push(team);
    rows.push({
      teamId: team.id,
      rank: num(row.ranking),
      played: num(row.games),
      wins: num(row.wins),
      losses: num(row.losses),
      otWins: num(row.overtimeWins),
      otLosses: num(row.overtimeLosses),
      draws: num(row.ties),
      points: num(row.points),
      goalsFor: num(row.goals),
      goalsAgainst: num(row.goalsAgainst),
      group: 'Liiga',
      zone: num(row.ranking) > 0 && num(row.ranking) <= 6 ? 'playoff' : null,
    });
  }
  return { rows, teams };
}

function unwrapGame(payload: unknown): Record<string, unknown> | undefined {
  const root = asRecord(payload);
  return asRecord(root?.game) ?? root;
}

export function createLiigaAdapter(deps: {
  fetchJson: JsonFetcher;
  cache: TtlCache;
  logos: LogoStore;
  now?: () => Date;
}): SportAdapter & { getStatsTable(season?: string): Promise<StatsTable> } {
  const now = deps.now ?? (() => new Date());

  function seasonOf(date?: string) {
    return liigaSeasonEndingYear(date ?? helsinkiYmd(now()));
  }

  async function loadStandings(season = seasonOf()) {
    const finished = season < seasonOf();
    return deps.cache.getOrLoad(`liiga:standings:${season}`, () => seasonCacheTtl(finished, 15 * 60_000), async () => {
      const payload = await deps.fetchJson(liigaStandingsUrl(season));
      const root = asRecord(payload);
      for (const row of Array.isArray(root?.season) ? root.season : []) rememberTeam(deps.logos, row);
      return parseLiigaStandingsPayload(payload);
    });
  }

  async function loadStatsTable(season: number): Promise<StatsTable> {
    const finished = season < seasonOf();
    const loaded = await deps.cache.getOrLoad(`liiga:stats:${season}`, () => seasonCacheTtl(finished, 15 * 60_000), async () => {
      const [summed, goalStats, standings] = await Promise.all([
        deps.fetchJson(liigaSummedStatsUrl(season)),
        deps.fetchJson(liigaGoalStatsUrl(season)).catch(() => []),
        loadStandings(season).catch(() => undefined),
      ]);
      const teams = standings?.value.teams ?? [];
      const skaters = parseLiigaSkaterRows(summed, teams);
      const goalieRows = liigaGoaliesFromList(goalStats);
      const goalies: GoalieStatRow[] = [];
      let cursor = 0;
      async function worker() {
        while (cursor < goalieRows.length) {
          const row = goalieRows[cursor];
          cursor += 1;
          if (!row) continue;
          try {
            const info = await deps.fetchJson(liigaPlayerUrl(String(row.playerId)));
            goalies.push(parseLiigaGoalieRow(row, info, season, teams));
          } catch {
            continue;
          }
        }
      }
      await Promise.all(Array.from({ length: 8 }, () => worker()));
      return liigaStatsTable(skaters, goalies, `${season - 1}-${String(season).slice(2)}`);
    });
    return loaded.value;
  }

  return {
    id: 'liiga',
    sport: 'ice-hockey',
    async getTeams() {
      const loaded = await loadStandings();
      return loaded.value.teams;
    },
    async listSeasons() {
      return liigaSeasonList(now());
    },
    async getStandings(season?: string) {
      const loaded = await loadStandings(liigaSeasonYear(season, now()));
      return loaded.value.rows;
    },
    async getGamesByDate(date: string) {
      const season = seasonOf(date);
      const loaded = await deps.cache.getOrLoad(
        `liiga:games:${season}:${date}`,
        (matches) => (matches.some((match) => match.status === 'live' || match.status === 'intermission') ? 10_000 : 5 * 60_000),
        async () => {
          const regular = await deps.fetchJson(liigaGamesUrl(season, date, 'runkosarja'));
          let playoffs: unknown = { games: [] };
          try {
            playoffs = await deps.fetchJson(liigaGamesUrl(season, date, 'playoffs'));
          } catch {
            playoffs = { games: [] };
          }
          for (const payload of [regular, playoffs]) {
            const games = asRecord(payload)?.games;
            if (!Array.isArray(games)) continue;
            for (const game of games) {
              const record = asRecord(game);
              rememberTeam(deps.logos, record?.homeTeam);
              rememberTeam(deps.logos, record?.awayTeam);
            }
          }
          const fetchedAt = now().toISOString();
          return [
            ...parseLiigaGamesPayload(regular, { fetchedAt, helsinkiDate: date }),
            ...parseLiigaGamesPayload(playoffs, { fetchedAt, helsinkiDate: date }),
          ];
        },
      );
      return loaded.value.map((match) => ({ ...match, stale: loaded.stale, sourceUpdatedAt: loaded.fetchedAt }));
    },
    async getGameDetail(matchId: string) {
      const parts = matchId.split(':');
      const season = Number(parts[1]);
      const id = parts.slice(2).join(':') || parts[parts.length - 1];
      const safeSeason = Number.isFinite(season) && season > 2000 ? season : seasonOf();
      const loaded = await deps.cache.getOrLoad(`liiga:game:${safeSeason}:${id}`, (match) => (match.status === 'finished' ? 10 * 60_000 : 15_000), async () => {
        const detailPayload = await deps.fetchJson(liigaGameUrl(safeSeason, id));
        const fetchedAt = now().toISOString();
        const parsed = parseLiigaDetailPayload(detailPayload, fetchedAt);
        const boxscore = parseLiigaBoxscore(detailPayload, parsed);
        const detail: Match = boxscore ? { ...parsed, boxscore } : parsed;
        const game = unwrapGame(detailPayload);
        rememberTeam(deps.logos, game?.homeTeam);
        rememberTeam(deps.logos, game?.awayTeam);
        const date = helsinkiYmd(new Date(detail.startUtc));
        let daily: Match | undefined;
        try {
          const dayPayload = await deps.fetchJson(liigaGamesUrl(safeSeason, date, detail.stage === 'playoffs' ? 'playoffs' : 'runkosarja'));
          daily = parseLiigaGamesPayload(dayPayload, { fetchedAt, helsinkiDate: date }).find((match) => match.id === detail.id);
        } catch {
          daily = undefined;
        }
        if (!daily) return detail;
        const dailyGoals = (daily.events ?? []).filter((event) => event.type === 'goal');
        const detailPenalties = (detail.events ?? []).filter((event) => event.type === 'penalty');
        const other = (detail.events ?? []).filter((event) => event.type !== 'goal' && event.type !== 'penalty');
        const goals = dailyGoals.length ? dailyGoals : (detail.events ?? []).filter((event) => event.type === 'goal');
        return {
          ...detail,
          boxscore: boxscore && daily.status !== detail.status ? parseLiigaBoxscore(detailPayload, daily) : detail.boxscore,
          status: daily.status,
          home: daily.home,
          away: daily.away,
          clock: daily.clock ?? detail.clock,
          periodScores: daily.periodScores ?? detail.periodScores,
          events: [...goals, ...detailPenalties, ...other].sort((a, b) => {
            const ap = 'period' in a ? a.period : 0;
            const bp = 'period' in b ? b.period : 0;
            return ap - bp || ('seconds' in a ? a.seconds : 0) - ('seconds' in b ? b.seconds : 0);
          }),
        } satisfies Match;
      });
      return { ...loaded.value, stale: loaded.stale, sourceUpdatedAt: loaded.fetchedAt };
    },
    async getPlayer(playerId: string) {
      const raw = playerId.split(':').slice(1).join(':');
      if (!/^\d+$/.test(raw)) throw new Error('Pelaajaa ei löydy');
      const loaded = await deps.cache.getOrLoad(`liiga:player:${raw}`, () => 5 * 60_000, async () => {
        const parsed = parseLiigaPlayer(await deps.fetchJson(liigaPlayerUrl(raw)), raw);
        if (parsed.headshotUpstream) deps.logos.remember(`player:liiga:${raw}`, parsed.headshotUpstream);
        return parsed.profile;
      });
      return loaded.value;
    },
    async getLeaders() {
      const season = seasonOf();
      const loaded = await deps.cache.getOrLoad(`liiga:leaders:${season}`, () => 5 * 60_000, async () => {
        const board = parseLiigaLeaders(await deps.fetchJson(liigaSummedStatsUrl(season)));
        try {
          const table = await loadStatsTable(season);
          const goalieBoard = liigaGoalieLeaders(table.goalies);
          return { ...board, goalies: goalieBoard, goalieNote: goalieBoard.length ? null : board.goalieNote };
        } catch {
          return board;
        }
      });
      return loaded.value;
    },
    async getStatsTable(season?: string) {
      return loadStatsTable(liigaSeasonYear(season, now()));
    },
    async getTeamProfile(teamId: string, season?: string) {
      const slug = teamId.split(':').slice(1).join(':');
      if (!slug) throw new Error('Joukkuetta ei löydy');
      const year = liigaSeasonYear(season, now());
      const finished = year < seasonOf();
      const loaded = await deps.cache.getOrLoad(`liiga:team:${slug}:${year}`, () => seasonCacheTtl(finished, 5 * 60_000), async () => {
        const standings = await loadStandings(year);
        const team = standings.value.teams.find((item) => item.id === `liiga:${slug}` || item.id === teamId);
        if (!team) throw new Error('Joukkuetta ei löydy');
        const standing = standings.value.rows.find((row) => row.teamId === team.id) ?? null;
        const [players, stats, history] = await Promise.all([
          deps.fetchJson(liigaPlayerListUrl(year)),
          deps.fetchJson(liigaSummedStatsUrl(year)),
          deps.fetchJson(liigaTeamHistoryUrl(slug)),
        ]);
        const roster = parseLiigaRoster(players, stats, slug);
        const table = await loadStatsTable(year).catch(() => undefined);
        for (const player of roster.players) {
          if (player.group !== 'goalie') continue;
          const line = table?.goalies.find((row) => row.playerId === player.id);
          if (line) player.stats = goalieStatLine(line);
        }
        for (const photo of roster.photos) deps.logos.remember(`player:liiga:${photo.id}`, photo.url);
        const seasons = parseLiigaTeamSeasons(history, slug);
        return {
          team,
          standing,
          roster: roster.players,
          recent: [],
          upcoming: [],
          seasons,
          historyNote: seasons.length ? null : 'Aiempien kausien yhteenveto ei saatavilla tästä tietolähteestä.',
        };
      });
      return loaded.value;
    },
  };
}
