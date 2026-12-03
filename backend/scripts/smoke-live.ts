import { helsinkiYmd } from '@tulospalvelu/shared';
import { parseLiigaGamesPayload } from '../src/adapters/liiga.js';
import { parseNhlScorePayload } from '../src/adapters/nhl.js';
import { nhlDatesForHelsinki } from '@tulospalvelu/shared';
import { liigaSeasonEndingYear } from '@tulospalvelu/shared';
import { createHttpFetcher } from '../src/http.js';

const fetchJson = createHttpFetcher();
const today = helsinkiYmd();
const season = liigaSeasonEndingYear(today);
const [nhlA, nhlB] = nhlDatesForHelsinki(today);
const fetchedAt = new Date().toISOString();

const nhlPayloads = await Promise.all([
  fetchJson(`https://api-web.nhle.com/v1/score/${nhlA}`),
  fetchJson(`https://api-web.nhle.com/v1/score/${nhlB}`),
]);
const nhl = nhlPayloads.flatMap((payload) => parseNhlScorePayload(payload, { helsinkiDate: today, fetchedAt }));
const standings = await fetchJson('https://api-web.nhle.com/v1/standings/now');
const standingCount = Array.isArray((standings as { standings?: unknown[] }).standings)
  ? (standings as { standings: unknown[] }).standings.length
  : 0;

const liigaPayload = await fetchJson(
  `https://liiga.fi/api/v2/games?tournament=runkosarja&season=${season}&date=${today}`,
);
const liiga = parseLiigaGamesPayload(liigaPayload, { fetchedAt, helsinkiDate: today });
const liigaStandings = await fetchJson(`https://liiga.fi/api/v2/standings?season=${season}&tournament=runkosarja`);
const liigaRows = Array.isArray((liigaStandings as { season?: unknown[] }).season)
  ? (liigaStandings as { season: unknown[] }).season.length
  : 0;

const report = {
  ok: nhl.length >= 0 && liiga.length >= 0 && standingCount === 32 && liigaRows > 0,
  today,
  season,
  nhlGames: nhl.length,
  nhlStandings: standingCount,
  liigaGames: liiga.length,
  liigaStandings: liigaRows,
  sample: {
    nhl: nhl.slice(0, 2).map((match) => ({
      id: match.id,
      status: match.status,
      away: match.awayTeam?.name,
      home: match.homeTeam?.name,
      score: [match.away.score, match.home.score],
    })),
    liiga: liiga.slice(0, 2).map((match) => ({
      id: match.id,
      status: match.status,
      away: match.awayTeam?.name,
      home: match.homeTeam?.name,
      score: [match.away.score, match.home.score],
    })),
  },
};

console.log(JSON.stringify(report, null, 2));
if (!report.ok) process.exit(1);
