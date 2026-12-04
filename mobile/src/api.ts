import type { LeaderBoard, Match, PlayerProfile, SeasonOption, StandingRow, StatsTable, Team, TeamProfile, Tournament } from '@tulospalvelu/shared';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createDirectApi, type DirectApi } from './direct';

/**
 * Optional own proxy (backend/). When EXPO_PUBLIC_API_URL is not set, the app
 * fetches NHL and Liiga data directly from their public HTTPS APIs on the device.
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '');
export const DIRECT_MODE = !API_URL;

let direct: DirectApi | undefined;
function directApi(): DirectApi {
  if (!direct) direct = createDirectApi({ storage: AsyncStorage });
  return direct;
}

export interface MatchesResponse {
  date: string;
  matches: Match[];
  teams: Team[];
  fetchedAt: string;
  stale: boolean;
  warnings: string[];
}

export interface LiveResponse extends MatchesResponse {
  next: Match | null;
}

export interface StandingsResponse {
  leagueId: string;
  name: string;
  sport: string;
  structure: string;
  rows: StandingRow[];
  teams: Team[];
  fetchedAt: string;
  stale: boolean;
}

export interface DetailResponse {
  match: Match;
  teams: Team[];
  fetchedAt: string;
  stale: boolean;
}

async function getJson<T>(path: string): Promise<T> {
  if (DIRECT_MODE) return directApi().get<T>(path);
  const response = await fetch(`${API_URL}${path}`, {
    headers: { accept: 'application/json' },
    credentials: 'omit',
  });
  if (!response.ok) {
    throw new Error(`pyynto ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export function getMatches(date: string): Promise<MatchesResponse> {
  return getJson(`/v1/matches?date=${date}&leagues=liiga,nhl`);
}

export function getLive(date: string): Promise<LiveResponse> {
  return getJson(`/v1/live?date=${date}&leagues=liiga,nhl`);
}

export function getStandings(leagueId: string, season?: string): Promise<StandingsResponse & { season: string | null }> {
  const query = season ? `?season=${encodeURIComponent(season)}` : '';
  return getJson(`/v1/standings/${leagueId}${query}`);
}

export function getSeasons(leagueId: string): Promise<{ leagueId: string; seasons: SeasonOption[]; fetchedAt: string }> {
  return getJson(`/v1/seasons/${leagueId}`);
}

export function getTeams(): Promise<{ teams: Team[]; warnings: string[] }> {
  return getJson('/v1/teams?leagues=liiga,nhl');
}

export function getPlayer(leagueId: string, playerId: string): Promise<{ player: PlayerProfile; fetchedAt: string; stale: boolean }> {
  return getJson(`/v1/players/${leagueId}/${encodeURIComponent(playerId)}`);
}

export function getLeaders(leagueId: string): Promise<LeaderBoard & { fetchedAt: string; stale: boolean }> {
  return getJson(`/v1/leaders/${leagueId}`);
}

export function getTeamProfile(
  leagueId: string,
  teamKey: string,
  season?: string,
): Promise<{ team: TeamProfile; fetchedAt: string; stale: boolean }> {
  const query = season ? `?season=${encodeURIComponent(season)}` : '';
  return getJson(`/v1/teams/${leagueId}/${encodeURIComponent(teamKey)}${query}`);
}

export function getStats(leagueId: string, season?: string): Promise<{ table: StatsTable; fetchedAt: string; stale: boolean }> {
  const query = season ? `?season=${encodeURIComponent(season)}` : '';
  return getJson(`/v1/stats/${leagueId}${query}`);
}

export function getTournaments(): Promise<{ tournaments: Tournament[]; fetchedAt: string }> {
  return getJson('/v1/intl');
}

export function getTournamentMatches(id: string): Promise<{ matches: Match[]; teams: Team[]; fetchedAt: string; stale: boolean }> {
  return getJson(`/v1/intl/${encodeURIComponent(id)}/matches`);
}

export function getTournamentStats(id: string): Promise<{ table: StatsTable; fetchedAt: string; stale: boolean }> {
  return getJson(`/v1/intl/${encodeURIComponent(id)}/stats`);
}

export function getMatch(leagueId: string, matchKey: string): Promise<DetailResponse> {
  return getJson(`/v1/matches/${leagueId}/${encodeURIComponent(matchKey)}`);
}

function assetUri(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('https://')) return url;
  if (DIRECT_MODE) return directApi().resolve(url);
  if (url.startsWith('/')) return `${API_URL}${url}`;
  return undefined;
}

export function logoUri(logoUrl?: string | null): string | undefined {
  return assetUri(logoUrl);
}

export function photoUri(headshotUrl?: string | null): string | undefined {
  return assetUri(headshotUrl);
}
