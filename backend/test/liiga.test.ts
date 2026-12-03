import { describe, expect, it } from 'vitest';
import { formatHelsinkiTime } from '@tulospalvelu/shared';
import {
  createLiigaAdapter,
  deriveLiigaClock,
  liigaGamesUrl,
  parseLiigaDetailPayload,
  parseLiigaGame,
  parseLiigaGamesPayload,
  parseLiigaStandingsPayload,
} from '../src/adapters/liiga.js';
import { TtlCache } from '../src/cache.js';
import { createLogoStore } from '../src/logos.js';
import { loadFixture } from './helpers.js';

const fetchedAt = '2026-12-03T16:00:00Z';
const periods = [
  { index: 1, category: 'NORMAL', startTime: 0, endTime: 1200, homeTeamGoals: 0, awayTeamGoals: 0 },
  { index: 2, category: 'NORMAL', startTime: 1200, endTime: 2400, homeTeamGoals: 0, awayTeamGoals: 0 },
  { index: 3, category: 'NORMAL', startTime: 2400, endTime: 3600, homeTeamGoals: 0, awayTeamGoals: 0 },
  { index: 4, category: 'OVERTIME', startTime: 3600, endTime: 3900, homeTeamGoals: 0, awayTeamGoals: 0 },
  { index: 5, category: 'WINNING_SHOT_COMPETITION', startTime: 3900, endTime: 3900, homeTeamGoals: 0, awayTeamGoals: 0 },
];

