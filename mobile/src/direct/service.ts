import {
  addCalendarDays,
  helsinkiYmd,
  LEAGUES,
  liigaSeasonYear,
  nhlSeasonId,
  sortMatches,
  type LeagueId,
  type Match,
  type SportAdapter,
  type StandingRow,
  type Team,
  type TeamFixture,
  type TeamProfile,
} from '@tulospalvelu/shared';
import { createLiigaAdapter } from './adapters/liiga.js';
import { createNhlAdapter } from './adapters/nhl.js';
import { createPremierLeagueAdapter, createVeikkausliigaAdapter, Phase2Error } from './adapters/football.js';
import type { TtlCache } from './cache.js';
import type { JsonFetcher } from './http.js';
import type { LogoStore } from './logos.js';
import { buildSimulatedMatches, simulatedMatchById } from './mockLive.js';

export class HttpError extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

const ENABLED: LeagueId[] = ['liiga', 'nhl', 'premier-league', 'veikkausliiga'];

export function createService(deps: { fetchJson: JsonFetcher; cache: TtlCache; logos: LogoStore; now?: () => Date }) {
  const now = deps.now ?? (() => new Date());
  const nhl = createNhlAdapter(deps);
  const adapters: Record<LeagueId, SportAdapter> = {
    nhl,
    liiga: createLiigaAdapter(deps),
    'premier-league': createPremierLeagueAdapter(),
    veikkausliiga: createVeikkausliigaAdapter(),
  };

  function teamsOf(matches: Match[]): Team[] {
    const map = new Map<string, Team>();
    for (const match of matches) {
      if (match.homeTeam) map.set(match.homeTeam.id, match.homeTeam);
      if (match.awayTeam) map.set(match.awayTeam.id, match.awayTeam);
    }
    return [...map.values()];
  }

  async function day(date: string, leagues: LeagueId[], mock: boolean) {
    const warnings: string[] = [];
    const matches: Match[] = [];
    let stale = false;
    let newest = now().toISOString();
    for (const leagueId of leagues) {
      const adapter = adapters[leagueId];
      try {
        const rows = await adapter.getGamesByDate(date);
        if (rows.some((row) => row.stale)) stale = true;
        for (const row of rows) {
          if (row.sourceUpdatedAt > newest) newest = row.sourceUpdatedAt;
        }
        matches.push(...rows);
      } catch (error) {
        if (error instanceof Phase2Error) throw error;
        warnings.push(`${LEAGUES[leagueId].name} ei vastannut`);
      }
    }
    if (mock && date === helsinkiYmd(now())) matches.push(...buildSimulatedMatches(date, now().getTime()));
    if (matches.length === 0 && warnings.length === leagues.length && leagues.length > 0) {
      throw new HttpError(502, 'Tulospalvelu ei saanut tietoja juuri nyt.');
    }
    const sorted = sortMatches(matches);
    return {
      date,
      matches: sorted,
      teams: teamsOf(sorted),
      fetchedAt: newest,
      stale,
      warnings,
    };
  }

  return {
    adapters,
    async matches(date: string, leagues: LeagueId[], mock: boolean) {
      return day(date, leagues, mock);
    },
    async live(date: string, leagues: LeagueId[], mock: boolean) {
      const payload = await day(date, leagues, mock);
      const liveMatches = payload.matches.filter((match) => match.status === 'live' || match.status === 'intermission');
      const next = payload.matches.find((match) => match.status === 'scheduled') ?? null;
      return { ...payload, matches: liveMatches, next };
    },
    async matchDetail(matchId: string, mock: boolean) {
      if (matchId.includes(':sim:')) {
        const date = helsinkiYmd(now());
        const simulated = simulatedMatchById(matchId, date, now().getTime());
        if (!simulated) throw new HttpError(404, 'Ottelua ei löydy.');
        return { match: simulated, teams: teamsOf([simulated]), fetchedAt: simulated.sourceUpdatedAt, stale: false };
      }
      const leagueId = matchId.split(':')[0] as LeagueId;
      const adapter = adapters[leagueId];
      if (!adapter) throw new HttpError(404, 'Sarjaa ei löydy.');
      try {
        const match = await adapter.getGameDetail(matchId);
        return {
          match,
          teams: teamsOf([match]),
          fetchedAt: match.sourceUpdatedAt,
          stale: match.stale,
        };
      } catch (error) {
        if (error instanceof Phase2Error || error instanceof HttpError) throw error;
        throw new HttpError(502, 'Ottelun tietoja ei saatu juuri nyt.');
      }
    },
    async seasons(leagueId: LeagueId) {
      const adapter = adapters[leagueId];
      if (!adapter) throw new HttpError(404, 'Sarjaa ei löydy.');
      try {
        const seasons = await adapter.listSeasons();
        return { leagueId, seasons, fetchedAt: now().toISOString() };
      } catch (error) {
        if (error instanceof Phase2Error) throw error;
        throw new HttpError(502, 'Kausilistaa ei saatu juuri nyt.');
      }
    },
    async standings(leagueId: LeagueId, season?: string) {
      const adapter = adapters[leagueId];
      if (!adapter) throw new HttpError(404, 'Sarjaa ei löydy.');
      try {
        const [rows, known] = await Promise.all([adapter.getStandings(season), adapter.getTeams()]);
        const byId = new Map(known.map((team) => [team.id, team]));
        const teams = rows.map((row) => byId.get(row.teamId) ?? teamStub(leagueId, row.teamId));
        const league = LEAGUES[leagueId];
        return {
          leagueId,
          season: season ?? null,
          name: league.name,
          sport: league.sport,
          structure: league.structure,
          rows: rows satisfies StandingRow[],
          teams,
          fetchedAt: now().toISOString(),
          stale: false,
        };
      } catch (error) {
        if (error instanceof Phase2Error) throw error;
        throw new HttpError(502, 'Sarjataulukkoa ei saatu juuri nyt.');
      }
    },
    async teams(leagues: LeagueId[]) {
      const teams: Team[] = [];
      const warnings: string[] = [];
      for (const leagueId of leagues) {
        try {
          teams.push(...(await adapters[leagueId].getTeams()));
        } catch (error) {
          if (error instanceof Phase2Error) throw error;
          warnings.push(`${LEAGUES[leagueId].name} ei vastannut`);
        }
      }
      return { teams, warnings };
    },
    async player(playerId: string) {
      const leagueId = playerId.split(':')[0] as LeagueId;
      const adapter = adapters[leagueId];
      if (!adapter) throw new HttpError(404, 'Pelaajaa ei löydy.');
      try {
        const player = await adapter.getPlayer(playerId);
        return { player, fetchedAt: now().toISOString(), stale: false };
      } catch (error) {
        if (error instanceof Phase2Error || error instanceof HttpError) throw error;
        throw new HttpError(404, 'Pelaajaa ei löydy.');
      }
    },
    async leaders(leagueId: LeagueId) {
      const adapter = adapters[leagueId];
      if (!adapter) throw new HttpError(404, 'Sarjaa ei löydy.');
      try {
        const board = await adapter.getLeaders();
        return { ...board, fetchedAt: now().toISOString(), stale: false };
      } catch (error) {
        if (error instanceof Phase2Error) throw error;
        throw new HttpError(502, 'Pistepörssiä ei saatu juuri nyt.');
      }
    },
    async team(teamId: string, season?: string) {
      const leagueId = teamId.split(':')[0] as LeagueId;
      const adapter = adapters[leagueId];
      if (!adapter) throw new HttpError(404, 'Joukkuetta ei löydy.');
      try {
        const profile = await adapter.getTeamProfile(teamId, season);
        const current =
          !season ||
          (leagueId === 'liiga' && liigaSeasonYear(season, now()) === liigaSeasonYear(undefined, now())) ||
          (leagueId === 'nhl' && season === nhlSeasonId(now()));
        if (current && profile.recent.length === 0 && profile.upcoming.length === 0) {
          const filled = await nearbyFixtures(adapter, teamId, now());
          return { team: { ...profile, recent: filled.recent, upcoming: filled.upcoming }, fetchedAt: now().toISOString(), stale: false };
        }
        return { team: profile, fetchedAt: now().toISOString(), stale: false };
      } catch (error) {
        if (error instanceof Phase2Error || error instanceof HttpError) throw error;
        throw new HttpError(404, 'Joukkuetta ei löydy.');
      }
    },
    async stats(leagueId: LeagueId, season?: string) {
      const adapter = adapters[leagueId];
      if (!adapter?.getStatsTable) throw new HttpError(404, 'Tilastoja ei löydy.');
      try {
        const table = await adapter.getStatsTable(season);
        return { table, fetchedAt: now().toISOString(), stale: false };
      } catch (error) {
        if (error instanceof Phase2Error) throw error;
        throw new HttpError(502, 'Tilastoja ei saatu juuri nyt.');
      }
    },
    async tournaments() {
      return { tournaments: await nhl.listTournaments(), fetchedAt: now().toISOString() };
    },
    async tournamentMatches(id: string) {
      try {
        const matches = await nhl.getTournamentMatches(id);
        return { matches, teams: teamsOf(matches), fetchedAt: now().toISOString(), stale: false };
      } catch {
        throw new HttpError(502, 'Turnauksen otteluita ei saatu juuri nyt.');
      }
    },
    async tournamentStats(id: string) {
      try {
        const table = await nhl.getTournamentStats(id);
        return { table, fetchedAt: now().toISOString(), stale: false };
      } catch {
        throw new HttpError(502, 'Turnauksen tilastoja ei saatu juuri nyt.');
      }
    },
    async warmLogos(leagueId: LeagueId) {
      const adapter = adapters[leagueId];
      if (!adapter) return;
      await adapter.getTeams().catch(() => undefined);
      await adapter.getGamesByDate(helsinkiYmd(now())).catch(() => undefined);
    },
  };
}

