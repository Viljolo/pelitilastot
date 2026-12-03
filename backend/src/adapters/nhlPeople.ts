import {
  NHL_CLUB_HISTORY_NOTE,
  formatAverage,
  formatPlusMinus,
  formatSavePct,
  nhlSeasonId,
  seasonLabelFromSpan,
  type LeaderBoard,
  type LeaderEntry,
  type MatchStatus,
  type PlayerProfile,
  type RosterPlayer,
  type SeasonOption,
  type StandingRow,
  type Team,
  type TeamFixture,
  type TeamProfile,
  type TeamSeasonSummary,
} from '@tulospalvelu/shared';
import { num, personName, text } from '../util.js';
import { asRecord, seasonLabel, statLineFor } from './people.js';

const NHL = 'https://api-web.nhle.com/v1';

export function nhlPlayerUrl(id: string): string {
  return `${NHL}/player/${encodeURIComponent(id)}/landing`;
}

export function nhlRosterUrl(abbrev: string): string {
  return `${NHL}/roster/${encodeURIComponent(abbrev)}/current`;
}

export function nhlClubStatsUrl(abbrev: string, season: string): string {
  return `${NHL}/club-stats/${encodeURIComponent(abbrev)}/${season}/2`;
}

export function nhlScheduleUrl(abbrev: string): string {
  return `${NHL}/club-schedule-season/${encodeURIComponent(abbrev)}/now`;
}

export function nhlStandingsOnUrl(date: string): string {
  return `${NHL}/standings/${date}`;
}

export function nhlSeasonCatalogUrl(): string {
  return `${NHL}/standings-season`;
}

export function nhlRosterSeasonUrl(abbrev: string, season: string): string {
  return `${NHL}/roster/${encodeURIComponent(abbrev)}/${season}`;
}

export function nhlScheduleSeasonUrl(abbrev: string, season: string): string {
  return `${NHL}/club-schedule-season/${encodeURIComponent(abbrev)}/${season}`;
}

export function parseNhlSeasonCatalog(payload: unknown, now: Date = new Date()): SeasonOption[] {
  const current = nhlSeasonId(now);
  const list = Array.isArray(asRecord(payload)?.seasons) ? (asRecord(payload)?.seasons as unknown[]) : [];
  return list
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => Boolean(item?.id))
    .map((item) => {
      const id = String(item.id);
      return {
        id,
        label: seasonLabelFromSpan(id),
        start: text(item.standingsStart) || undefined,
        end: text(item.standingsEnd) || undefined,
        current: id === current,
        finished: id !== current,
      };
    })
    .sort((a, b) => b.id.localeCompare(a.id));
}

export function nhlSkaterLeadersUrl(season: string): string {
  return `${NHL}/skater-stats-leaders/${season}/2`;
}

export function nhlGoalieLeadersUrl(season: string): string {
  return `${NHL}/goalie-stats-leaders/${season}/2`;
}

export interface ParsedPlayer {
  profile: PlayerProfile;
  headshotUpstream?: string;
}

function positionLabel(code: string): string {
  if (code === 'G') return 'Maalivahti';
  if (code === 'D') return 'Puolustaja';
  if (code === 'C') return 'Keskushyökkääjä';
  if (code === 'L' || code === 'R' || code === 'F' || code === 'W') return 'Hyökkääjä';
  return code || 'Pelaaja';
}

function birthPlace(root: Record<string, unknown>): string | null {
  const city = text(root.birthCity);
  const region = text(root.birthStateProvince);
  const country = text(root.birthCountry);
  const place = [city, region, country].filter(Boolean).join(', ');
  return place || null;
}

