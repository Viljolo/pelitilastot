import {
  helsinkiYmd,
  nhlDatesForHelsinki,
  NHL_CLUB_HISTORY_NOTE,
  nhlSeasonId,
  seasonCacheTtl,
  type Match,
  type MatchEvent,
  type MatchStatus,
  type PeriodKind,
  type Player,
  type SportAdapter,
  type Stage,
  type StandingRow,
  type Strength,
  type Team,
  type StatsTable,
  type Tournament,
} from '@tulospalvelu/shared';
import type { TtlCache } from '../cache.js';
import type { JsonFetcher } from '../http.js';
import type { LogoStore } from '../logos.js';
import { nhlPenaltyReason } from '../labels.js';
import { clockToSeconds, num, personName, text } from '../util.js';
import {
  nhlClubStatsUrl,
  nhlGoalieLeadersUrl,
  nhlPlayerUrl,
  nhlRosterSeasonUrl,
  nhlRosterUrl,
  nhlScheduleSeasonUrl,
  nhlScheduleUrl,
  nhlSeasonCatalogUrl,
  nhlSkaterLeadersUrl,
  nhlStandingsOnUrl,
  nhlTeamProfile,
  parseNhlLeaders,
  parseNhlPlayer,
  parseNhlRoster,
  parseNhlSeasonCatalog,
  parseNhlTeamSchedule,
} from './nhlPeople.js';
import {
  aggregateBoxscores,
  isNationalTeamGame,
  nationalTeamName,
  NHL_TOURNAMENTS,
  nhlCompetitionOf,
  nhlStatsReportUrl,
  parseNhlBoxscore,
  parseNhlStatsTable,
  statsPageRows,
} from './nhlStats.js';

const NHL_ORIGIN = 'https://api-web.nhle.com/v1';

export function nhlScoreUrl(date: string): string {
  return `${NHL_ORIGIN}/score/${date}`;
}

export function nhlStandingsUrl(): string {
  return `${NHL_ORIGIN}/standings/now`;
}

export function nhlLandingUrl(gameId: string): string {
  return `${NHL_ORIGIN}/gamecenter/${gameId}/landing`;
}

export function nhlBoxscoreUrl(gameId: string): string {
  return `${NHL_ORIGIN}/gamecenter/${gameId}/boxscore`;
}

interface NameDirectory {
  [abbrev: string]: { name: string; shortName: string };
}

function periodKindOf(value: unknown): PeriodKind {
  const kind = text(value);
  if (kind === 'OT') return 'overtime';
  if (kind === 'SO') return 'shootout';
  return 'regulation';
}

function outcomeOf(value: unknown): Match['outcome'] | undefined {
  const kind = text(value);
  if (kind === 'OT') return 'overtime';
  if (kind === 'SO') return 'shootout';
  if (kind === 'REG') return 'regulation';
  return undefined;
}

function stageOf(gameType: unknown): Stage {
  const type = num(gameType, 2);
  if (type === 3) return 'playoffs';
  if (type === 1) return 'preseason';
  return 'regular';
}

function statusOf(game: Record<string, unknown>): MatchStatus {
  const schedule = text(game.gameScheduleState);
  if (schedule === 'PPD' || schedule === 'SUSP') return 'postponed';
  if (schedule === 'CNCL') return 'cancelled';
  const state = text(game.gameState);
  const clock = game.clock as { inIntermission?: boolean } | undefined;
  if (state === 'LIVE' || state === 'CRIT') {
    return clock?.inIntermission ? 'intermission' : 'live';
  }
  if (state === 'FINAL' || state === 'OFF') return 'finished';
  return 'scheduled';
}

function strengthOf(strength: unknown, modifier: unknown, periodKind: PeriodKind): Strength {
  const mod = text(modifier);
  if (mod === 'empty-net') return 'en';
  if (mod === 'penalty-shot' || mod === 'shootout' || periodKind === 'shootout') return 'ps';
  const code = text(strength);
  if (code === 'pp') return 'pp';
  if (code === 'sh') return 'sh';
  if (code === 'ps') return 'ps';
  return 'ev';
}

