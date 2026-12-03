import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  describeEvent,
  formatCountdown,
  formatFinnishDate,
  groupNhlStandings,
  sortMatches,
  type Match,
  type MatchEvent,
} from '@tulospalvelu/shared';
import { createPremierLeagueAdapter, createVeikkausliigaAdapter } from '../src/adapters/football.js';
import { parseNhlStandingsPayload } from '../src/adapters/nhl.js';
import { loadFixture } from './helpers.js';

function match(partial: Partial<Match> & Pick<Match, 'id' | 'status' | 'startUtc'>): Match {
  return {
    leagueId: 'liiga',
    home: { teamId: 'liiga:home', score: 0 },
    away: { teamId: 'liiga:away', score: 0 },
    sourceUpdatedAt: '2026-12-03T12:00:00Z',
    stale: false,
    ...partial,
  };
}

describe('domain helpers', () => {
  it('sorts live games ahead of scheduled and finished games', () => {
    const sorted = sortMatches([
      match({ id: 'c', status: 'finished', startUtc: '2026-12-03T16:00:00Z' }),
      match({ id: 'a', status: 'scheduled', startUtc: '2026-12-03T18:00:00Z' }),
      match({ id: 'b', status: 'live', startUtc: '2026-12-03T15:00:00Z' }),
      match({ id: 'd', status: 'intermission', startUtc: '2026-12-03T14:00:00Z' }),
    ]);
    expect(sorted.map((item) => item.id)).toEqual(['b', 'd', 'a', 'c']);
  });

  it('formats Finnish dates, countdowns and football events', () => {
    expect(formatFinnishDate('2026-12-03')).toMatch(/3\.12\./);
    expect(formatCountdown('2026-12-03T18:30:00Z', Date.parse('2026-12-03T16:00:00Z'))).toBe('2 t 30 min');
    const card: MatchEvent = { type: 'card', minute: 63, teamId: 'premier-league:ars', player: { name: 'A. Pelaaja' }, color: 'yellow' };
    const sub: MatchEvent = {
      type: 'substitution',
      minute: 70,
      teamId: 'premier-league:ars',
      in: { name: 'Uusi' },
      out: { name: 'Vanha' },
    };
    expect(describeEvent(card).detail).toBe('Keltainen kortti');
    expect(describeEvent(sub).detail).toBe('Uusi sisään, Vanha ulos');
    expect(describeEvent(card).title + describeEvent(sub).title).not.toContain('\u2014');
  });

  it('groups NHL standings into conferences, divisions and wild cards', () => {
    const { rows } = parseNhlStandingsPayload(loadFixture('nhl_standings_now.json'));
    const groups = groupNhlStandings(rows);
    expect(groups.map((group) => group.label)).toEqual(['Itäinen konferenssi', 'Läntinen konferenssi']);
    const east = groups[0];
    expect(east?.divisions.map((division) => division.label)).toEqual(['Atlantti', 'Metropolitaani']);
    expect(east?.divisions[0]?.rows[0]?.teamId).toBe('nhl:OTT');
    expect(east?.wildcard[0]?.teamId).toBe('nhl:BOS');
    expect(east?.wildcard[1]?.teamId).toBe('nhl:MTL');
  });

  it('keeps phase 2 football adapters behind the same interface', async () => {
    const premier = createPremierLeagueAdapter();
    const veikkaus = createVeikkausliigaAdapter();
    expect(premier).toMatchObject({ id: 'premier-league', sport: 'football' });
    expect(veikkaus).toMatchObject({ id: 'veikkausliiga', sport: 'football' });
    await expect(premier.getGamesByDate('2026-12-03')).resolves.toEqual([]);
    await expect(veikkaus.getStandings()).resolves.toEqual([]);
    await expect(premier.getGameDetail('premier-league:1')).rejects.toThrow(/Valioliiga tulee vaiheessa 2/);
    await expect(veikkaus.getGameDetail('veikkausliiga:1')).rejects.toThrow(/Veikkausliiga tulee vaiheessa 2/);
  });
});

describe('copy', () => {
  it('contains no em dashes in project source', () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (['node_modules', 'dist', 'fixtures', '.git', '.expo', 'web-build', 'data'].includes(name)) continue;
        const full = path.join(dir, name);
        const stat = statSync(full);
        if (stat.isDirectory()) walk(full);
        else if (/\.(ts|tsx|md|yml|json)$/.test(name) && name !== 'package-lock.json') files.push(full);
      }
    };
    walk(root);
    const offenders = files.filter((file) => readFileSync(file, 'utf8').includes('\u2014'));
    expect(offenders).toEqual([]);
  });
});
