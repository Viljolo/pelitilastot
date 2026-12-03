import { helsinkiLocalToUtc, type Match, type MatchEvent, type PeriodKind, type Team } from '@tulospalvelu/shared';

export const SIM_CYCLE_MS = 180_000;

export interface SimFrame {
  status: Match['status'];
  period: number;
  periodKind: PeriodKind;
  elapsed: number;
  running: boolean;
  home: number;
  away: number;
  goals: Array<{ side: 'home' | 'away'; period: number; seconds: number; scorer: string; assists: string[] }>;
}

export function simulationFrame(offsetMs: number): SimFrame {
  const cycle = ((offsetMs % SIM_CYCLE_MS) + SIM_CYCLE_MS) % SIM_CYCLE_MS;
  const goals: SimFrame['goals'] = [];
  if (cycle >= 20_000) goals.push({ side: 'away', period: 1, seconds: 8 * 60 + 12, scorer: 'Vieras Maalintekijä', assists: ['Syöttäjä A'] });
  if (cycle >= 80_000) goals.push({ side: 'home', period: 2, seconds: 6 * 60 + 40, scorer: 'Koti Maalintekijä', assists: ['Syöttäjä B', 'Syöttäjä C'] });
  if (cycle >= 130_000) goals.push({ side: 'home', period: 3, seconds: 14 * 60 + 5, scorer: 'Koti Ratkaisija', assists: [] });

  let status: Match['status'] = 'live';
  let period = 1;
  let elapsed = 0;
  let running = true;
  if (cycle < 45_000) {
    period = 1;
    elapsed = Math.min(1200, Math.floor(cycle / 1000) * 20);
  } else if (cycle < 55_000) {
    status = 'intermission';
    period = 1;
    elapsed = 1200;
    running = false;
  } else if (cycle < 100_000) {
    period = 2;
    elapsed = Math.min(1200, Math.floor((cycle - 55_000) / 1000) * 20);
  } else if (cycle < 110_000) {
    status = 'intermission';
    period = 2;
    elapsed = 1200;
    running = false;
  } else if (cycle < 155_000) {
    period = 3;
    elapsed = Math.min(1200, Math.floor((cycle - 110_000) / 1000) * 20);
  } else {
    status = 'finished';
    period = 3;
    elapsed = 1200;
    running = false;
  }

  return {
    status,
    period,
    periodKind: 'regulation',
    elapsed,
    running,
    home: goals.filter((goal) => goal.side === 'home').length,
    away: goals.filter((goal) => goal.side === 'away').length,
    goals,
  };
}

const TAPPARA: Team = {
  id: 'liiga:362185137:tappara',
  leagueId: 'liiga',
  name: 'Tappara',
  shortName: 'Tappara',
  logoUrl: `/v1/logo/liiga/${encodeURIComponent('362185137:tappara')}`,
};

const JYP: Team = {
  id: 'liiga:219244634:jyp',
  leagueId: 'liiga',
  name: 'JYP',
  shortName: 'JYP',
  logoUrl: `/v1/logo/liiga/${encodeURIComponent('219244634:jyp')}`,
};

const LIGHTNING: Team = {
  id: 'nhl:TBL',
  leagueId: 'nhl',
  name: 'Tampa Bay Lightning',
  shortName: 'Lightning',
  abbrev: 'TBL',
  logoUrl: '/v1/logo/nhl/TBL',
};

const CANADIENS: Team = {
  id: 'nhl:MTL',
  leagueId: 'nhl',
  name: 'Montréal Canadiens',
  shortName: 'Canadiens',
  abbrev: 'MTL',
  logoUrl: '/v1/logo/nhl/MTL',
};

function eventsFor(frame: SimFrame, homeId: string, awayId: string): MatchEvent[] {
  return frame.goals.map((goal) => ({
    type: 'goal' as const,
    period: goal.period,
    periodKind: 'regulation' as const,
    seconds: goal.seconds,
    teamId: goal.side === 'home' ? homeId : awayId,
    scorer: { name: goal.scorer },
    assists: goal.assists.map((name) => ({ name })),
    strength: 'ev' as const,
    score: scoreAfter(frame, goal),
  }));
}

function scoreAfter(frame: SimFrame, goal: SimFrame['goals'][number]): [number, number] {
  const index = frame.goals.indexOf(goal);
  const prior = frame.goals.slice(0, index + 1);
  return [
    prior.filter((item) => item.side === 'home').length,
    prior.filter((item) => item.side === 'away').length,
  ];
}

function periodScores(frame: SimFrame) {
  const periods = [1, 2, 3].filter((period) => frame.status === 'finished' || frame.period >= period);
  return periods.map((period) => ({
    period,
    kind: 'regulation' as const,
    home: frame.goals.filter((goal) => goal.side === 'home' && goal.period === period).length,
    away: frame.goals.filter((goal) => goal.side === 'away' && goal.period === period).length,
  }));
}

function buildMatch(input: {
  id: string;
  leagueId: 'liiga' | 'nhl';
  date: string;
  nowMs: number;
  home: Team;
  away: Team;
  clockKind: 'elapsed' | 'countdown';
}): Match {
  const frame = simulationFrame(input.nowMs);
  const asOf = new Date(input.nowMs).toISOString();
  const seconds = input.clockKind === 'countdown' && frame.status !== 'intermission' ? Math.max(0, 1200 - frame.elapsed) : frame.elapsed;
  return {
    id: input.id,
    leagueId: input.leagueId,
    startUtc: helsinkiLocalToUtc(input.date, 18, 30),
    status: frame.status,
    home: { teamId: input.home.id, score: frame.home },
    away: { teamId: input.away.id, score: frame.away },
    homeTeam: input.home,
    awayTeam: input.away,
    periodScores: periodScores(frame),
    clock:
      frame.status === 'finished'
        ? undefined
        : {
            kind: input.clockKind,
            period: frame.period,
            periodKind: frame.periodKind,
            seconds: frame.status === 'intermission' && input.clockKind === 'countdown' ? 0 : seconds,
            running: frame.running,
            asOf,
          },
    outcome: frame.status === 'finished' ? 'regulation' : undefined,
    venue: 'Simulaatio',
    stage: 'regular',
    events: eventsFor(frame, input.home.id, input.away.id),
    shots: {
      home: 6 + Math.floor((((input.nowMs % SIM_CYCLE_MS) + SIM_CYCLE_MS) % SIM_CYCLE_MS) / 10_000),
      away: 5 + Math.floor((((input.nowMs % SIM_CYCLE_MS) + SIM_CYCLE_MS) % SIM_CYCLE_MS) / 12_000),
    },
    sourceUpdatedAt: asOf,
    stale: false,
    simulated: true,
  };
}

export function buildSimulatedMatches(date: string, nowMs: number): Match[] {
  return [
    buildMatch({
      id: 'liiga:sim:live',
      leagueId: 'liiga',
      date,
      nowMs,
      home: TAPPARA,
      away: JYP,
      clockKind: 'elapsed',
    }),
    buildMatch({
      id: 'nhl:sim:live',
      leagueId: 'nhl',
      date,
      nowMs,
      home: CANADIENS,
      away: LIGHTNING,
      clockKind: 'countdown',
    }),
  ];
}

export function simulatedMatchById(id: string, date: string, nowMs = Date.now()): Match | undefined {
  return buildSimulatedMatches(date, nowMs).find((match) => match.id === id);
}
