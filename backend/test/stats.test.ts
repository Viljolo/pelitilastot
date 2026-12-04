import {
  BOX_SKATER_COLUMNS,
  countryFlag,
  countryName,
  filterStatRows,
  fitColumns,
  formatToi,
  GOALIE_COLUMNS,
  nationalityOptions,
  normalizeCountry,
  qualifiedGoalies,
  SKATER_COLUMNS,
  sortStatRows,
  teamStatRows,
  type GoalieStatRow,
  type Match,
  type SkaterStatRow,
} from '@tulospalvelu/shared';
import { describe, expect, it } from 'vitest';
import { parseLiigaBoxscore } from '../src/adapters/liigaStats.js';
import { aggregateBoxscores, isNationalTeamGame, nhlCompetitionOf, NHL_TOURNAMENTS, parseNhlBoxscore, parseNhlStatsTable } from '../src/adapters/nhlStats.js';
import { loadFixture } from './helpers.js';

function skater(partial: Partial<SkaterStatRow> & Pick<SkaterStatRow, 'playerId' | 'name'>): SkaterStatRow {
  return {
    teamId: 'liiga:karpat',
    teamName: 'Kärpät',
    teamAbbrev: 'KÄR',
    group: 'forward',
    positionCode: 'C',
    nationality: 'FIN',
    gamesPlayed: 20,
    goals: 5,
    assists: 5,
    points: 10,
    plusMinus: 0,
    penaltyMinutes: 4,
    shots: null,
    shootingPct: null,
    powerPlayGoals: null,
    toiPerGame: null,
    faceoffPct: null,
    pointsPerGame: 0.5,
    ...partial,
  };
}

function goalie(partial: Partial<GoalieStatRow> & Pick<GoalieStatRow, 'playerId' | 'name'>): GoalieStatRow {
  return {
    teamId: 'nhl:NSH',
    teamName: 'Predators',
    teamAbbrev: 'NSH',
    nationality: 'FIN',
    gamesPlayed: 20,
    wins: 10,
    losses: 8,
    otLosses: 2,
    savePct: 0.91,
    goalsAgainstAverage: 2.5,
    shutouts: 1,
    saves: 500,
    shotsAgainst: 550,
    goalsAgainst: 50,
    ...partial,
  };
}