describe('Liiga games adapter', () => {
  it('reads a dated slate in Helsinki time without a formatted clock', () => {
    const today = parseLiigaGamesPayload(loadFixture('liiga_games_by_date.json'), {
      fetchedAt,
      helsinkiDate: '2026-12-03',
    });
    expect(today).toHaveLength(1);
    const game = today[0];
    expect(game?.id).toBe('liiga:2027:2701503');
    expect(game?.status).toBe('scheduled');
    expect(formatHelsinkiTime(game!.startUtc)).toBe('18.30');
    expect(game?.home.score).toBeNull();
    expect(game?.away.score).toBeNull();
    expect(game?.homeTeam?.name).toBe('Tappara');
    expect(game?.awayTeam?.name).toBe('JYP');
    expect(game?.venue).toBe('Tampereen Kansi Areena');
    expect(game?.homeTeam?.logoUrl?.startsWith('/v1/logo/liiga/')).toBe(true);
    expect(JSON.stringify(game)).not.toContain('cdn.builder.io');
    expect(JSON.stringify(game)).not.toContain('cacheUpdateDate');

    const yesterday = parseLiigaGamesPayload(loadFixture('liiga_games_by_date_yesterday.json'), {
      fetchedAt,
      helsinkiDate: '2026-12-02',
    });
    const first = yesterday[0];
    expect(first?.homeTeam?.name).toBe('Ässät');
    expect(first?.awayTeam?.name).toBe('JYP');
    expect(first?.home.score).toBe(1);
    expect(first?.away.score).toBe(3);
    expect(first?.status).toBe('finished');
    expect(first?.outcome).toBe('regulation');
    const hillis = first?.events?.find((event) => event.type === 'goal' && event.scorer.name === 'Cameron Hillis');
    expect(hillis && hillis.type === 'goal' ? hillis.assists.map((player) => player.name) : []).toEqual([
      'Ethan Prow',
      'Arttu Alasiurua',
    ]);
    expect(hillis && hillis.type === 'goal' ? hillis.strength : '').toBe('ev');
    expect(hillis && hillis.type === 'goal' ? hillis.period : 0).toBe(1);
    expect(hillis && hillis.type === 'goal' ? hillis.seconds : 0).toBe(885);
  });

  it('derives the period clock from gameTime when Liiga omits a clock string', () => {
    const live = deriveLiigaClock(
      {
        started: true,
        ended: false,
        gameTime: 1500,
        currentPeriod: 2,
        periods,
      },
      fetchedAt,
    );
    expect(live.intermission).toBe(false);
    expect(live.clock).toMatchObject({ kind: 'elapsed', period: 2, periodKind: 'regulation', seconds: 300, running: true });

    const intermission = deriveLiigaClock(
      { started: true, ended: false, gameTime: 1200, currentPeriod: 2, periods },
      fetchedAt,
    );
    expect(intermission.intermission).toBe(true);
    expect(intermission.clock?.running).toBe(false);

    const shootout = deriveLiigaClock(
      { started: true, ended: false, gameTime: 3900, currentPeriod: 5, periods },
      fetchedAt,
    );
    expect(shootout.intermission).toBe(false);
    expect(shootout.clock?.periodKind).toBe('shootout');
  });

  it('ignores an end timestamp that is earlier than start and tolerates missing fields', () => {
    const detail = parseLiigaDetailPayload(loadFixture('liiga_game_detail.json'), fetchedAt);
    expect(detail.id).toBe('liiga:2027:2701274');
    expect(detail.startUtc).toBe('2026-09-01T15:30:00Z');
    expect(detail.status).toBe('finished');
    expect(detail.home.score).toBe(1);
    expect(detail.away.score).toBe(4);
    expect(detail.homeTeam?.name).toBe('Jukurit');
    expect(detail.awayTeam?.name).toBe('HPK');
    const penalties = detail.events?.filter((event) => event.type === 'penalty') ?? [];
    expect(penalties.length).toBe(3);
    const highStick = penalties.find((event) => event.type === 'penalty' && event.reason === 'Korkea maila');
    expect(highStick && highStick.type === 'penalty' ? highStick.player?.name : '').toBe('Justin Addamo');
    expect(highStick && highStick.type === 'penalty' ? highStick.minutes : 0).toBe(2);
    const strengths = (detail.events ?? [])
      .filter((event) => event.type === 'goal')
      .map((event) => (event.type === 'goal' ? event.strength : ''));
    expect(strengths).toContain('pp');
    expect(strengths).toContain('en');

    const sparse = parseLiigaGame(
      {
        id: 9,
        season: 2027,
        start: '2026-12-03T16:30:00Z',
        end: '2026-12-03T10:00:00Z',
        started: false,
        ended: false,
        homeTeam: { teamId: 'a:tappara', teamName: 'Tappara', goals: null, goalEvents: null },
        awayTeam: { teamName: 'JYP', goals: null },
      },
      { fetchedAt },
    );
    expect(sparse?.status).toBe('scheduled');
    expect(sparse?.startUtc).toBe('2026-12-03T16:30:00Z');
    expect(sparse?.home.score).toBeNull();
    expect(sparse?.events).toBeUndefined();
  });

  it('reads standings points directly and does not require the result columns to sum to games played', () => {
    const { rows } = parseLiigaStandingsPayload(loadFixture('liiga_standings.json'));
    expect(rows.length).toBe(17);
    const lukko = rows.find((row) => row.teamId.endsWith('lukko'));
    expect(lukko?.points).toBe(61);
    expect(lukko?.played).toBe(27);
    expect(lukko?.rank).toBe(1);
    const summed =
      (lukko?.wins ?? 0) + (lukko?.otWins ?? 0) + (lukko?.losses ?? 0) + (lukko?.draws ?? 0) + (lukko?.otLosses ?? 0);
    expect(summed).not.toBe(lukko?.played);
    const sparse = parseLiigaStandingsPayload({ season: [{ teamName: 'X', ranking: 4 }] });
    expect(sparse.rows[0]).toMatchObject({ points: 0, played: 0, rank: 4, teamId: 'liiga:X' });
  });
});

describe('Liiga adapter URLs', () => {
  it('requests only the dated games feed, never the full-season payload', async () => {
    const urls: string[] = [];
    const adapter = createLiigaAdapter({
      cache: new TtlCache(),
      logos: createLogoStore(async () => ({ body: Buffer.from(''), contentType: 'image/png' })),
      now: () => new Date('2026-12-03T12:00:00Z'),
      fetchJson: async (url) => {
        urls.push(url);
        if (url.includes('playoffs')) return { games: [] };
        if (url.includes('/games?')) return loadFixture('liiga_games_by_date.json');
        throw new Error(url);
      },
    });
    const matches = await adapter.getGamesByDate('2026-12-03');
    expect(matches).toHaveLength(1);
    expect(urls).toContain(liigaGamesUrl(2027, '2026-12-03', 'runkosarja'));
    expect(urls).toContain(liigaGamesUrl(2027, '2026-12-03', 'playoffs'));
    expect(urls.some((url) => url.includes('/games?') && !url.includes('date='))).toBe(false);
    expect(urls.some((url) => url.endsWith('/games') || url.endsWith('/games?tournament=runkosarja&season=2027'))).toBe(
      false,
    );
  });
});
