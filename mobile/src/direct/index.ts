import { helsinkiYmd, type LeagueId } from '@tulospalvelu/shared';
import { TtlCache, type CacheStorage } from './cache';
import { createHttpFetcher, type JsonFetcher } from './http';
import { createLogoStore } from './logos';
import { createService, parseDate, parseLeagueList } from './service';

/**
 * Runs the same NHL (api-web.nhle.com) and Liiga (liiga.fi) adapters as the
 * backend, but on the device, so the app works without the Fastify proxy.
 * Answers the same /v1/... paths the proxy serves.
 */
export function createDirectApi(opts: { fetchJson?: JsonFetcher; storage?: CacheStorage; now?: () => Date } = {}) {
  const logos = createLogoStore();
  const cache = new TtlCache({ storage: opts.storage });
  const now = opts.now ?? (() => new Date());
  const service = createService({ fetchJson: opts.fetchJson ?? createHttpFetcher(), cache, logos, now });
  const warmed = new Map<string, number>();

  function upstreamFor(path: string): string | undefined {
    const logo = path.match(/^\/v1\/logo\/([^/]+)\/(.+)$/);
    if (logo) return logos.url(`${logo[1]}:${decodeURIComponent(logo[2] ?? '')}`);
    const photo = path.match(/^\/v1\/player-photo\/([^/]+)\/(.+)$/);
    if (photo) return logos.url(`player:${photo[1]}:${decodeURIComponent(photo[2] ?? '')}`);
    return undefined;
  }

  function unresolvedLeagues(value: unknown, out = new Set<string>()): Set<string> {
    if (Array.isArray(value)) {
      for (const item of value) unresolvedLeagues(item, out);
    } else if (value && typeof value === 'object') {
      for (const [key, inner] of Object.entries(value)) {
        if (key === 'logoUrl' && typeof inner === 'string' && inner.startsWith('/v1/logo/') && !upstreamFor(inner)) {
          out.add(inner.split('/')[3] ?? '');
        } else if (inner && typeof inner === 'object') unresolvedLeagues(inner, out);
      }
    }
    return out;
  }

  function resolveUrls<T>(value: T): T {
    if (Array.isArray(value)) return value.map((item) => resolveUrls(item)) as T;
    if (!value || typeof value !== 'object') return value;
    const copy: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      if ((key === 'logoUrl' || key === 'headshotUrl') && typeof inner === 'string' && inner.startsWith('/v1/')) {
        copy[key] = upstreamFor(inner) ?? inner;
      } else copy[key] = resolveUrls(inner);
    }
    return copy as T;
  }

  async function withUrls<T>(value: T): Promise<T> {
    const missing = [...unresolvedLeagues(value)].filter((league) => league === 'nhl' || league === 'liiga');
    const toWarm = missing.filter((league) => Date.now() - (warmed.get(league) ?? 0) > 10 * 60_000);
    if (toWarm.length) {
      for (const league of toWarm) warmed.set(league, Date.now());
      await Promise.all(toWarm.map((league) => service.warmLogos(league as LeagueId).catch(() => undefined)));
    }
    return resolveUrls(value);
  }

  async function route(path: string): Promise<unknown> {
    // Plain string parsing: React Native's URL polyfill lacks full searchParams support.
    const [pathname = '', search = ''] = path.split('?');
    const parts = pathname.split('/').filter(Boolean).map((part) => decodeURIComponent(part));
    const params = new Map<string, string>();
    for (const pair of search.split('&')) {
      if (!pair) continue;
      const [rawKey = '', rawValue = ''] = pair.split('=');
      params.set(decodeURIComponent(rawKey), decodeURIComponent(rawValue.replace(/\+/g, ' ')));
    }
    const query = { get: (name: string) => params.get(name) ?? null };
    const today = helsinkiYmd(now());
    const season = query.get('season') ?? undefined;
    const [, resource, leagueId, key] = parts;
    switch (resource) {
      case 'matches':
        if (leagueId && key) return service.matchDetail(`${leagueId}:${key}`, false);
        return service.matches(parseDate(query.get('date'), today), parseLeagueList(query.get('leagues')), false);
      case 'live':
        return service.live(parseDate(query.get('date'), today), parseLeagueList(query.get('leagues')), false);
      case 'standings':
        return service.standings(leagueId as LeagueId, season);
      case 'seasons':
        return service.seasons(leagueId as LeagueId);
      case 'teams':
        if (leagueId && key) return service.team(`${leagueId}:${key}`, season);
        return service.teams(parseLeagueList(query.get('leagues')));
      case 'players':
        return service.player(`${leagueId}:${key}`);
      case 'leaders':
        return service.leaders(leagueId as LeagueId);
      case 'stats':
        return service.stats(leagueId as LeagueId, season);
      case 'intl':
        if (!leagueId) return service.tournaments();
        if (key === 'matches') return service.tournamentMatches(leagueId);
        if (key === 'stats') return service.tournamentStats(leagueId);
        throw new Error('Tuntematon turnausreitti');
      default:
        throw new Error(`Tuntematon reitti ${pathname}`);
    }
  }

  return {
    async get<T>(path: string): Promise<T> {
      return (await withUrls(await route(path))) as T;
    },
    resolve(url?: string | null): string | undefined {
      if (!url) return undefined;
      if (url.startsWith('https://')) return url;
      if (url.startsWith('/v1/')) return upstreamFor(url);
      return undefined;
    },
  };
}

export type DirectApi = ReturnType<typeof createDirectApi>;