describe('stat table helpers', () => {
  it('normalizes nationality codes and builds flags', () => {
    expect(normalizeCountry('FIN')).toBe('FIN');
    expect(normalizeCountry('fi')).toBe('FIN');
    expect(countryFlag('FIN')).toBe('🇫🇮');
    expect(countryFlag('SWE')).toBe('🇸🇪');
    expect(countryName('CAN')).toBe('Kanada');
    expect(countryFlag(null)).toBe('');
  });

  it('formats time on ice', () => {
    expect(formatToi(1234)).toBe('20:34');
    expect(formatToi(null)).toBe('');
  });

  it('sorts by any column with nulls last and the name as tie-break', () => {
    const rows = [
      skater({ playerId: 'a', name: 'Aho', points: 10, shots: null }),
      skater({ playerId: 'b', name: 'Barkov', points: 12, shots: 40 }),
      skater({ playerId: 'c', name: 'Granlund', points: 12, shots: 30 }),
    ];
    const points = SKATER_COLUMNS.find((column) => column.key === 'points')!;
    expect(sortStatRows(rows, points, 'desc').map((row) => row.name)).toEqual(['Barkov', 'Granlund', 'Aho']);
    expect(sortStatRows(rows, points, 'asc').map((row) => row.name)).toEqual(['Aho', 'Barkov', 'Granlund']);
    const shots = SKATER_COLUMNS.find((column) => column.key === 'shots')!;
    expect(sortStatRows(rows, shots, 'asc').map((row) => row.name)).toEqual(['Granlund', 'Barkov', 'Aho']);
    expect(sortStatRows(rows, shots, 'desc').at(-1)?.name).toBe('Aho');
  });

  it('filters by search (accent-insensitive), team, position and nationality', () => {
    const rows = [
      skater({ playerId: 'a', name: 'Teemu Pulkkinen', nationality: 'FIN' }),
      skater({ playerId: 'b', name: 'Linus Öberg', nationality: 'SWE', group: 'defense', teamId: 'liiga:tps', teamName: 'TPS', teamAbbrev: 'TPS' }),
    ];
    expect(filterStatRows(rows, { query: 'oberg' }).map((row) => row.playerId)).toEqual(['b']);
    expect(filterStatRows(rows, { query: 'kärpät' }).map((row) => row.playerId)).toEqual(['a']);
    expect(filterStatRows(rows, { teamId: 'liiga:tps' }).map((row) => row.playerId)).toEqual(['b']);
    expect(filterStatRows(rows, { group: 'defense' }).map((row) => row.playerId)).toEqual(['b']);
    expect(filterStatRows(rows, { nationality: 'FIN' }).map((row) => row.playerId)).toEqual(['a']);
    expect(nationalityOptions(rows).map((option) => option.code).sort()).toEqual(['FIN', 'SWE']);
  });

  it('fits columns into the width by priority without horizontal scrolling', () => {
    const rows = [skater({ playerId: 'a', name: 'A', shots: 10, toiPerGame: 900 })];
    const narrow = fitColumns(SKATER_COLUMNS, rows, 200);
    const wide = fitColumns(SKATER_COLUMNS, rows, 700);
    expect(narrow.map((column) => column.key)).toContain('points');
    expect(narrow.length).toBeLessThan(wide.length);
    const used = narrow.reduce((total, column) => total + column.width, 0) + (narrow.length - 1) * 4;
    expect(used).toBeLessThanOrEqual(200);
    // Columns without any data are dropped (faceoffPct is null for everyone).
    expect(wide.map((column) => column.key)).not.toContain('faceoffPct');
    // Original column order is kept.
    const order = SKATER_COLUMNS.map((column) => column.key);
    expect(wide.map((column) => order.indexOf(column.key))).toEqual([...wide.map((column) => order.indexOf(column.key))].sort((a, b) => a - b));
  });

  it('keeps only regular goalies when asked and sorts GAA ascending first', () => {
    const rows = [goalie({ playerId: 'a', name: 'Saros', gamesPlayed: 40 }), goalie({ playerId: 'b', name: 'Backup', gamesPlayed: 3, savePct: 0.97 })];
    expect(qualifiedGoalies(rows).map((row) => row.name)).toEqual(['Saros']);
    expect(GOALIE_COLUMNS.find((column) => column.key === 'goalsAgainstAverage')?.ascending).toBe(true);
  });

  it('merges team roster with the league stats table', () => {
    const team = { id: 'liiga:karpat', leagueId: 'liiga' as const, name: 'Kärpät', shortName: 'Kärpät', abbrev: 'KÄR' };
    const table = {
      scope: 'liiga',
      title: 'Liiga',
      season: '2026-27',
      skaters: [skater({ playerId: 'liiga:1', name: 'Pelaaja Yksi' }), skater({ playerId: 'liiga:9', name: 'Muu', teamId: 'liiga:tps' })],
      goalies: [],
      note: null,
    };
    const roster = [
      { id: 'liiga:1', name: 'Pelaaja Yksi', sweaterNumber: 10, position: 'KH', group: 'forward' as const, stats: null },
      { id: 'liiga:2', name: 'Vahti', sweaterNumber: 30, position: 'MV', group: 'goalie' as const, stats: { kind: 'goalie' as const, gamesPlayed: 5, wins: 3, losses: 2, otLosses: null, savePct: 91.5, goalsAgainstAverage: 2.1, shutouts: 0 } },
    ];
    const rows = teamStatRows(team, roster, table);
    expect(rows.skaters.map((row) => row.playerId)).toEqual(['liiga:1']);
    expect(rows.goalies[0]?.savePct).toBeCloseTo(0.915);
  });
});