export function parseLeagueList(value: unknown, fallback: LeagueId[] = ['liiga', 'nhl']): LeagueId[] {
  if (typeof value !== 'string' || !value.trim()) return fallback;
  const ids = value
    .split(',')
    .map((item) => item.trim())
    .filter((item): item is LeagueId => ENABLED.includes(item as LeagueId));
  return ids.length ? ids : fallback;
}

function fixtureOf(match: Match, teamId: string): TeamFixture {
  const home = match.home.teamId === teamId;
  const started = match.status === 'finished' || match.status === 'live' || match.status === 'intermission';
  return {
    matchId: match.id,
    startUtc: match.startUtc,
    status: match.status,
    opponent: (home ? match.awayTeam?.name : match.homeTeam?.name) || 'Vastustaja',
    home,
    goalsFor: started ? (home ? match.home.score : match.away.score) : null,
    goalsAgainst: started ? (home ? match.away.score : match.home.score) : null,
  };
}

async function nearbyFixtures(adapter: SportAdapter, teamId: string, now: Date): Promise<Pick<TeamProfile, 'recent' | 'upcoming'>> {
  const today = helsinkiYmd(now);
  const dates = Array.from({ length: 15 }, (_, index) => addCalendarDays(today, index - 7));
  const matches: Match[] = [];
  let cursor = 0;
  async function worker() {
    while (cursor < dates.length) {
      const date = dates[cursor];
      cursor += 1;
      if (!date) continue;
      try {
        matches.push(...(await adapter.getGamesByDate(date)));
      } catch {
        continue;
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  const mine = matches
    .filter((match) => match.home.teamId === teamId || match.away.teamId === teamId)
    .sort((a, b) => a.startUtc.localeCompare(b.startUtc));
  return {
    recent: mine.filter((match) => match.status === 'finished').slice(-5).reverse().map((match) => fixtureOf(match, teamId)),
    upcoming: mine
      .filter((match) => match.status === 'scheduled' || match.status === 'live' || match.status === 'intermission')
      .slice(0, 5)
      .map((match) => fixtureOf(match, teamId)),
  };
}

function teamStub(leagueId: LeagueId, teamId: string): Team {
  const key = teamId.split(':').slice(1).join(':');
  return {
    id: teamId,
    leagueId,
    name: key,
    shortName: key,
    abbrev: key,
    logoUrl: `/v1/logo/${leagueId}/${encodeURIComponent(key)}`,
  };
}

export function parseDate(value: unknown, today: string): string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : today;
}

export type ScoresService = ReturnType<typeof createService>;
