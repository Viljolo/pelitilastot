import { describe, expect, it } from 'vitest';
import { buildSimulatedMatches, simulationFrame } from '../src/mockLive.js';

describe('mock live progression', () => {
  it('moves a simulated Liiga and NHL game through goals, intermission and full time', () => {
    expect(simulationFrame(0)).toMatchObject({ status: 'live', home: 0, away: 0, period: 1 });
    expect(simulationFrame(25_000)).toMatchObject({ status: 'live', home: 0, away: 1, period: 1 });
    expect(simulationFrame(50_000).status).toBe('intermission');
    expect(simulationFrame(90_000)).toMatchObject({ status: 'live', period: 2, home: 1, away: 1 });
    expect(simulationFrame(140_000)).toMatchObject({ status: 'live', period: 3, home: 2, away: 1 });
    expect(simulationFrame(170_000)).toMatchObject({ status: 'finished', home: 2, away: 1 });

    const early = buildSimulatedMatches('2026-12-03', 25_000);
    const later = buildSimulatedMatches('2026-12-03', 140_000);
    expect(early.map((match) => match.id)).toEqual(['liiga:sim:live', 'nhl:sim:live']);
    expect(early[0]?.simulated).toBe(true);
    expect(early[0]?.away.score).toBe(1);
    expect(early[1]?.clock?.kind).toBe('countdown');
    expect(early[0]?.clock?.kind).toBe('elapsed');
    expect(later[0]?.home.score).toBe(2);
    expect(later[0]?.events?.filter((event) => event.type === 'goal')).toHaveLength(3);
    expect(later[1]?.venue).toBe('Simulaatio');
  });
});
