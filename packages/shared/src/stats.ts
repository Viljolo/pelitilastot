import type { GoalieLine, SkaterLine, StandingRow, StatLine } from './types.js';

export const LIIGA_GOALIE_LEADERS_NOTE =
  'Liigan julkinen pistepörssi ei sisällä maalivahtien torjuntaprosenttia. SV% ja päästettyjen keskiarvo näkyvät pelaajasivulla, jos tietolähde ne palauttaa.';

export const NHL_CLUB_HISTORY_NOTE =
  'Aiemmat kaudet avautuvat kaudenvalitsimesta. Tämä näkymä on kuluva kausi.';

export function formatSavePct(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '';
  const pct = value <= 1 ? value * 100 : value;
  return `${pct.toFixed(1).replace('.', ',')} %`;
}

export function formatAverage(value: number | null, digits = 2): string {
  if (value == null || !Number.isFinite(value)) return '';
  return value.toFixed(digits).replace('.', ',');
}

export function formatPlusMinus(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '';
  if (value > 0) return `+${value}`;
  return String(value);
}

export function goalDifference(row: Pick<StandingRow, 'goalsFor' | 'goalsAgainst'>): number {
  return row.goalsFor - row.goalsAgainst;
}

export function formatGoalDifference(value: number): string {
  if (value > 0) return `+${value}`;
  return String(value);
}

export function overallStandings(rows: StandingRow[]): StandingRow[] {
  return [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const diff = goalDifference(b) - goalDifference(a);
    if (diff !== 0) return diff;
    return (a.leagueSequence ?? a.rank) - (b.leagueSequence ?? b.rank);
  });
}

export function statCells(line: StatLine): { label: string; value: string }[] {
  if (line.kind === 'goalie') return goalieCells(line);
  return skaterCells(line);
}

function skaterCells(line: SkaterLine): { label: string; value: string }[] {
  return [
    { label: 'O', value: String(line.gamesPlayed) },
    { label: 'M', value: String(line.goals) },
    { label: 'S', value: String(line.assists) },
    { label: 'P', value: String(line.points) },
    { label: '+/-', value: formatPlusMinus(line.plusMinus) },
  ];
}

function goalieCells(line: GoalieLine): { label: string; value: string }[] {
  return [
    { label: 'O', value: String(line.gamesPlayed) },
    { label: 'V', value: line.wins == null ? '' : String(line.wins) },
    { label: 'H', value: line.losses == null ? '' : String(line.losses) },
    { label: 'T%', value: formatSavePct(line.savePct) },
    { label: 'PAA', value: formatAverage(line.goalsAgainstAverage) },
  ];
}
