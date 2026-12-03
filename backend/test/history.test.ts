import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  dateStripDays,
  defaultScheduleDate,
  FINISHED_SEASON_TTL_MS,
  filterMatchesByLeague,
  liigaSeasonList,
  liigaSeasonYear,
  matchCardView,
  scheduleRefreshMs,
  scheduleSections,
  seasonCacheTtl,
  type Match,
} from '@tulospalvelu/shared';
import { describe, expect, it } from 'vitest';
import { parseLiigaPlayer } from '../src/adapters/liigaPeople.js';
import { liigaStandingsUrl, createLiigaAdapter } from '../src/adapters/liiga.js';
import { createNhlAdapter, parseNhlStandingsPayload } from '../src/adapters/nhl.js';
import { parseNhlPlayer, parseNhlSeasonCatalog } from '../src/adapters/nhlPeople.js';
import { createPremierLeagueAdapter } from '../src/adapters/football.js';
import { TtlCache } from '../src/cache.js';
import { createLogoStore } from '../src/logos.js';

const now = () => new Date('2026-12-03T22:30:00Z');

function match(partial: Partial<Match> & Pick<Match, 'id' | 'status' | 'startUtc' | 'leagueId'>): Match {
  return {
    home: { teamId: `${partial.leagueId}:home`, score: partial.status === 'scheduled' ? null : 1 },
    away: { teamId: `${partial.leagueId}:away`, score: partial.status === 'scheduled' ? null : 0 },
    sourceUpdatedAt: '2026-12-03T12:00:00Z',
    stale: false,
    ...partial,
  };
}