export function parseNhlPlayer(payload: unknown): ParsedPlayer {
  const root = asRecord(payload);
  if (!root || root.playerId == null) throw new Error('Pelaajan tietoja ei saatu');
  const id = String(root.playerId);
  const position = text(root.position);
  const goalie = position === 'G';
  const featured = asRecord(asRecord(root.featuredStats)?.regularSeason);
  const sub = asRecord(featured?.subSeason);
  const careerRaw = asRecord(featured?.career) ?? asRecord(asRecord(root.careerTotals)?.regularSeason);
  const abbrev = text(root.currentTeamAbbrev);
  const headshot = text(root.headshot);
  const seasons = (Array.isArray(root.seasonTotals) ? root.seasonTotals : [])
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => Boolean(item))
    .filter((item) => num(item.gameTypeId, 2) === 2)
    .map((item) => {
      const rowGoalie = goalie || item.savePctg != null || item.goalsAgainstAvg != null;
      const stats = statLineFor(item, rowGoalie);
      if (!stats) return null;
      return {
        season: seasonLabel(item.season),
        league: text(item.leagueAbbrev) || 'NHL',
        teamName: text(item.teamName) || text(item.teamCommonName) || abbrev,
        teamId: text(item.teamName) ? undefined : abbrev ? `nhl:${abbrev}` : undefined,
        stats,
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .sort((a, b) => b.season.localeCompare(a.season));

  return {
    headshotUpstream: headshot.startsWith('https://') ? headshot : undefined,
    profile: {
      id: `nhl:${id}`,
      leagueId: 'nhl',
      firstName: text(root.firstName),
      lastName: text(root.lastName),
      position: positionLabel(position),
      sweaterNumber: num(root.sweaterNumber, 0) || null,
      shoots: text(root.shootsCatches) || null,
      birthDate: text(root.birthDate) || null,
      birthPlace: birthPlace(root),
      heightCm: num(root.heightInCentimeters, 0) || null,
      weightKg: num(root.weightInKilograms, 0) || null,
      teamId: abbrev ? `nhl:${abbrev}` : null,
      teamName: text(root.fullTeamName) || abbrev || null,
      headshotUrl: headshot ? `/v1/player-photo/nhl/${id}` : null,
      season: statLineFor(sub, goalie),
      career: statLineFor(careerRaw, goalie),
      seasons,
    },
  };
}

function leaderValueText(category: string, value: number): string {
  if (category === 'savePctg') return formatSavePct(value);
  if (category === 'goalsAgainstAverage') return formatAverage(value);
  if (category === 'plusMinus') return formatPlusMinus(value);
  return String(value);
}

function leaderRows(raw: unknown, category: string): LeaderEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 10).flatMap((item) => {
    const row = asRecord(item);
    if (!row || row.id == null) return [];
    const value = num(row.value, NaN);
    if (!Number.isFinite(value)) return [];
    const abbrev = text(row.teamAbbrev);
    return [
      {
        playerId: `nhl:${row.id}`,
        name: personName(row) || `${text(row.firstName)} ${text(row.lastName)}`.trim(),
        teamId: abbrev ? `nhl:${abbrev}` : null,
        teamName: text(row.teamName) || abbrev,
        position: text(row.position) || null,
        value,
        valueText: leaderValueText(category, value),
      },
    ];
  });
}

export function parseNhlLeaders(skatersPayload: unknown, goaliesPayload: unknown): LeaderBoard {
  const skaters = asRecord(skatersPayload) ?? {};
  const goalies = asRecord(goaliesPayload) ?? {};
  return {
    leagueId: 'nhl',
    skaters: [
      { id: 'points', label: 'Pisteet', rows: leaderRows(skaters.points, 'points') },
      { id: 'goals', label: 'Maalit', rows: leaderRows(skaters.goals, 'goals') },
      { id: 'assists', label: 'Syötöt', rows: leaderRows(skaters.assists, 'assists') },
      { id: 'plusMinus', label: '+/-', rows: leaderRows(skaters.plusMinus, 'plusMinus') },
    ].filter((group) => group.rows.length > 0),
    goalies: [
      { id: 'savePctg', label: 'Torjunta%', rows: leaderRows(goalies.savePctg, 'savePctg') },
      { id: 'goalsAgainstAverage', label: 'Päästettyjen keskiarvo', rows: leaderRows(goalies.goalsAgainstAverage, 'goalsAgainstAverage') },
      { id: 'wins', label: 'Voitot', rows: leaderRows(goalies.wins, 'wins') },
    ].filter((group) => group.rows.length > 0),
    goalieNote: null,
  };
}

function rosterGroup(code: string): RosterPlayer['group'] {
  if (code === 'G') return 'goalie';
  if (code === 'D') return 'defense';
  return 'forward';
}

