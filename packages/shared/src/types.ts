export type LeagueId = 'nhl' | 'liiga' | 'premier-league' | 'veikkausliiga';

export type Sport = 'ice-hockey' | 'football';

export type MatchStatus =
  | 'scheduled'
  | 'live'
  | 'intermission'
  | 'finished'
  | 'postponed'
  | 'cancelled';

export type PeriodKind =
  | 'regulation'
  | 'overtime'
  | 'shootout'
  | 'half'
  | 'extra-time'
  | 'penalties';

export type Stage = 'regular' | 'playoffs' | 'playout' | 'qualification' | 'preseason';

export type Strength = 'ev' | 'pp' | 'sh' | 'en' | 'ps';

export interface League {
  id: LeagueId;
  sport: Sport;
  name: string;
  season: string;
  structure: 'conference-division' | 'single-table';
  enabledInV1: boolean;
}

export interface Team {
  id: string;
  leagueId: LeagueId;
  name: string;
  shortName: string;
  abbrev?: string;
  logoUrl?: string;
}

export interface Player {
  id?: string;
  name: string;
}

export interface MatchClock {
  kind: 'countdown' | 'elapsed';
  period: number;
  periodKind: PeriodKind;
  seconds: number;
  running: boolean;
  asOf: string;
}

export interface PeriodScore {
  home: number;
  away: number;
  kind: PeriodKind;
  period: number;
}

export interface MatchSide {
  teamId: string;
  score: number | null;
}

export interface Match {
  id: string;
  leagueId: LeagueId;
  startUtc: string;
  status: MatchStatus;
  home: MatchSide;
  away: MatchSide;
  homeTeam?: Team;
  awayTeam?: Team;
  periodScores?: PeriodScore[];
  clock?: MatchClock;
  outcome?: 'regulation' | 'overtime' | 'shootout';
  venue?: string;
  stage?: Stage;
  events?: MatchEvent[];
  shots?: { home: number; away: number };
  /** Tournament label when the game is not a normal league game (e.g. Olympics). */
  competition?: string;
  boxscore?: BoxScore;
  sourceUpdatedAt: string;
  stale: boolean;
  simulated?: boolean;
}

export type MatchEvent =
  | {
      type: 'goal';
      period: number;
      periodKind?: PeriodKind;
      seconds: number;
      teamId: string;
      scorer: Player;
      assists: Player[];
      strength?: Strength;
      score: [number, number];
    }
  | {
      type: 'penalty';
      period: number;
      periodKind?: PeriodKind;
      seconds: number;
      teamId: string;
      player?: Player;
      minutes: number;
      reason: string;
    }
  | {
      type: 'card';
      minute: number;
      teamId: string;
      player: Player;
      color: 'yellow' | 'red';
    }
  | {
      type: 'substitution';
      minute: number;
      teamId: string;
      in: Player;
      out: Player;
    };

export type RosterGroup = 'forward' | 'defense' | 'goalie';

export interface BoxSkater {
  playerId: string;
  name: string;
  number: number | null;
  group: RosterGroup;
  nationality: string | null;
  goals: number;
  assists: number;
  points: number;
  plusMinus: number | null;
  penaltyMinutes: number | null;
  shots: number | null;
  toiSeconds: number | null;
}

export interface BoxGoalie {
  playerId: string;
  name: string;
  number: number | null;
  nationality: string | null;
  saves: number | null;
  shotsAgainst: number | null;
  goalsAgainst: number | null;
  savePct: number | null;
  toiSeconds: number | null;
}

export interface BoxTeam {
  teamId: string;
  skaters: BoxSkater[];
  goalies: BoxGoalie[];
}

export interface BoxScore {
  home: BoxTeam;
  away: BoxTeam;
  /** True when only lineup + goals/assists/penalties are known (no TOI/shots per player). */
  partial: boolean;
}

export interface SkaterStatRow {
  playerId: string;
  name: string;
  teamId: string | null;
  teamName: string;
  teamAbbrev: string;
  group: 'forward' | 'defense';
  positionCode: string;
  nationality: string | null;
  gamesPlayed: number;
  goals: number;
  assists: number;
  points: number;
  plusMinus: number | null;
  penaltyMinutes: number | null;
  shots: number | null;
  shootingPct: number | null;
  powerPlayGoals: number | null;
  toiPerGame: number | null;
  faceoffPct: number | null;
  pointsPerGame: number | null;
}

export interface GoalieStatRow {
  playerId: string;
  name: string;
  teamId: string | null;
  teamName: string;
  teamAbbrev: string;
  nationality: string | null;
  gamesPlayed: number;
  wins: number | null;
  losses: number | null;
  otLosses: number | null;
  savePct: number | null;
  goalsAgainstAverage: number | null;
  shutouts: number | null;
  saves: number | null;
  shotsAgainst: number | null;
  goalsAgainst: number | null;
}