function teamFrom(
  side: Record<string, unknown> | undefined,
  directory: NameDirectory,
  national = false,
): { team: Team; abbrev: string } | undefined {
  if (!side) return undefined;
  const abbrev = text(side.abbrev) || text(side.teamAbbrev);
  if (!abbrev) return undefined;
  const known = national ? undefined : directory[abbrev];
  const shortName = national ? nationalTeamName(abbrev) : text(side.commonName) || text(side.name) || known?.shortName || abbrev;
  const name = known?.name || shortName;
  return {
    abbrev,
    team: {
      id: `nhl:${abbrev}`,
      leagueId: 'nhl',
      name,
      shortName,
      abbrev,
      logoUrl: national ? `https://assets.nhle.com/logos/ntl/svg/${abbrev}_light.svg` : `/v1/logo/nhl/${abbrev}`,
    },
  };
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined;
}

function goalEvents(
  goals: unknown,
  homeAbbrev: string,
  awayAbbrev: string,
): { events: MatchEvent[]; periods: Map<string, { home: number; away: number; kind: PeriodKind; period: number }> } {
  const events: MatchEvent[] = [];
  const periods = new Map<string, { home: number; away: number; kind: PeriodKind; period: number }>();
  if (!Array.isArray(goals)) return { events, periods };
  for (const raw of goals) {
    const goal = asRecord(raw);
    if (!goal) continue;
    const descriptor = asRecord(goal.periodDescriptor);
    const period = num(descriptor?.number ?? goal.period, 1);
    const kind = periodKindOf(descriptor?.periodType);
    const abbrev = text(goal.teamAbbrev);
    const key = `${kind}:${period}`;
    const bucket = periods.get(key) ?? { home: 0, away: 0, kind, period };
    if (abbrev === homeAbbrev) bucket.home += 1;
    else if (abbrev === awayAbbrev) bucket.away += 1;
    periods.set(key, bucket);
    const assists = Array.isArray(goal.assists)
      ? goal.assists
          .map((assist) => {
            const record = asRecord(assist);
            const name = personName(record);
            if (!name) return undefined;
            const player: Player = { id: record?.playerId != null ? String(record.playerId) : undefined, name };
            return player;
          })
          .filter((player): player is Player => Boolean(player))
      : [];
    events.push({
      type: 'goal',
      period,
      periodKind: kind,
      seconds: clockToSeconds(goal.timeInPeriod),
      teamId: abbrev ? `nhl:${abbrev}` : '',
      scorer: {
        id: goal.playerId != null ? String(goal.playerId) : undefined,
        name: personName(goal) || 'Tuntematon',
      },
      assists,
      strength: strengthOf(goal.strength, goal.goalModifier, kind),
      score: [num(goal.homeScore), num(goal.awayScore)],
    });
  }
  return { events, periods };
}

function periodScoresFrom(
  periods: Map<string, { home: number; away: number; kind: PeriodKind; period: number }>,
  descriptor: Record<string, unknown> | undefined,
  status: MatchStatus,
) {
  const scored = [...periods.values()];
  if (status === 'scheduled' || status === 'postponed' || status === 'cancelled') {
    return scored.length ? scored.sort((a, b) => a.period - b.period) : undefined;
  }
  const reached = num(descriptor?.number, scored.reduce((max, period) => Math.max(max, period.period), 0));
  const kind = periodKindOf(descriptor?.periodType);
  const slots: { period: number; kind: PeriodKind }[] = [];
  const regulationMax = kind === 'regulation' && status !== 'finished' ? Math.max(1, Math.min(3, reached || 1)) : 3;
  for (let period = 1; period <= regulationMax; period += 1) slots.push({ period, kind: 'regulation' });
  const hasOt = kind === 'overtime' || kind === 'shootout' || reached >= 4 || scored.some((period) => period.kind === 'overtime');
  const hasSo = kind === 'shootout' || reached >= 5 || scored.some((period) => period.kind === 'shootout');
  if (hasOt) slots.push({ period: 4, kind: 'overtime' });
  if (hasSo) slots.push({ period: 5, kind: 'shootout' });
  return slots.map((slot) => {
    const found = scored.find((period) => period.period === slot.period && period.kind === slot.kind);
    return found ?? { ...slot, home: 0, away: 0 };
  });
}

