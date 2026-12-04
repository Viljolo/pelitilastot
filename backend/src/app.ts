import { helsinkiYmd, type LeagueId } from '@tulospalvelu/shared';
import Fastify, { type FastifyInstance } from 'fastify';
import { Phase2Error } from './adapters/football.js';
import { TtlCache } from './cache.js';
import { createBinaryFetcher, createHttpFetcher, type BinaryFetcher, type JsonFetcher } from './http.js';
import { createLogoStore } from './logos.js';
import { createService, HttpError, parseDate, parseLeagueList } from './service.js';

export interface AppOptions {
  fetchJson?: JsonFetcher;
  fetchBinary?: BinaryFetcher;
  cacheDir?: string;
  logger?: boolean;
}

function wantsMock(query: string | undefined): boolean {
  return query === 'live' || process.env.MOCK_LIVE === '1';
}

export async function buildApp(opts: AppOptions = {}): Promise<FastifyInstance> {
  const fetchJson = opts.fetchJson ?? createHttpFetcher();
  const fetchBinary = opts.fetchBinary ?? createBinaryFetcher();
  const cache = new TtlCache({ dir: opts.cacheDir });
  const logos = createLogoStore(fetchBinary);
  const service = createService({ fetchJson, cache, logos });

  const app = Fastify({
    logger: opts.logger
      ? {
          level: process.env.LOG_LEVEL || 'info',
          serializers: {
            req(request) {
              return { method: request.method, url: request.url };
            },
          },
        }
      : false,
    });

  app.addHook('onRequest', async (request, reply) => {
    reply.header('access-control-allow-origin', '*');
    reply.header('access-control-allow-methods', 'GET, OPTIONS');
    reply.header('access-control-allow-headers', 'accept, content-type');
    if (!request.url.startsWith('/v1/logo/')) {
      reply.header('cache-control', 'no-store');
    }
  });

  app.addHook('onSend', async (_request, reply, payload) => {
    reply.removeHeader('set-cookie');
    return payload;
  });

  app.setErrorHandler((error, request, reply) => {
    const known = error instanceof HttpError || error instanceof Phase2Error ? error : undefined;
    const status = known?.statusCode ?? 500;
    const message = known?.message ?? 'Tulospalvelu ei saanut tietoja juuri nyt.';
    if (status >= 500 && opts.logger) request.log.error({ msg: message }, 'request failed');
    reply.code(status).send({ error: status === 501 ? 'phase2' : status === 404 ? 'not_found' : 'upstream', message });
  });

  app.options('/*', async (_request, reply) => reply.code(204).send());

  app.get('/v1/health', async () => ({
    ok: true,
    service: 'tulospalvelu',
    time: new Date().toISOString(),
    leagues: ['liiga', 'nhl'],
    phase2: ['premier-league', 'veikkausliiga'],
    cookies: false,
  }));

  app.get('/v1/matches', async (request) => {
    const query = request.query as { date?: string; leagues?: string; mock?: string };
    const date = parseDate(query.date, helsinkiYmd());
    const leagues = parseLeagueList(query.leagues);
    return service.matches(date, leagues, wantsMock(query.mock));
  });

  app.get('/v1/live', async (request) => {
    const query = request.query as { date?: string; leagues?: string; mock?: string };
    const date = parseDate(query.date, helsinkiYmd());
    const leagues = parseLeagueList(query.leagues);
    return service.live(date, leagues, wantsMock(query.mock));
  });

  app.get('/v1/matches/:leagueId/:matchId', async (request) => {
    const params = request.params as { leagueId: string; matchId: string };
    const query = request.query as { mock?: string };
    const matchId = `${params.leagueId}:${decodeURIComponent(params.matchId)}`;
    return service.matchDetail(matchId, wantsMock(query.mock));
  });

  app.get('/v1/seasons/:leagueId', async (request) => {
    const { leagueId } = request.params as { leagueId: LeagueId };
    return service.seasons(leagueId);
  });

  app.get('/v1/standings/:leagueId', async (request) => {
    const { leagueId } = request.params as { leagueId: LeagueId };
    const season = (request.query as { season?: string }).season;
    return service.standings(leagueId, season);
  });

  app.get('/v1/teams', async (request) => {
    const query = request.query as { leagues?: string };
    return service.teams(parseLeagueList(query.leagues));
  });

  app.get('/v1/teams/:leagueId/:teamKey', async (request) => {
    const params = request.params as { leagueId: string; teamKey: string };
    const season = (request.query as { season?: string }).season;
    return service.team(`${params.leagueId}:${decodeURIComponent(params.teamKey)}`, season);
  });

  app.get('/v1/players/:leagueId/:playerId', async (request) => {
    const params = request.params as { leagueId: string; playerId: string };
    return service.player(`${params.leagueId}:${decodeURIComponent(params.playerId)}`);
  });

  app.get('/v1/leaders/:leagueId', async (request) => {
    const { leagueId } = request.params as { leagueId: LeagueId };
    return service.leaders(leagueId);
  });

  app.get('/v1/stats/:leagueId', async (request) => {
    const { leagueId } = request.params as { leagueId: LeagueId };
    const season = (request.query as { season?: string }).season;
    return service.stats(leagueId, season);
  });

  app.get('/v1/intl', async () => service.tournaments());

  app.get('/v1/intl/:id/matches', async (request) => {
    const { id } = request.params as { id: string };
    return service.tournamentMatches(id);
  });

  app.get('/v1/intl/:id/stats', async (request) => {
    const { id } = request.params as { id: string };
    return service.tournamentStats(id);
  });

  app.get('/v1/player-photo/:leagueId/:playerId', async (request, reply) => {
    const params = request.params as { leagueId: string; playerId: string };
    const raw = decodeURIComponent(params.playerId);
    const key = `player:${params.leagueId}:${raw}`;
    if (!logos.has(key)) await service.player(`${params.leagueId}:${raw}`).catch(() => undefined);
    const photo = await logos.read(key);
    if (!photo) return reply.code(404).send({ error: 'not_found', message: 'Kuvaa ei löydy.' });
    reply.header('content-type', photo.contentType);
    reply.header('cache-control', 'public, max-age=86400');
    return reply.send(photo.body);
  });

  app.get('/v1/logo/:leagueId/:teamKey', async (request, reply) => {
    const params = request.params as { leagueId: LeagueId; teamKey: string };
    const teamId = `${params.leagueId}:${decodeURIComponent(params.teamKey)}`;
    if (!logos.has(teamId)) await service.warmLogos(params.leagueId);
    const logo = await logos.read(teamId);
    if (!logo) return reply.code(404).send({ error: 'not_found', message: 'Logoa ei löydy.' });
    reply.header('content-type', logo.contentType);
    reply.header('cache-control', 'public, max-age=86400');
    return reply.send(logo.body);
  });

  return app;
}
