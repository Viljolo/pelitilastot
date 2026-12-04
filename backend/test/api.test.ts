import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InjectOptions } from 'fastify';
import { buildApp } from '../src/app.js';
import type { JsonFetcher } from '../src/http.js';
import { loadFixture } from './helpers.js';

function fixtureFetcher(): JsonFetcher {
  return async (url: string) => {
    if (url.includes('/standings/now')) return loadFixture('nhl_standings_now.json');
    if (url.includes('/score/2026-12-02')) return loadFixture('nhl_score_now.json');
    if (url.includes('/score/')) return loadFixture('nhl_score_20261203.json');
    if (url.includes('gamecenter') && url.includes('landing')) return loadFixture('nhl_landing.json');
    if (url.includes('boxscore')) return loadFixture('nhl_boxscore.json');
    if (url.includes('liiga.fi') && url.includes('/standings')) return loadFixture('liiga_standings.json');
    if (url.includes('liiga.fi') && url.includes('/games/')) return loadFixture('liiga_game_detail.json');
    if (url.includes('liiga.fi') && url.includes('date=2026-12-02')) return loadFixture('liiga_games_by_date_yesterday.json');
    if (url.includes('liiga.fi') && url.includes('playoffs')) return { games: [] };
    if (url.includes('liiga.fi') && url.includes('/games?')) return loadFixture('liiga_games_by_date.json');
    throw new Error(`unexpected ${url}`);
  };
}

async function app() {
  return buildApp({
    fetchJson: fixtureFetcher(),
    fetchBinary: async (url) => {
      if (!url.startsWith('https://')) throw new Error('refused');
      return { body: Buffer.from('logo-bytes'), contentType: 'image/svg+xml' };
    },
  });
}

function cookiesOf(headers: Record<string, unknown>) {
  return headers['set-cookie'] ?? headers['Set-Cookie'];
}

describe('HTTP API', () => {
  it('emits no Set-Cookie header on any route', async () => {
    const server = await app();
    const requests: InjectOptions[] = [
      { method: 'GET', url: '/v1/health' },
      { method: 'GET', url: '/v1/matches?date=2026-12-03&leagues=nhl,liiga' },
      { method: 'GET', url: '/v1/live?date=2026-12-03&mock=live' },
      { method: 'GET', url: '/v1/standings/nhl' },
      { method: 'GET', url: '/v1/standings/liiga' },
      { method: 'GET', url: '/v1/standings/premier-league' },
      { method: 'GET', url: '/v1/teams?leagues=liiga,nhl' },
      { method: 'GET', url: '/v1/matches/nhl/2026020447' },
      { method: 'GET', url: '/v1/matches/liiga/2027%3A2701274' },
      { method: 'OPTIONS', url: '/v1/matches' },
    ];
    for (const request of requests) {
      const response = await server.inject(request);
      expect(response.statusCode, request.url).toBeLessThan(500);
      expect(cookiesOf(response.headers), request.url).toBeUndefined();
    }
    await server.close();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns normalized matches, proxy logos and simulated live games', async () => {
    // Simulated games only appear on "today", so pin the clock to the fixture date.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-03T16:00:00Z'));
    const server = await app();
    const response = await server.inject({ method: 'GET', url: '/v1/matches?date=2026-12-03&mock=live' });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.matches.some((match: { id: string }) => match.id === 'liiga:2027:2701503')).toBe(true);
    expect(body.matches.some((match: { id: string }) => match.id === 'nhl:2026020445')).toBe(true);
    expect(body.matches.some((match: { simulated?: boolean }) => match.simulated === true)).toBe(true);
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain('assets.nhle.com');
    expect(serialized).not.toContain('cdn.builder.io');
    expect(serialized).not.toContain('liiga.fi');
    expect(serialized).not.toContain('api-web.nhle.com');
    const live = await server.inject({ method: 'GET', url: '/v1/live?date=2026-12-03&mock=live' });
    const liveBody = live.json();
    expect(liveBody.matches.every((match: { status: string }) => match.status === 'live' || match.status === 'intermission')).toBe(
      true,
    );
    expect(liveBody.matches.length).toBeGreaterThan(0);
    await server.close();
  });

  it('proxies a team logo without sending the client upstream', async () => {
    const seen: string[] = [];
    const server = await buildApp({
      fetchJson: fixtureFetcher(),
      fetchBinary: async (url) => {
        seen.push(url);
        return { body: Buffer.from('PNG'), contentType: 'image/png' };
      },
    });
    await server.inject({ method: 'GET', url: '/v1/standings/nhl' });
    const logo = await server.inject({ method: 'GET', url: '/v1/logo/nhl/CAR' });
    expect(logo.statusCode).toBe(200);
    expect(logo.headers['content-type']).toContain('image/png');
    expect(logo.body).toBe('PNG');
    expect(seen[0]).toContain('assets.nhle.com');
    expect(cookiesOf(logo.headers)).toBeUndefined();
    await server.close();
  });

  it('answers phase 2 detail with a clear status and keeps standings empty', async () => {
    const server = await app();
    const detail = await server.inject({ method: 'GET', url: '/v1/matches/premier-league/123' });
    expect(detail.statusCode).toBe(501);
    expect(detail.json().message).toContain('Valioliiga tulee vaiheessa 2');
    const table = await server.inject({ method: 'GET', url: '/v1/standings/veikkausliiga' });
    expect(table.statusCode).toBe(200);
    expect(table.json().rows).toEqual([]);
    await server.close();
  });
});