export function parseNhlScorePayload(
  payload: unknown,
  opts: { helsinkiDate: string; fetchedAt: string; names?: NameDirectory },
): Match[] {
  const root = asRecord(payload);
  const games = Array.isArray(root?.games) ? root.games : [];
  const names = opts.names ?? {};
  const matches: Match[] = [];
  for (const raw of games) {
    const game = asRecord(raw);
    if (!game || game.id == null) continue;
    const startUtc = text(game.startTimeUTC);
    if (!startUtc || helsinkiYmd(new Date(startUtc)) !== opts.helsinkiDate) continue;
    const status = statusOf(game);
    const national = isNationalTeamGame(game.gameType);
    const home = teamFrom(asRecord(game.homeTeam), names, national);
    const away = teamFrom(asRecord(game.awayTeam), names, national);
    if (!home || !away) continue;
    const started = status === 'live' || status === 'intermission' || status === 'finished';
    const { events, periods } = goalEvents(game.goals, home.abbrev, away.abbrev);
    const descriptor = asRecord(game.periodDescriptor);
    const clockRaw = asRecord(game.clock);
    const kind = periodKindOf(descriptor?.periodType);
    const match: Match = {
      id: `nhl:${game.id}`,
      leagueId: 'nhl',
      startUtc,
      status,
      home: { teamId: home.team.id, score: started ? num(asRecord(game.homeTeam)?.score, 0) : null },
      away: { teamId: away.team.id, score: started ? num(asRecord(game.awayTeam)?.score, 0) : null },
      homeTeam: home.team,
      awayTeam: away.team,
      periodScores: periodScoresFrom(periods, descriptor, status),
      outcome: status === 'finished' ? outcomeOf(asRecord(game.gameOutcome)?.lastPeriodType) : undefined,
      venue: text(asRecord(game.venue)?.default) || text(game.venue) || undefined,
      stage: stageOf(game.gameType),
      competition: nhlCompetitionOf(game.gameType),
      events: events.length ? events : undefined,
      shots: shotsOf(asRecord(game.homeTeam), asRecord(game.awayTeam)),
      sourceUpdatedAt: opts.fetchedAt,
      stale: false,
    };
    if ((status === 'live' || status === 'intermission') && clockRaw) {
      match.clock = {
        kind: 'countdown',
        period: num(descriptor?.number ?? game.period, 1),
        periodKind: kind,
        seconds: num(clockRaw.secondsRemaining, clockToSeconds(clockRaw.timeRemaining)),
        running: Boolean(clockRaw.running) && status === 'live',
        asOf: opts.fetchedAt,
      };
    }
    matches.push(match);
  }
  return matches;
}

function shotsOf(home?: Record<string, unknown>, away?: Record<string, unknown>) {
  if (typeof home?.sog !== 'number' && typeof away?.sog !== 'number') return undefined;
  return { home: num(home?.sog), away: num(away?.sog) };
}

