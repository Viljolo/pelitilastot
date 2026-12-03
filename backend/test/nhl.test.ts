import { describe, expect, it } from 'vitest';
import { helsinkiYmd } from '@tulospalvelu/shared';
import {
  applyNhlBoxscore,
  createNhlAdapter,
  nhlScoreUrl,
  parseNhlLanding,
  parseNhlScorePayload,
  parseNhlStandingsPayload,
} from '../src/adapters/nhl.js';
import { TtlCache } from '../src/cache.js';
import { createLogoStore } from '../src/logos.js';
import { loadFixture } from './helpers.js';

const fetchedAt = '2026-12-03T08:30:00Z';

describe('NHL score adapter', () => {
  it('keeps only games whose start falls on the requested Helsinki date', () => {
    const previous = parseNhlScorePayload(loadFixture('nhl_score_now.json'), {
      helsinkiDate: '2026-12-03',
      fetchedAt,
    });
    const sameNhlDay = parseNhlScorePayload(loadFixture('nhl_score_20261203.json'), {
      helsinkiDate: '2026-12-03',
      fetchedAt,
    });
    expect(previous.map((match) => match.id)).toEqual(['nhl:2026020445', 'nhl:2026020446', 'nhl:2026020447']);
    expect(sameNhlDay).toEqual([]);
    expect(previous[0]?.awayTeam?.abbrev).toBe('TBL');
    expect(previous[0]?.homeTeam?.abbrev).toBe('MTL');
    expect(previous[0]?.away.score).toBe(2);
    expect(previous[0]?.home.score).toBe(1);
    expect(previous[0]?.status).toBe('finished');
    expect(previous.every((match) => helsinkiYmd(new Date(match.startUtc)) === '2026-12-03')).toBe(true);
  });

  it('places a late NHL start after Helsinki midnight on the next Finnish date', () => {
    const payload = structuredClone(loadFixture('nhl_score_20261203.json')) as {
      games: Array<Record<string, unknown>>;
    };
    payload.games[0].startTimeUTC = '2026-12-03T22:30:00Z';
    payload.games[1].startTimeUTC = '2026-12-03T21:30:00Z';
    const dec3 = parseNhlScorePayload(payload, { helsinkiDate: '2026-12-03', fetchedAt });
    const dec4 = parseNhlScorePayload(payload, { helsinkiDate: '2026-12-04', fetchedAt });
    expect(dec3.map((match) => match.id)).toContain(`nhl:${payload.games[1].id}`);
    expect(dec3.map((match) => match.id)).not.toContain(`nhl:${payload.games[0].id}`);
    expect(dec4.map((match) => match.id)).toContain(`nhl:${payload.games[0].id}`);
  });

  it('normalizes the shootout game, countdown clock fields and proxy logos', () => {
    const names = { UTA: { name: 'Utah Mammoth', shortName: 'Mammoth' }, WPG: { name: 'Winnipeg Jets', shortName: 'Jets' } };
    const matches = parseNhlScorePayload(loadFixture('nhl_score_now.json'), {
      helsinkiDate: '2026-12-03',
      fetchedAt,
      names,
    });
    const shootout = matches.find((match) => match.id === 'nhl:2026020447');
    expect(shootout?.outcome).toBe('shootout');
    expect(shootout?.home.score).toBe(6);
    expect(shootout?.away.score).toBe(5);
    expect(shootout?.homeTeam?.name).toBe('Utah Mammoth');
    expect(shootout?.homeTeam?.logoUrl).toBe('/v1/logo/nhl/UTA');
    expect(JSON.stringify(shootout)).not.toContain('assets.nhle.com');
    const goal = shootout?.events?.find((event) => event.type === 'goal');
    expect(goal && goal.type === 'goal' ? goal.scorer.name : '').toContain('Lowry');
  });

  it('reads landing goals, assists, penalties and boxscore shots', () => {
    const match = applyNhlBoxscore(parseNhlLanding(loadFixture('nhl_landing.json'), fetchedAt), loadFixture('nhl_boxscore.json'));
    expect(match.id).toBe('nhl:2026020447');
    expect(match.status).toBe('finished');
    expect(match.outcome).toBe('shootout');
    expect(match.home.score).toBe(6);
    expect(match.away.score).toBe(5);
    const goals = match.events?.filter((event) => event.type === 'goal') ?? [];
    const penalties = match.events?.filter((event) => event.type === 'penalty') ?? [];
    expect(goals.length).toBeGreaterThanOrEqual(11);
    const lowry = goals.find((event) => event.type === 'goal' && event.scorer.name.includes('Lowry'));
    expect(lowry && lowry.type === 'goal' ? lowry.assists.map((player) => player.name) : []).toContain('Neal Pionk');
    expect(lowry && lowry.type === 'goal' ? lowry.seconds : 0).toBe(4 * 60 + 5);
    expect(lowry && lowry.type === 'goal' ? lowry.strength : '').toBe('ev');
    expect(lowry && lowry.type === 'goal' ? lowry.score : []).toEqual([0, 1]);
    const hook = penalties.find((event) => event.type === 'penalty' && event.reason === 'Koukkaaminen');
    expect(hook && hook.type === 'penalty' ? hook.minutes : 0).toBe(2);
    expect(hook && hook.type === 'penalty' ? hook.player?.name : '').toBe('Mark Scheifele');
    expect(match.shots).toEqual({ home: 38, away: 30 });
    const homeGoals = (match.periodScores ?? []).reduce((sum, period) => sum + period.home, 0);
    const awayGoals = (match.periodScores ?? []).reduce((sum, period) => sum + period.away, 0);
    expect(homeGoals).toBe(6);
    expect(awayGoals).toBe(5);
    expect(match.periodScores?.map((period) => period.period)).toEqual([1, 2, 3, 4, 5]);
  });

  it('groups 32 standings rows by conference, division and wild card without inventing points', () => {
    const { rows, teams } = parseNhlStandingsPayload(loadFixture('nhl_standings_now.json'));
    expect(rows).toHaveLength(32);
    expect(teams).toHaveLength(32);
    const carolina = rows.find((row) => row.teamId === 'nhl:CAR');
    expect(carolina).toMatchObject({
      points: 45,
      played: 27,
      wins: 21,
      losses: 3,
      otLosses: 3,
      division: 'Metropolitan',
      conference: 'Eastern',
      divisionSequence: 1,
      zone: 'playoff',
    });
    const boston = rows.find((row) => row.teamId === 'nhl:BOS');
    expect(boston?.wildcardSequence).toBe(1);
    expect(boston?.zone).toBe('playoff');
    const vancouver = rows.find((row) => row.teamId === 'nhl:VAN');
    expect(vancouver?.zone).toBeNull();
    expect(teams.find((team) => team.id === 'nhl:TBL')?.name).toBe('Tampa Bay Lightning');
  });
});

