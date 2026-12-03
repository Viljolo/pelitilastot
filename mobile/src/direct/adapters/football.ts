import type { LeagueId, SportAdapter } from '@tulospalvelu/shared';

export class Phase2Error extends Error {
  statusCode = 501;
  constructor(leagueName: string) {
    super(`${leagueName} tulee vaiheessa 2.`);
    this.name = 'Phase2Error';
  }
}

function skeleton(id: LeagueId, name: string): SportAdapter {
  return {
    id,
    sport: 'football',
    async getGamesByDate() {
      return [];
    },
    async getStandings() {
      return [];
    },
    async getTeams() {
      return [];
    },
    async getGameDetail() {
      throw new Phase2Error(name);
    },
    async getPlayer() {
      throw new Phase2Error(name);
    },
    async getLeaders() {
      throw new Phase2Error(name);
    },
    async getTeamProfile() {
      throw new Phase2Error(name);
    },
    async listSeasons() {
      return [];
    },
  };
}

export function createPremierLeagueAdapter(): SportAdapter {
  return skeleton('premier-league', 'Valioliiga');
}

export function createVeikkausliigaAdapter(): SportAdapter {
  return skeleton('veikkausliiga', 'Veikkausliiga');
}