describe('historical seasons', () => {
  it('keeps finished seasons for ten years and builds the Liiga list from 1975', () => {
    expect(seasonCacheTtl(true, 15 * 60_000)).toBe(FINISHED_SEASON_TTL_MS);
    expect(seasonCacheTtl(false, 15 * 60_000)).toBe(15 * 60_000);
    expect(FINISHED_SEASON_TTL_MS).toBeGreaterThan(9 * 365 * 24 * 60 * 60 * 1000);
    const seasons = liigaSeasonList(now());
    expect(seasons[0]).toMatchObject({ id: '2027', label: '2026-27', current: true, finished: false });
    expect(seasons.at(-1)).toMatchObject({ id: '1975', label: '1974-75', current: false, finished: true });
    expect(seasons.some((season) => season.id === '1974')).toBe(false);
    expect(liigaSeasonYear('20262027', now())).toBe(2027);
    expect(liigaSeasonYear('1975', now())).toBe(1975);
    expect(liigaSeasonYear(undefined, now())).toBe(2027);
  });

  it('reads the NHL season catalog end date instead of guessing a spring date', () => {
    const seasons = parseNhlSeasonCatalog(
      {
        seasons: [
          { id: 19171918, standingsStart: '1917-12-19', standingsEnd: '1918-03-06' },
          { id: 20262027, standingsStart: '2026-09-29', standingsEnd: '2026-12-02' },
        ],
      },
      now(),
    );
    expect(seasons[0]).toMatchObject({ id: '20262027', current: true, finished: false, end: '2026-12-02' });
    expect(seasons[1]).toMatchObject({ id: '19171918', current: false, finished: true, start: '1917-12-19', end: '1918-03-06' });
  });

  it('maps historical NHL ties and does not refetch a finished table after the short TTL', async () => {
    const row = parseNhlStandingsPayload({
      standings: [
        {
          teamAbbrev: { default: 'MTL' },
          teamName: { default: 'Montreal Canadiens' },
          teamCommonName: { default: 'Canadiens' },
          gamesPlayed: 22,
          wins: 13,
          losses: 9,
          ties: 0,
          points: 26,
          goalFor: 115,
          goalAgainst: 84,
        },
      ],
    }).rows[0];
    expect(row?.draws).toBe(0);
    expect(row?.teamId).toBe('nhl:MTL');

    const urls: string[] = [];
    let clock = 1_700_000_000_000;
    const cache = new TtlCache({ clock: () => clock });
    const logos = createLogoStore(async () => ({ body: Buffer.from(''), contentType: 'image/png' }));
    const adapter = createNhlAdapter({
      cache,
      logos,
      now,
      fetchJson: async (url) => {
        urls.push(url);
        if (url.endsWith('/standings/now')) return { standings: [] };
        if (url.endsWith('/standings-season')) {
          return {
            seasons: [
              { id: 19171918, standingsStart: '1917-12-19', standingsEnd: '1918-03-06' },
              { id: 20262027, standingsStart: '2026-09-29', standingsEnd: '2026-12-02' },
            ],
          };
        }
        if (url.endsWith('/standings/1918-03-06')) {
          return {
            standings: [
              {
                teamAbbrev: { default: 'MTL' },
                teamName: { default: 'Montreal Canadiens' },
                gamesPlayed: 22,
                wins: 13,
                losses: 9,
                ties: 0,
                points: 26,
                goalFor: 115,
                goalAgainst: 84,
              },
            ],
          };
        }
        throw new Error(`unexpected ${url}`);
      },
    });

    await adapter.getStandings();
    expect(urls).toEqual(['https://api-web.nhle.com/v1/standings/now']);
    const past = await adapter.getStandings('19171918');
    expect(past[0]?.teamId).toBe('nhl:MTL');
    expect(urls).toEqual([
      'https://api-web.nhle.com/v1/standings/now',
      'https://api-web.nhle.com/v1/standings-season',
      'https://api-web.nhle.com/v1/standings/1918-03-06',
    ]);
    clock += 20 * 60 * 1000;
    await adapter.getStandings('19171918');
    expect(urls.filter((url) => url.includes('1918-03-06'))).toHaveLength(1);
    await adapter.getStandings();
    expect(urls.filter((url) => url.endsWith('/standings/now'))).toHaveLength(2);
  });

  it('lists Liiga seasons without a network call and caches 1975 past the fresh TTL', async () => {
    const urls: string[] = [];
    let clock = 1_700_000_000_000;
    const cache = new TtlCache({ clock: () => clock });
    const logos = createLogoStore(async () => ({ body: Buffer.from(''), contentType: 'image/png' }));
    const adapter = createLiigaAdapter({
      cache,
      logos,
      now,
      fetchJson: async (url) => {
        urls.push(url);
        if (url === liigaStandingsUrl(1975) || url === liigaStandingsUrl(2027)) return { season: [] };
        throw new Error(`unexpected ${url}`);
      },
    });
    const seasons = await adapter.listSeasons();
    expect(urls).toEqual([]);
    expect(seasons[0]?.id).toBe('2027');
    expect(seasons.at(-1)?.id).toBe('1975');
    await adapter.getStandings('1975');
    clock += 20 * 60 * 1000;
    await adapter.getStandings('1975');
    await adapter.getStandings();
    expect(urls.filter((url) => url.includes('season=1975'))).toHaveLength(1);
    expect(urls.filter((url) => url.includes('season=2027'))).toHaveLength(1);
    await expect(createPremierLeagueAdapter().listSeasons()).resolves.toEqual([]);
  });

  it('keeps full career seasons and former clubs and drops pay fields', () => {
    const nhl = parseNhlPlayer({
      playerId: 7,
      firstName: 'A',
      lastName: 'B',
      position: 'C',
      salary: 1_000_000,
      capHit: 8_000_000,
      seasonTotals: [
        { gameTypeId: 2, season: 20232024, leagueAbbrev: 'NHL', teamName: { default: 'Maple Leafs' }, gamesPlayed: 10, goals: 4, assists: 6 },
        { gameTypeId: 2, season: 20192020, leagueAbbrev: 'NHL', teamName: { default: 'Sabres' }, gamesPlayed: 8, goals: 1, assists: 2 },
        { gameTypeId: 3, season: 20232024, leagueAbbrev: 'NHL', teamName: { default: 'Maple Leafs' }, gamesPlayed: 4, goals: 1, assists: 0 },
      ],
    });
    expect(nhl.profile.seasons.map((season) => `${season.season}:${season.teamName}`)).toEqual([
      '2023-24:Maple Leafs',
      '2019-20:Sabres',
    ]);
    const liiga = parseLiigaPlayer(
      {
        firstName: 'C',
        lastName: 'D',
        teams: { '2027': { position: 'H', slug: 'tappara', teamName: 'Tappara' } },
        historical: {
          regular: [
            { season: 2027, leagueName: 'Liiga', teamName: 'Tappara', playedGames: 20, goals: 8, assists: 9 },
            { season: 2018, leagueName: 'Liiga', teamName: 'HIFK', playedGames: 40, goals: 12, assists: 15 },
          ],
        },
      },
      '42',
    );
    expect(liiga.profile.seasons.map((season) => season.teamName)).toEqual(['Tappara', 'HIFK']);
    const serialized = JSON.stringify({ nhl: nhl.profile, liiga: liiga.profile });
    expect(serialized).not.toContain('salary');
    expect(serialized).not.toContain('capHit');
    expect(serialized).not.toContain('contractNote');
  });
});