export function parseNhlRoster(rosterPayload: unknown, statsPayload: unknown, abbrev: string): { players: RosterPlayer[]; photos: { id: string; url: string }[] } {
  const stats = asRecord(statsPayload);
  const byId = new Map<string, Record<string, unknown>>();
  for (const list of [stats?.skaters, stats?.goalies]) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const row = asRecord(item);
      if (row?.playerId != null) byId.set(String(row.playerId), row);
    }
  }
  const root = asRecord(rosterPayload) ?? {};
  const photos: { id: string; url: string }[] = [];
  const players: RosterPlayer[] = [];
  for (const bucket of ['forwards', 'defensemen', 'goalies'] as const) {
    const list = Array.isArray(root[bucket]) ? root[bucket] : [];
    for (const item of list) {
      const row = asRecord(item);
      if (!row || row.id == null) continue;
      const id = String(row.id);
      const code = text(row.positionCode) || (bucket === 'goalies' ? 'G' : bucket === 'defensemen' ? 'D' : 'F');
      const stat = byId.get(id);
      const headshot = text(row.headshot) || text(stat?.headshot);
      if (headshot.startsWith('https://')) photos.push({ id, url: headshot });
      players.push({
        id: `nhl:${id}`,
        name: personName(row),
        sweaterNumber: num(row.sweaterNumber, 0) || null,
        position: positionLabel(code),
        group: rosterGroup(code),
        stats: statLineFor(stat, code === 'G'),
      });
    }
  }
  return { players, photos };
}

function gameStatus(game: Record<string, unknown>): MatchStatus {
  const schedule = text(game.gameScheduleState);
  if (schedule === 'PPD') return 'postponed';
  if (schedule === 'CNCL') return 'cancelled';
  const state = text(game.gameState);
  if (state === 'LIVE' || state === 'CRIT') return 'live';
  if (state === 'FINAL' || state === 'OFF') return 'finished';
  return 'scheduled';
}

export function parseNhlTeamSchedule(payload: unknown, abbrev: string): { recent: TeamFixture[]; upcoming: TeamFixture[] } {
  const games = Array.isArray(asRecord(payload)?.games) ? (asRecord(payload)?.games as unknown[]) : [];
  const rows: TeamFixture[] = [];
  for (const item of games) {
    const game = asRecord(item);
    if (!game || game.id == null) continue;
    if (num(game.gameType, 2) !== 2) continue;
    const home = asRecord(game.homeTeam);
    const away = asRecord(game.awayTeam);
    const homeAbbrev = text(home?.abbrev);
    const awayAbbrev = text(away?.abbrev);
    if (homeAbbrev !== abbrev && awayAbbrev !== abbrev) continue;
    const atHome = homeAbbrev === abbrev;
    const opponent = atHome ? text(away?.commonName) || text(away?.abbrev) : text(home?.commonName) || text(home?.abbrev);
    const status = gameStatus(game);
    const started = status === 'finished' || status === 'live';
    const ownScore = atHome ? numOrScore(home?.score, started) : numOrScore(away?.score, started);
    const oppScore = atHome ? numOrScore(away?.score, started) : numOrScore(home?.score, started);
    rows.push({
      matchId: `nhl:${game.id}`,
      startUtc: text(game.startTimeUTC),
      status,
      opponent: opponent || 'Vastustaja',
      home: atHome,
      goalsFor: ownScore,
      goalsAgainst: oppScore,
    });
  }
  const recent = rows.filter((row) => row.status === 'finished').slice(-5).reverse();
  const upcoming = rows.filter((row) => row.status === 'scheduled' || row.status === 'live' || row.status === 'intermission').slice(0, 5);
  return { recent, upcoming };
}

function numOrScore(value: unknown, started: boolean): number | null {
  if (!started) return null;
  return num(value, 0);
}

export function nhlTeamProfile(input: {
  team: Team;
  standing: StandingRow | null;
  roster: RosterPlayer[];
  recent: TeamFixture[];
  upcoming: TeamFixture[];
  seasonLabel: string;
  historyNote: string | null;
}): TeamProfile {
  const seasons: TeamSeasonSummary[] = input.standing
    ? [
        {
          season: input.seasonLabel,
          games: input.standing.played,
          wins: input.standing.wins,
          losses: input.standing.losses,
          otLosses: input.standing.otLosses ?? null,
          points: input.standing.points,
          goalsFor: input.standing.goalsFor,
          goalsAgainst: input.standing.goalsAgainst,
          rank: input.standing.leagueSequence ?? input.standing.rank,
        },
      ]
    : [];
  return {
    team: input.team,
    standing: input.standing,
    roster: input.roster,
    recent: input.recent,
    upcoming: input.upcoming,
    seasons,
    historyNote: input.historyNote,
  };
}