describe('NHL stats and international games', () => {
  it('labels Olympic and 4 Nations games as national-team competitions', () => {
    expect(nhlCompetitionOf(9)).toBe('Olympialaiset');
    expect(nhlCompetitionOf(19)).toBe('4 Nations Face-Off');
    expect(nhlCompetitionOf(2)).toBeUndefined();
    expect(isNationalTeamGame(9)).toBe(true);
    expect(isNationalTeamGame(2)).toBe(false);
    expect(NHL_TOURNAMENTS.map((tournament) => tournament.id)).toContain('olympics-2026');
  });

  it('joins nationality from bios and takes the latest team for traded players', () => {
    const table = parseNhlStatsTable({
      skaters: [
        { playerId: 1, skaterFullName: 'Mikael Granlund', teamAbbrevs: 'SJS,ANA', positionCode: 'C', gamesPlayed: 30, goals: 10, assists: 20, points: 30, plusMinus: 3, penaltyMinutes: 8, shots: 60, shootingPct: 0.166, ppGoals: 4, timeOnIcePerGame: 1100, faceoffWinPct: 0.52, pointsPerGame: 1 },
        { playerId: 3, skaterFullName: 'Goalie Row', teamAbbrevs: 'NSH', positionCode: 'G' },
      ],
      skaterBios: [{ playerId: 1, nationalityCode: 'FIN' }],
      goalies: [{ playerId: 2, goalieFullName: 'Juuse Saros', teamAbbrevs: 'NSH', gamesPlayed: 20, wins: 9, losses: 8, otLosses: 3, savePct: 0.905, goalsAgainstAverage: 2.8, shutouts: 1, saves: 500, shotsAgainst: 552, goalsAgainst: 52 }],
      goalieBios: [{ playerId: 2, nationalityCode: 'FIN' }],
      teamNames: { ANA: 'Anaheim Ducks', NSH: 'Nashville Predators' },
      seasonLabel: '2026-27',
    });
    expect(table.skaters).toHaveLength(1);
    expect(table.skaters[0]).toMatchObject({ playerId: 'nhl:1', teamId: 'nhl:ANA', nationality: 'FIN', points: 30, group: 'forward' });
    expect(table.goalies[0]).toMatchObject({ playerId: 'nhl:2', otLosses: 3, savePct: 0.905, nationality: 'FIN' });
  });

  it('parses an NHL box score with consistent goal totals', () => {
    const payload = loadFixture('nhl_boxscore.json') as Record<string, any>;
    const match = { home: { teamId: 'nhl:UTA', score: 6 }, away: { teamId: 'nhl:WPG', score: 5 } };
    const box = parseNhlBoxscore(payload, match)!;
    expect(box.partial).toBe(false);
    for (const side of ['home', 'away'] as const) {
      const team = box[side];
      expect(team.skaters.length).toBeGreaterThan(10);
      expect(team.goalies.length).toBeGreaterThan(0);
      const goals = team.skaters.reduce((total, row) => total + row.goals, 0);
      // Shootout winners are not credited as goals; regulation/OT goals must not exceed the final score.
      expect(goals).toBeLessThanOrEqual(match[side].score);
      for (const row of team.skaters) expect(row.points).toBe(row.goals + row.assists);
    }
    expect(BOX_SKATER_COLUMNS.map((column) => column.key)).toContain('toi');
  });

  it('aggregates tournament stats from box scores and credits the starting goalie', () => {
    const match = (id: string, home: number, away: number): Match => ({
      id,
      leagueId: 'nhl',
      startUtc: '2026-02-20T12:00:00Z',
      status: 'finished',
      home: { teamId: 'nhl:FIN', score: home },
      away: { teamId: 'nhl:SWE', score: away },
      sourceUpdatedAt: '2026-02-20T12:00:00Z',
      stale: false,
    });
    const box = (id: string, homeGoals: number, awayGoals: number) => ({
      partial: false,
      home: {
        teamId: 'nhl:FIN',
        skaters: [{ playerId: 'nhl:1', name: 'Aho', number: 20, group: 'forward' as const, nationality: 'FIN', goals: homeGoals, assists: 0, points: homeGoals, plusMinus: 1, penaltyMinutes: 0, shots: 3, toiSeconds: 1000 }],
        goalies: [{ playerId: 'nhl:2', name: 'Saros', number: 74, nationality: 'FIN', saves: 28, shotsAgainst: 28 + awayGoals, goalsAgainst: awayGoals, savePct: 28 / (28 + awayGoals), toiSeconds: 3600 }],
      },
      away: {
        teamId: 'nhl:SWE',
        skaters: [{ playerId: 'nhl:3', name: 'Forsberg', number: 9, group: 'forward' as const, nationality: 'SWE', goals: awayGoals, assists: 0, points: awayGoals, plusMinus: -1, penaltyMinutes: 2, shots: 4, toiSeconds: 1100 }],
        goalies: [{ playerId: 'nhl:4', name: 'Markström', number: 25, nationality: 'SWE', saves: 30, shotsAgainst: 30 + homeGoals, goalsAgainst: homeGoals, savePct: 30 / (30 + homeGoals), toiSeconds: 3600 }],
      },
    });
    const tournament = NHL_TOURNAMENTS[0]!;
    const table = aggregateBoxscores([box('a', 3, 1), box('b', 2, 0)], tournament, [match('a', 3, 1), match('b', 2, 0)]);
    const aho = table.skaters.find((row) => row.playerId === 'nhl:1')!;
    expect(aho).toMatchObject({ gamesPlayed: 2, goals: 5, points: 5, nationality: 'FIN' });
    const saros = table.goalies.find((row) => row.playerId === 'nhl:2')!;
    expect(saros).toMatchObject({ gamesPlayed: 2, wins: 2, losses: 0, shutouts: 1, goalsAgainst: 1 });
    expect(saros.savePct).toBeCloseTo(56 / 57, 4);
    const markstrom = table.goalies.find((row) => row.playerId === 'nhl:4')!;
    expect(markstrom).toMatchObject({ wins: 0, losses: 2 });
  });
});

describe('Liiga box score', () => {
  it('builds lineups with points that match the goal events', () => {
    const payload = loadFixture('liiga_game_detail.json') as Record<string, any>;
    const game = payload.game;
    const match = {
      home: { teamId: 'liiga:home', score: Number(game.homeTeam.goals) },
      away: { teamId: 'liiga:away', score: Number(game.awayTeam.goals) },
      status: 'finished' as const,
    };
    const box = parseLiigaBoxscore(payload, match)!;
    expect(box.partial).toBe(true);
    expect(box.home.skaters.length).toBeGreaterThan(10);
    expect(box.away.goalies.length).toBeGreaterThan(0);
    const homeGoals = box.home.skaters.reduce((total, row) => total + row.goals, 0);
    const awayGoals = box.away.skaters.reduce((total, row) => total + row.goals, 0);
    expect(homeGoals).toBeLessThanOrEqual(match.home.score);
    expect(awayGoals).toBeLessThanOrEqual(match.away.score);
    expect(homeGoals + awayGoals).toBeGreaterThan(0);
    for (const row of [...box.home.skaters, ...box.away.skaters]) expect(row.points).toBe(row.goals + row.assists);
  });
});