describe('schedule board', () => {
  it('defaults to the Helsinki date across UTC midnight and describes the card without an extra tap', () => {
    expect(defaultScheduleDate(now())).toBe('2026-12-04');
    expect(dateStripDays('2026-12-04')).toEqual([
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
    ]);
    const live = match({ id: 'live', leagueId: 'nhl', status: 'live', startUtc: '2026-12-03T23:00:00Z', clock: { kind: 'countdown', period: 2, periodKind: 'regulation', seconds: 754, running: true, asOf: '2026-12-03T23:10:00Z' } });
    const paused = match({ id: 'pause', leagueId: 'liiga', status: 'intermission', startUtc: '2026-12-03T16:00:00Z' });
    const done = match({ id: 'done', leagueId: 'nhl', status: 'finished', startUtc: '2026-12-03T02:00:00Z' });
    const later = match({ id: 'later', leagueId: 'liiga', status: 'scheduled', startUtc: '2026-12-04T16:30:00Z' });
    expect(filterMatchesByLeague([live, paused], 'nhl').map((item) => item.id)).toEqual(['live']);
    expect(matchCardView(live).badge).toBe('LIVE');
    expect(matchCardView(live).awayScore).toBe('0');
    expect(matchCardView(paused)).toMatchObject({ badge: 'Erätauko', live: true });
    expect(matchCardView(done).badge).toBe('Päättynyt');
    expect(matchCardView(later)).toMatchObject({ badge: 'Alkaa', awayScore: '', homeScore: '' });
    expect(matchCardView(later).clock).toMatch(/\d{1,2}\.\d{2}/);
    const sections = scheduleSections([live, paused, done, later], ['nhl:home'], 'all');
    expect(sections.live.map((item) => item.id)).toEqual(['live', 'pause']);
    expect(sections.favorites.map((item) => item.id)).toEqual(['live', 'done']);
    expect(sections.leagues.find((group) => group.leagueId === 'nhl')?.matches.map((item) => item.id)).toEqual(['done']);
    expect(scheduleRefreshMs('2026-12-04', '2026-12-04', [later])).toBe(15_000);
    expect(scheduleRefreshMs('2026-12-01', '2026-12-04', [done])).toBe(false);
    expect(scheduleRefreshMs('2026-12-01', '2026-12-04', [live])).toBe(15_000);
  });
});

describe('pay fields stay out of the product', () => {
  it('does not mention salary or contract fields in source', () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (['node_modules', 'dist', '.git', '.expo', 'web-build', 'data'].includes(name)) continue;
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(name) && !name.endsWith('.test.ts')) files.push(full);
      }
    };
    for (const dir of ['packages', 'backend/src', 'mobile/src']) walk(path.join(root, dir));
    const banned = ['capHit', 'salary', 'contractNote', 'PlayerContract', 'readContract'];
    const offenders = files.filter((file) => {
      const source = readFileSync(file, 'utf8');
      return banned.some((word) => source.includes(word));
    });
    expect(offenders).toEqual([]);
  });
});
