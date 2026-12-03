// Live check of the on-device data layer against the real NHL and Liiga APIs.
// Run: npx tsx scripts/live-direct.ts
import { createDirectApi } from '../src/direct';

type AnyRec = Record<string, any>;
const api = createDirectApi();
const today = new Date().toISOString().slice(0, 10);
const fail: string[] = [];
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}`);
  if (!ok) fail.push(label);
};

async function main() {
  const day = await api.get<AnyRec>(`/v1/matches?date=${today}&leagues=liiga,nhl`);
  const byLeague = (id: string) => day.matches.filter((m: AnyRec) => m.leagueId === id).length;
  console.log(`matches ${today}: nhl=${byLeague('nhl')} liiga=${byLeague('liiga')} warnings=${JSON.stringify(day.warnings)}`);
  let nhlGames = byLeague('nhl');
  let liigaGames = byLeague('liiga');
  for (let back = 1; back <= 5 && (nhlGames === 0 || liigaGames === 0); back += 1) {
    const d = new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10);
    const prev = await api.get<AnyRec>(`/v1/matches?date=${d}&leagues=liiga,nhl`);
    nhlGames ||= prev.matches.filter((m: AnyRec) => m.leagueId === 'nhl').length;
    liigaGames ||= prev.matches.filter((m: AnyRec) => m.leagueId === 'liiga').length;
  }
  check(nhlGames > 0, 'NHL games found (today or last 5 days)');
  check(liigaGames > 0, 'Liiga games found (today or last 5 days)');
  const logos = day.teams.map((t: AnyRec) => t.logoUrl).filter(Boolean);
  check(logos.length > 0 && logos.every((u: string) => u.startsWith('https://')), `team logos are direct https (${logos[0]})`);

  for (const league of ['nhl', 'liiga']) {
    const st = await api.get<AnyRec>(`/v1/standings/${league}`);
    check(st.rows.length >= 15, `${league} standings rows=${st.rows.length} top=${st.teams[0]?.name}`);
    const leaders = await api.get<AnyRec>(`/v1/leaders/${league}`);
    const top = leaders.skaters?.[0]?.rows?.[0];
    check(!!top, `${league} leaders top=${top?.name} ${top?.valueText}`);
    const playerId = top?.playerId;
    if (playerId) {
      const raw = String(playerId).replace(`${league}:`, '');
      const p = await api.get<AnyRec>(`/v1/players/${league}/${encodeURIComponent(raw)}`);
      check(!!p.player?.lastName, `${league} player ${p.player?.firstName} ${p.player?.lastName} photo=${p.player?.headshotUrl}`);
    }
    const match = day.matches.find((m: AnyRec) => m.leagueId === league);
    if (match) {
      const key = String(match.id).split(':').slice(1).join(':');
      const detail = await api.get<AnyRec>(`/v1/matches/${league}/${encodeURIComponent(key)}`);
      check(!!detail.match?.id, `${league} match detail ${detail.match?.homeTeam?.name} - ${detail.match?.awayTeam?.name}`);
    }
    const teamKey = String(st.rows[0].teamId).split(':').slice(1).join(':');
    const team = await api.get<AnyRec>(`/v1/teams/${league}/${encodeURIComponent(teamKey)}`);
    check(!!team.team?.team && team.team.roster.length > 0, `${league} team profile ${team.team?.team?.name} roster=${team.team?.roster?.length} logo=${team.team?.team?.logoUrl}`);
  }
  if (fail.length) {
    console.error(`\n${fail.length} check(s) failed`);
    process.exit(1);
  }
  console.log('\nAll live checks passed');
}
main().catch((error) => {
  console.error(error);
  process.exit(1);
});