describe('NHL adapter contract', () => {
  it('fetches the two Eastern dates around a Helsinki day and serves stale data when upstream fails', async () => {
    const urls: string[] = [];
    let failScores = false;
    const cache = new TtlCache();
    const logos = createLogoStore(async () => ({ body: Buffer.from(''), contentType: 'image/png' }));
    const adapter = createNhlAdapter({
      cache,
      logos,
      fetchJson: async (url) => {
        urls.push(url);
        if (url.includes('/standings/now')) return loadFixture('nhl_standings_now.json');
        if (failScores) throw new Error('upstream 500');
        if (url === nhlScoreUrl('2026-12-02')) return loadFixture('nhl_score_now.json');
        if (url === nhlScoreUrl('2026-12-03')) return loadFixture('nhl_score_20261203.json');
        throw new Error(`unexpected ${url}`);
      },
    });

    const first = await adapter.getGamesByDate('2026-12-03');
    expect(first).toHaveLength(3);
    expect(first.every((match) => match.stale === false)).toBe(true);
    expect(urls.filter((url) => url.includes('/score/'))).toEqual([
      'https://api-web.nhle.com/v1/score/2026-12-02',
      'https://api-web.nhle.com/v1/score/2026-12-03',
    ]);
    const enriched = first.find((match) => match.homeTeam?.abbrev === 'MTL');
    expect(enriched?.homeTeam?.name).toBe('Montréal Canadiens');

    failScores = true;
    cache.expire();
    const second = await adapter.getGamesByDate('2026-12-03');
    expect(second).toHaveLength(3);
    expect(second.every((match) => match.stale === true)).toBe(true);
    expect(second[0]?.sourceUpdatedAt).not.toBe('');
  });
});