export function parseNhlStandingsPayload(payload: unknown): { rows: StandingRow[]; teams: Team[] } {
  const root = asRecord(payload);
  const list = Array.isArray(root?.standings) ? root.standings : [];
  const rows: StandingRow[] = [];
  const teams: Team[] = [];
  for (const raw of list) {
    const row = asRecord(raw);
    if (!row) continue;
    const abbrev = text(row.teamAbbrev);
    if (!abbrev) continue;
    const name = text(row.teamName) || `${text(row.placeName)} ${text(row.teamCommonName)}`.trim() || abbrev;
    const team: Team = {
      id: `nhl:${abbrev}`,
      leagueId: 'nhl',
      name,
      shortName: text(row.teamCommonName) || abbrev,
      abbrev,
      logoUrl: `/v1/logo/nhl/${abbrev}`,
    };
    teams.push(team);
    const divisionSequence = num(row.divisionSequence);
    const wildcardSequence = num(row.wildcardSequence);
    const inPlayoff = divisionSequence > 0 && divisionSequence <= 3 || wildcardSequence >= 1 && wildcardSequence <= 2;
    const streak = text(row.streakCode);
    rows.push({
      teamId: team.id,
      rank: num(row.divisionSequence, num(row.leagueSequence, 0)),
      played: num(row.gamesPlayed),
      wins: num(row.wins),
      losses: num(row.losses),
      otLosses: num(row.otLosses),
      draws: row.ties == null ? undefined : num(row.ties),
      points: num(row.points),
      goalsFor: num(row.goalFor),
      goalsAgainst: num(row.goalAgainst),
      group: text(row.divisionName) || undefined,
      form: streak ? `${streak}${num(row.streakCount)}` : undefined,
      zone: inPlayoff ? 'playoff' : null,
      conference: text(row.conferenceName) || undefined,
      division: text(row.divisionName) || undefined,
      divisionSequence,
      wildcardSequence,
      leagueSequence: num(row.leagueSequence),
    });
  }
  return { rows, teams };
}

export function parseNhlLanding(payload: unknown, fetchedAt: string, names: NameDirectory = {}): Match {
  const game = asRecord(payload);
  if (!game || game.id == null) throw new Error('NHL-ottelun tiedot puuttuivat');
  const national = isNationalTeamGame(game.gameType);
  const home = teamFrom(asRecord(game.homeTeam), names, national);
  const away = teamFrom(asRecord(game.awayTeam), names, national);
  if (!home || !away) throw new Error('NHL-ottelun joukkueet puuttuivat');
  const status = statusOf(game);
  const summary = asRecord(game.summary);
  const scoring = Array.isArray(summary?.scoring) ? summary.scoring : [];
  const flatGoals = scoring.flatMap((period) => {
    const record = asRecord(period);
    const goals = Array.isArray(record?.goals) ? record.goals : [];
    return goals.map((goal) => {
      const goalRecord = asRecord(goal) ?? {};
      return { ...goalRecord, periodDescriptor: goalRecord.periodDescriptor ?? record?.periodDescriptor };
    });
  });
  const { events: goals, periods } = goalEvents(flatGoals, home.abbrev, away.abbrev);
  const penalties = penaltyEvents(summary?.penalties, home.abbrev, away.abbrev);
  const descriptor = asRecord(game.periodDescriptor);
  const clockRaw = asRecord(game.clock);
  const started = status === 'live' || status === 'intermission' || status === 'finished';
  const match: Match = {
    id: `nhl:${game.id}`,
    leagueId: 'nhl',
    startUtc: text(game.startTimeUTC),
    status,
    home: { teamId: home.team.id, score: started ? num(asRecord(game.homeTeam)?.score) : null },
    away: { teamId: away.team.id, score: started ? num(asRecord(game.awayTeam)?.score) : null },
    homeTeam: home.team,
    awayTeam: away.team,
    periodScores: periodScoresFrom(periods, descriptor, status),
    outcome:
      status === 'finished'
        ? outcomeOf(asRecord(game.gameOutcome)?.lastPeriodType) ?? outcomeOf(descriptor?.periodType)
        : undefined,
    venue: text(game.venue) || undefined,
    stage: stageOf(game.gameType),
    competition: nhlCompetitionOf(game.gameType),
    events: [...goals, ...penalties].sort(compareEvents),
    shots: shotsOf(asRecord(game.homeTeam), asRecord(game.awayTeam)),
    sourceUpdatedAt: fetchedAt,
    stale: false,
  };
  if ((status === 'live' || status === 'intermission') && clockRaw) {
    match.clock = {
      kind: 'countdown',
      period: num(descriptor?.number, 1),
      periodKind: periodKindOf(descriptor?.periodType),
      seconds: num(clockRaw.secondsRemaining, clockToSeconds(clockRaw.timeRemaining)),
      running: Boolean(clockRaw.running) && status === 'live',
      asOf: fetchedAt,
    };
  }
  return match;
}

