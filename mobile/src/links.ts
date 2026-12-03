export function teamPath(teamId: string): string {
  const [league, ...rest] = teamId.split(':');
  return `/team/${league}/${encodeURIComponent(rest.join(':'))}`;
}

export function playerPath(playerId: string): string {
  const [league, ...rest] = playerId.split(':');
  return `/player/${league}/${encodeURIComponent(rest.join(':'))}`;
}

export function matchPath(matchId: string): string {
  const [league, ...rest] = matchId.split(':');
  return `/game/${league}/${encodeURIComponent(rest.join(':'))}`;
}