export interface StatsTable {
  /** League id, or `intl:<tournament>` for international tournaments. */
  scope: string;
  title: string;
  season: string | null;
  skaters: SkaterStatRow[];
  goalies: GoalieStatRow[];
  note: string | null;
}

export interface Tournament {
  id: string;
  name: string;
  shortName: string;
  start: string;
  end: string;
  note: string;
}

export interface SkaterLine {
  kind: 'skater';
  gamesPlayed: number;
  goals: number;
  assists: number;
  points: number;
  plusMinus: number | null;
  penaltyMinutes: number | null;
}

export interface GoalieLine {
  kind: 'goalie';
  gamesPlayed: number;
  wins: number | null;
  losses: number | null;
  otLosses: number | null;
  savePct: number | null;
  goalsAgainstAverage: number | null;
  shutouts: number | null;
}

export type StatLine = SkaterLine | GoalieLine;

export interface PlayerSeasonLine {
  season: string;
  league: string;
  teamName: string;
  teamId?: string;
  stats: StatLine;
}

export interface PlayerProfile {
  id: string;
  leagueId: LeagueId;
  firstName: string;
  lastName: string;
  position: string;
  sweaterNumber: number | null;
  shoots: string | null;
  birthDate: string | null;
  birthPlace: string | null;
  heightCm: number | null;
  weightKg: number | null;
  teamId: string | null;
  teamName: string | null;
  headshotUrl: string | null;
  season: StatLine | null;
  career: StatLine | null;
  seasons: PlayerSeasonLine[];
}

export interface LeaderEntry {
  playerId: string;
  name: string;
  teamId: string | null;
  teamName: string;
  position: string | null;
  value: number;
  valueText: string;
}

export interface LeaderGroup {
  id: string;
  label: string;
  rows: LeaderEntry[];
}

export interface LeaderBoard {
  leagueId: LeagueId;
  skaters: LeaderGroup[];
  goalies: LeaderGroup[];
  goalieNote: string | null;
}

export interface RosterPlayer {
  id: string;
  name: string;
  sweaterNumber: number | null;
  position: string;
  group: RosterGroup;
  stats: StatLine | null;
}

export interface TeamSeasonSummary {
  season: string;
  games: number;
  wins: number;
  losses: number;
  otLosses: number | null;
  points: number | null;
  goalsFor: number;
  goalsAgainst: number;
  rank: number | null;
}

export interface TeamFixture {
  matchId: string;
  startUtc: string;
  status: MatchStatus;
  opponent: string;
  home: boolean;
  goalsFor: number | null;
  goalsAgainst: number | null;
}

export interface TeamProfile {
  team: Team;
  standing: StandingRow | null;
  roster: RosterPlayer[];
  recent: TeamFixture[];
  upcoming: TeamFixture[];
  seasons: TeamSeasonSummary[];
  historyNote: string | null;
}

export interface StandingRow {
  teamId: string;
  rank: number;
  played: number;
  wins: number;
  losses: number;
  otWins?: number;
  otLosses?: number;
  draws?: number;
  points: number;
  goalsFor: number;
  goalsAgainst: number;
  group?: string;
  form?: string;
  zone?: 'playoff' | 'relegation' | 'champions' | null;
  conference?: string;
  division?: string;
  divisionSequence?: number;
  wildcardSequence?: number;
  leagueSequence?: number;
}

export interface SportAdapter {
  id: LeagueId;
  sport: Sport;
  getGamesByDate(date: string): Promise<Match[]>;
  getGameDetail(matchId: string): Promise<Match>;
  getStandings(season?: string): Promise<StandingRow[]>;
  getTeams(): Promise<Team[]>;
  getPlayer(playerId: string): Promise<PlayerProfile>;
  getLeaders(): Promise<LeaderBoard>;
  getTeamProfile(teamId: string, season?: string): Promise<TeamProfile>;
  listSeasons(): Promise<SeasonOption[]>;
  getStatsTable?(season?: string): Promise<StatsTable>;
}

export interface SeasonOption {
  id: string;
  label: string;
  start?: string;
  end?: string;
  current: boolean;
  finished: boolean;
}

export const LEAGUES: Record<LeagueId, League> = {
  nhl: {
    id: 'nhl',
    sport: 'ice-hockey',
    name: 'NHL',
    season: '2026-27',
    structure: 'conference-division',
    enabledInV1: true,
  },
  liiga: {
    id: 'liiga',
    sport: 'ice-hockey',
    name: 'Liiga',
    season: '2026-27',
    structure: 'single-table',
    enabledInV1: true,
  },
  'premier-league': {
    id: 'premier-league',
    sport: 'football',
    name: 'Valioliiga',
    season: '2026-27',
    structure: 'single-table',
    enabledInV1: false,
  },
  veikkausliiga: {
    id: 'veikkausliiga',
    sport: 'football',
    name: 'Veikkausliiga',
    season: '2026',
    structure: 'single-table',
    enabledInV1: false,
  },
};