function penaltyEvents(raw: unknown, homeAbbrev: string, awayAbbrev: string): MatchEvent[] {
  if (!Array.isArray(raw)) return [];
  const events: MatchEvent[] = [];
  for (const group of raw) {
    const record = asRecord(group);
    const descriptor = asRecord(record?.periodDescriptor);
    const period = num(descriptor?.number, 1);
    const kind = periodKindOf(descriptor?.periodType);
    const penalties = Array.isArray(record?.penalties) ? record.penalties : [];
    for (const item of penalties) {
      const penalty = asRecord(item);
      if (!penalty) continue;
      const abbrev = text(penalty.teamAbbrev);
      const playerName = personName(penalty.committedByPlayer);
      events.push({
        type: 'penalty',
        period,
        periodKind: kind,
        seconds: clockToSeconds(penalty.timeInPeriod),
        teamId: abbrev ? `nhl:${abbrev}` : abbrev === awayAbbrev ? `nhl:${awayAbbrev}` : `nhl:${homeAbbrev}`,
        player: playerName ? { name: playerName } : undefined,
        minutes: num(penalty.duration, 2),
        reason: nhlPenaltyReason(penalty.descKey, penalty.desc),
      });
    }
  }
  return events;
}

function compareEvents(a: MatchEvent, b: MatchEvent): number {
  const ap = 'period' in a ? a.period : 0;
  const bp = 'period' in b ? b.period : 0;
  if (ap !== bp) return ap - bp;
  const as = 'seconds' in a ? a.seconds : 0;
  const bs = 'seconds' in b ? b.seconds : 0;
  return as - bs;
}

export function applyNhlBoxscore(match: Match, payload: unknown): Match {
  const box = asRecord(payload);
  if (!box) return match;
  const shots = shotsOf(asRecord(box.homeTeam), asRecord(box.awayTeam));
  return shots ? { ...match, shots } : match;
}

function rememberSide(logos: LogoStore, side: unknown) {
  const record = asRecord(side);
  const abbrev = text(record?.abbrev);
  const logo = typeof record?.logo === 'string' ? record.logo : typeof record?.teamLogo === 'string' ? record.teamLogo : '';
  if (abbrev && logo) logos.remember(`nhl:${abbrev}`, logo);
}

function directoryFromTeams(teams: Team[]): NameDirectory {
  const directory: NameDirectory = {};
  for (const team of teams) {
    if (!team.abbrev) continue;
    directory[team.abbrev] = { name: team.name, shortName: team.shortName };
  }
  return directory;
}

