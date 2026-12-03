import type { SeasonOption } from './types.js';
import { helsinkiYmd, liigaSeasonEndingYear, seasonLabelFromSpan } from './time.js';

/** Finished seasons do not change. Keep them on disk for ten years instead of refetching. */
export const FINISHED_SEASON_TTL_MS = 10 * 365 * 24 * 60 * 60 * 1000;

/** Verified against liiga.fi/api/v2 on 2026-12-03: 1975 returns a table, 1974 and earlier return an empty object. */
export const LIIGA_FIRST_STANDINGS_SEASON = 1975;

export function seasonCacheTtl(finished: boolean, freshMs: number): number {
  return finished ? FINISHED_SEASON_TTL_MS : freshMs;
}

export function liigaSeasonList(now: Date = new Date()): SeasonOption[] {
  const current = liigaSeasonEndingYear(helsinkiYmd(now));
  const seasons: SeasonOption[] = [];
  for (let year = current; year >= LIIGA_FIRST_STANDINGS_SEASON; year -= 1) {
    seasons.push({
      id: String(year),
      label: seasonLabelFromSpan(year),
      current: year === current,
      finished: year < current,
    });
  }
  return seasons;
}

export function liigaSeasonYear(season: string | undefined, now: Date = new Date()): number {
  const current = liigaSeasonEndingYear(helsinkiYmd(now));
  if (!season) return current;
  if (/^\d{8}$/.test(season)) return Number(season.slice(4));
  const year = Number(season);
  return Number.isFinite(year) && year > 1900 ? year : current;
}