export function createNhlAdapter(deps: {
  fetchJson: JsonFetcher;
  cache: TtlCache;
  logos: LogoStore;
  now?: () => Date;
}): NhlAdapter {
  const now = deps.now ?? (() => new Date());

  async function pagedReport(report: Parameters<typeof nhlStatsReportUrl>[0], seasonId: string, gameTypeId: number) {
    const first = statsPageRows(await deps.fetchJson(nhlStatsReportUrl(report, seasonId, gameTypeId, 0)));
    const pages: number[] = [];
    for (let start = first.rows.length; start < first.total && first.rows.length > 0; start += first.rows.length) pages.push(start);
    const rest: Record<string, unknown>[][] = [];
    let cursor = 0;
    async function worker() {
      while (cursor < pages.length) {
        const index = cursor;
        cursor += 1;
        const start = pages[index] ?? 0;
        rest[index] = statsPageRows(await deps.fetchJson(nhlStatsReportUrl(report, seasonId, gameTypeId, start))).rows;
      }
    }
    await Promise.all([worker(), worker(), worker()]);
    return [...first.rows, ...rest.flat()];
  }

  async function tournamentMatches(tournament: (typeof NHL_TOURNAMENTS)[number]) {
    const dates: string[] = [];
    for (let day = new Date(`${tournament.start}T12:00:00Z`); day <= new Date(`${tournament.end}T12:00:00Z`); day = new Date(day.getTime() + 86_400_000)) {
      dates.push(day.toISOString().slice(0, 10));
    }
    dates.push(new Date(new Date(`${tournament.end}T12:00:00Z`).getTime() + 86_400_000).toISOString().slice(0, 10));
    const all: Match[] = [];
    let cursor = 0;
    async function worker() {
      while (cursor < dates.length) {
        const date = dates[cursor] ?? '';
        cursor += 1;
        try {
          all.push(...(await adapter.getGamesByDate(date)));
        } catch {
          continue;
        }
      }
    }
    await Promise.all([worker(), worker(), worker()]);
    const label = nhlCompetitionOf(tournament.gameType);
    const seen = new Set<string>();
    return all
      .filter((match) => match.competition === label && !seen.has(match.id) && seen.add(match.id))
      .sort((a, b) => a.startUtc.localeCompare(b.startUtc));
  }

  async function loadSeasonCatalog() {
    const loaded = await deps.cache.getOrLoad('nhl:season-catalog', () => 6 * 60 * 60 * 1000, async () =>
      parseNhlSeasonCatalog(await deps.fetchJson(nhlSeasonCatalogUrl()), now()),
    );
    return loaded.value;
  }

  async function loadSeasonTable(season?: string) {
    const current = nhlSeasonId(now());
    if (!season || season === current) return loadStandings(now().toISOString());
    const catalog = await loadSeasonCatalog();
    const option = catalog.find((item) => item.id === season);
    if (!option?.end) {
      return { value: { rows: [], teams: [] }, stale: false, fetchedAt: now().toISOString() };
    }
    const end = option.end;
    return deps.cache.getOrLoad(`nhl:standings:${season}`, () => seasonCacheTtl(true, 15 * 60_000), async () => {
      const payload = await deps.fetchJson(nhlStandingsOnUrl(end));
      const root = asRecord(payload);
      for (const row of Array.isArray(root?.standings) ? root.standings : []) {
        const record = asRecord(row);
        const abbrev = text(record?.teamAbbrev);
        if (abbrev && typeof record?.teamLogo === 'string') deps.logos.remember(`nhl:${abbrev}`, record.teamLogo);
      }
      return parseNhlStandingsPayload(payload);
    });
  }

  async function loadStandings(fetchedAt: string) {
    return deps.cache.getOrLoad('nhl:standings', () => 15 * 60 * 1000, async () => {
      const payload = await deps.fetchJson(nhlStandingsUrl());
      const root = asRecord(payload);
      for (const row of Array.isArray(root?.standings) ? root.standings : []) {
        const record = asRecord(row);
        const abbrev = text(record?.teamAbbrev);
        if (abbrev && typeof record?.teamLogo === 'string') deps.logos.remember(`nhl:${abbrev}`, record.teamLogo);
      }
      return parseNhlStandingsPayload(payload);
    }).then((result) => ({ ...result, value: result.value, fetchedAt: result.stale ? result.fetchedAt : fetchedAt, stale: result.stale, sourceFetchedAt: result.fetchedAt }));
  }

  const adapter: NhlAdapter = {
    id: 'nhl',
    sport: 'ice-hockey',
    async getTeams() {
      const loaded = await loadStandings(now().toISOString());
      return loaded.value.teams;
    },
    async listSeasons() {
      return loadSeasonCatalog();
    },
    async getStandings(season?: string) {
      const loaded = await loadSeasonTable(season);
      return loaded.value.rows;
    },
    async getGamesByDate(date: string) {
      const loaded = await deps.cache.getOrLoad(
        `nhl:games:${date}`,
        (matches) => (matches.some((match) => match.status === 'live' || match.status === 'intermission') ? 20_000 : 5 * 60_000),
        async () => {
          let names: NameDirectory = {};
          try {
            const standings = await loadStandings(now().toISOString());
            names = directoryFromTeams(standings.value.teams);
          } catch {
            names = {};
          }
          const dates = nhlDatesForHelsinki(date);
          const payloads = await Promise.all(dates.map((day) => deps.fetchJson(nhlScoreUrl(day))));
          for (const payload of payloads) {
            const games = asRecord(payload)?.games;
            if (!Array.isArray(games)) continue;
            for (const game of games) {
              const record = asRecord(game);
              rememberSide(deps.logos, record?.homeTeam);
              rememberSide(deps.logos, record?.awayTeam);
            }
          }
          const fetchedAt = now().toISOString();
          return payloads.flatMap((payload) => parseNhlScorePayload(payload, { helsinkiDate: date, fetchedAt, names }));
        },
      );
      return loaded.value.map((match) => ({ ...match, stale: loaded.stale, sourceUpdatedAt: loaded.fetchedAt }));
    },
    async getGameDetail(matchId: string) {
      const numericId = matchId.split(':').pop() ?? matchId;
      const loaded = await deps.cache.getOrLoad(`nhl:game:${numericId}`, () => 20_000, async () => {
        let names: NameDirectory = {};
        try {
          const standings = await loadStandings(now().toISOString());
          names = directoryFromTeams(standings.value.teams);
        } catch {
          names = {};
        }
        const [landing, box] = await Promise.all([
          deps.fetchJson(nhlLandingUrl(numericId)),
          deps.fetchJson(nhlBoxscoreUrl(numericId)).catch(() => undefined),
        ]);
        rememberSide(deps.logos, asRecord(landing)?.homeTeam);
        rememberSide(deps.logos, asRecord(landing)?.awayTeam);
        const fetchedAt = now().toISOString();
        const match = parseNhlLanding(landing, fetchedAt, names);
        if (!box) return match;
        const boxscore = parseNhlBoxscore(box, match, isNationalTeamGame(asRecord(landing)?.gameType));
        return { ...applyNhlBoxscore(match, box), ...(boxscore ? { boxscore } : {}) };
      });
      return { ...loaded.value, stale: loaded.stale, sourceUpdatedAt: loaded.fetchedAt };
    },
    async getPlayer(playerId: string) {
      const raw = playerId.split(':').slice(1).join(':');
      if (!/^\d+$/.test(raw)) throw new Error('Pelaajaa ei löydy');
      const loaded = await deps.cache.getOrLoad(`nhl:player:${raw}`, () => 5 * 60_000, async () => {
        const parsed = parseNhlPlayer(await deps.fetchJson(nhlPlayerUrl(raw)));
        if (parsed.headshotUpstream) deps.logos.remember(`player:nhl:${raw}`, parsed.headshotUpstream);
        return parsed.profile;
      });
      return loaded.value;
    },
    async getLeaders() {
      const season = nhlSeasonId(now());
      const loaded = await deps.cache.getOrLoad(`nhl:leaders:${season}`, () => 5 * 60_000, async () => {
        const [skaters, goalies] = await Promise.all([
          deps.fetchJson(nhlSkaterLeadersUrl(season)),
          deps.fetchJson(nhlGoalieLeadersUrl(season)),
        ]);
        return parseNhlLeaders(skaters, goalies);
      });
      return loaded.value;
    },
    async getTeamProfile(teamId: string, season?: string) {
      const abbrev = teamId.split(':')[1] ?? '';
      if (!abbrev) throw new Error('Joukkuetta ei löydy');
      const current = nhlSeasonId(now());
      const selected = season && season !== current ? season : current;
      const finished = selected !== current;
      const loaded = await deps.cache.getOrLoad(`nhl:team:${abbrev}:${selected}`, () => seasonCacheTtl(finished, 5 * 60_000), async () => {
        const standings = await loadSeasonTable(finished ? selected : undefined);
        const team = standings.value.teams.find((item) => item.abbrev === abbrev || item.id === teamId);
        if (!team) throw new Error('Joukkuetta ei löydy');
        const standing = standings.value.rows.find((row) => row.teamId === team.id) ?? null;
        const [rosterPayload, statsPayload, schedulePayload] = await Promise.all([
          deps.fetchJson(finished ? nhlRosterSeasonUrl(abbrev, selected) : nhlRosterUrl(abbrev)).catch(() => ({})),
          deps.fetchJson(nhlClubStatsUrl(abbrev, selected)).catch(() => ({})),
          deps.fetchJson(finished ? nhlScheduleSeasonUrl(abbrev, selected) : nhlScheduleUrl(abbrev)).catch(() => ({ games: [] })),
        ]);
        const roster = parseNhlRoster(rosterPayload, statsPayload, abbrev);
        for (const photo of roster.photos) deps.logos.remember(`player:nhl:${photo.id}`, photo.url);
        const schedule = parseNhlTeamSchedule(schedulePayload, abbrev);
        return nhlTeamProfile({
          team,
          standing,
          roster: roster.players,
          recent: schedule.recent,
          upcoming: schedule.upcoming,
          seasonLabel: `${selected.slice(0, 4)}-${selected.slice(6)}`,
          historyNote: finished ? null : NHL_CLUB_HISTORY_NOTE,
        });
      });
      return loaded.value;
    },
    async getStatsTable(season?: string) {
      const current = nhlSeasonId(now());
      const selected = season || current;
      const finished = selected !== current;
      const loaded = await deps.cache.getOrLoad(`nhl:stats:${selected}`, () => seasonCacheTtl(finished, 15 * 60_000), async () => {
        const [skaters, skaterBios, goalies, goalieBios, standings] = await Promise.all([
          pagedReport('skater/summary', selected, 2),
          pagedReport('skater/bios', selected, 2),
          pagedReport('goalie/summary', selected, 2),
          pagedReport('goalie/bios', selected, 2),
          loadSeasonTable(finished ? selected : undefined).catch(() => undefined),
        ]);
        const teamNames: Record<string, string> = {};
        for (const team of standings?.value.teams ?? []) if (team.abbrev) teamNames[team.abbrev] = team.name;
        return parseNhlStatsTable({
          skaters,
          skaterBios,
          goalies,
          goalieBios,
          teamNames,
          seasonLabel: `${selected.slice(0, 4)}-${selected.slice(6)}`,
        });
      });
      return loaded.value;
    },
    async listTournaments() {
      return NHL_TOURNAMENTS.map(({ gameType: _type, seasonId: _season, ...tournament }) => tournament);
    },
    async getTournamentMatches(id: string) {
      const tournament = NHL_TOURNAMENTS.find((item) => item.id === id);
      if (!tournament) throw new Error('Turnausta ei löydy');
      const finished = new Date(`${tournament.end}T23:59:59Z`).getTime() + 86_400_000 < now().getTime();
      const loaded = await deps.cache.getOrLoad(`nhl:tournament:${id}:matches`, () => seasonCacheTtl(finished, 5 * 60_000), () =>
        tournamentMatches(tournament),
      );
      return loaded.value;
    },
    async getTournamentStats(id: string) {
      const tournament = NHL_TOURNAMENTS.find((item) => item.id === id);
      if (!tournament) throw new Error('Turnausta ei löydy');
      const finished = new Date(`${tournament.end}T23:59:59Z`).getTime() + 86_400_000 < now().getTime();
      const loaded = await deps.cache.getOrLoad(`nhl:tournament:${id}:stats`, () => seasonCacheTtl(finished, 5 * 60_000), async () => {
        const matches = (await adapter.getTournamentMatches(id)).filter((match) => match.status === 'finished' || match.status === 'live' || match.status === 'intermission');
        const played: Match[] = [];
        const boxes: NonNullable<Match['boxscore']>[] = [];
        let cursor = 0;
        async function worker() {
          while (cursor < matches.length) {
            const match = matches[cursor];
            cursor += 1;
            if (!match) continue;
            try {
              const detail = await adapter.getGameDetail(match.id);
              if (detail.boxscore) {
                played.push(detail);
                boxes.push(detail.boxscore);
              }
            } catch {
              continue;
            }
          }
        }
        await Promise.all([worker(), worker(), worker(), worker()]);
        return aggregateBoxscores(boxes, tournament, played);
      });
      return loaded.value;
    },
  };
  return adapter;
}

export type NhlAdapter = SportAdapter & {
  getStatsTable(season?: string): Promise<StatsTable>;
  listTournaments(): Promise<Tournament[]>;
  getTournamentMatches(id: string): Promise<Match[]>;
  getTournamentStats(id: string): Promise<StatsTable>;
};
