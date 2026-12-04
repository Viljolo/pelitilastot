import type { BoxGoalie, BoxSkater, GoalieStatRow, RosterPlayer, SkaterStatRow, StatsTable, Team } from './types.js';

/* ---------- nationality ---------- */

const COUNTRIES: Record<string, { iso2: string; name: string }> = {
  FIN: { iso2: 'FI', name: 'Suomi' },
  SWE: { iso2: 'SE', name: 'Ruotsi' },
  CAN: { iso2: 'CA', name: 'Kanada' },
  USA: { iso2: 'US', name: 'Yhdysvallat' },
  CZE: { iso2: 'CZ', name: 'Tšekki' },
  SVK: { iso2: 'SK', name: 'Slovakia' },
  RUS: { iso2: 'RU', name: 'Venäjä' },
  BLR: { iso2: 'BY', name: 'Valko-Venäjä' },
  LAT: { iso2: 'LV', name: 'Latvia' },
  LVA: { iso2: 'LV', name: 'Latvia' },
  GER: { iso2: 'DE', name: 'Saksa' },
  DEU: { iso2: 'DE', name: 'Saksa' },
  SUI: { iso2: 'CH', name: 'Sveitsi' },
  CHE: { iso2: 'CH', name: 'Sveitsi' },
  AUT: { iso2: 'AT', name: 'Itävalta' },
  DEN: { iso2: 'DK', name: 'Tanska' },
  DNK: { iso2: 'DK', name: 'Tanska' },
  NOR: { iso2: 'NO', name: 'Norja' },
  FRA: { iso2: 'FR', name: 'Ranska' },
  SLO: { iso2: 'SI', name: 'Slovenia' },
  SVN: { iso2: 'SI', name: 'Slovenia' },
  KAZ: { iso2: 'KZ', name: 'Kazakstan' },
  UKR: { iso2: 'UA', name: 'Ukraina' },
  GBR: { iso2: 'GB', name: 'Iso-Britannia' },
  ITA: { iso2: 'IT', name: 'Italia' },
  POL: { iso2: 'PL', name: 'Puola' },
  HUN: { iso2: 'HU', name: 'Unkari' },
  EST: { iso2: 'EE', name: 'Viro' },
  LTU: { iso2: 'LT', name: 'Liettua' },
  NED: { iso2: 'NL', name: 'Alankomaat' },
  NLD: { iso2: 'NL', name: 'Alankomaat' },
  JPN: { iso2: 'JP', name: 'Japani' },
  KOR: { iso2: 'KR', name: 'Etelä-Korea' },
  CHN: { iso2: 'CN', name: 'Kiina' },
  AUS: { iso2: 'AU', name: 'Australia' },
  BEL: { iso2: 'BE', name: 'Belgia' },
  CRO: { iso2: 'HR', name: 'Kroatia' },
  HRV: { iso2: 'HR', name: 'Kroatia' },
  ROU: { iso2: 'RO', name: 'Romania' },
  SRB: { iso2: 'RS', name: 'Serbia' },
  BRA: { iso2: 'BR', name: 'Brasilia' },
  MEX: { iso2: 'MX', name: 'Meksiko' },
  ISR: { iso2: 'IL', name: 'Israel' },
  ESP: { iso2: 'ES', name: 'Espanja' },
  ISL: { iso2: 'IS', name: 'Islanti' },
  IRL: { iso2: 'IE', name: 'Irlanti' },
  NZL: { iso2: 'NZ', name: 'Uusi-Seelanti' },
  RSA: { iso2: 'ZA', name: 'Etelä-Afrikka' },
  ZAF: { iso2: 'ZA', name: 'Etelä-Afrikka' },
  JAM: { iso2: 'JM', name: 'Jamaika' },
  NGA: { iso2: 'NG', name: 'Nigeria' },
  HAI: { iso2: 'HT', name: 'Haiti' },
  BUL: { iso2: 'BG', name: 'Bulgaria' },
  BGR: { iso2: 'BG', name: 'Bulgaria' },
  GRE: { iso2: 'GR', name: 'Kreikka' },
  ARG: { iso2: 'AR', name: 'Argentiina' },
  VEN: { iso2: 'VE', name: 'Venezuela' },
  TAI: { iso2: 'TW', name: 'Taiwan' },
  TWN: { iso2: 'TW', name: 'Taiwan' },
  BRN: { iso2: 'BN', name: 'Brunei' },
  BIH: { iso2: 'BA', name: 'Bosnia ja Hertsegovina' },
};

export function normalizeCountry(code: string | null | undefined): string | null {
  const value = (code ?? '').trim().toUpperCase();
  if (!value) return null;
  if (value.length === 2) {
    const hit = Object.entries(COUNTRIES).find(([, info]) => info.iso2 === value);
    return hit ? hit[0] : value;
  }
  return value;
}

export function countryFlag(code: string | null | undefined): string {
  const key = normalizeCountry(code);
  if (!key) return '';
  const iso2 = COUNTRIES[key]?.iso2 ?? (key.length === 2 ? key : '');
  if (!/^[A-Z]{2}$/.test(iso2)) return '';
  return String.fromCodePoint(...[...iso2].map((char) => 0x1f1e6 + char.charCodeAt(0) - 65));
}

export function countryName(code: string | null | undefined): string {
  const key = normalizeCountry(code);
  if (!key) return 'Tuntematon';
  return COUNTRIES[key]?.name ?? key;
}

/* ---------- formatting ---------- */

export function formatToi(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  return `${minutes}:${String(total % 60).padStart(2, '0')}`;
}

function pct(value: number | null, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '';
  const scaled = value <= 1 ? value * 100 : value;
  return scaled.toFixed(digits).replace('.', ',');
}

function plain(value: number | null | undefined): string {
  return value == null || !Number.isFinite(value) ? '' : String(value);
}

function signed(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '';
  return value > 0 ? `+${value}` : String(value);
}

function decimal(value: number | null | undefined, digits: number): string {
  if (value == null || !Number.isFinite(value)) return '';
  return value.toFixed(digits).replace('.', ',');
}

function savePctText(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '';
  const fraction = value > 1 ? value / 100 : value;
  return fraction.toFixed(3).replace(/^0/, '').replace('.', ',');
}

/* ---------- columns ---------- */

export interface StatColumn<Row, Key extends string = string> {
  key: Key;
  label: string;
  title: string;
  /** Lower number = more important. Columns are added in priority order while they fit. */
  priority: number;
  width: number;
  /** Ascending sort is the natural "best first" order (e.g. goals against average). */
  ascending?: boolean;
  value: (row: Row) => number | null;
  format: (row: Row) => string;
}

export type SkaterKey =
  | 'gamesPlayed'
  | 'goals'
  | 'assists'
  | 'points'
  | 'plusMinus'
  | 'penaltyMinutes'
  | 'shots'
  | 'shootingPct'
  | 'powerPlayGoals'
  | 'toiPerGame'
  | 'faceoffPct'
  | 'pointsPerGame';

export type GoalieKey =
  | 'gamesPlayed'
  | 'wins'
  | 'losses'
  | 'otLosses'
  | 'savePct'
  | 'goalsAgainstAverage'
  | 'shutouts'
  | 'saves'
  | 'shotsAgainst'
  | 'goalsAgainst';

export const SKATER_COLUMNS: StatColumn<SkaterStatRow, SkaterKey>[] = [
  { key: 'gamesPlayed', label: 'O', title: 'Ottelut', priority: 1, width: 32, value: (r) => r.gamesPlayed, format: (r) => plain(r.gamesPlayed) },
  { key: 'goals', label: 'M', title: 'Maalit', priority: 2, width: 32, value: (r) => r.goals, format: (r) => plain(r.goals) },
  { key: 'assists', label: 'S', title: 'Syötöt', priority: 3, width: 32, value: (r) => r.assists, format: (r) => plain(r.assists) },
  { key: 'points', label: 'P', title: 'Pisteet', priority: 0, width: 34, value: (r) => r.points, format: (r) => plain(r.points) },
  { key: 'plusMinus', label: '+/-', title: 'Plus/miinus', priority: 4, width: 38, value: (r) => r.plusMinus, format: (r) => signed(r.plusMinus) },
  { key: 'penaltyMinutes', label: 'JM', title: 'Jäähyminuutit', priority: 7, width: 36, value: (r) => r.penaltyMinutes, format: (r) => plain(r.penaltyMinutes) },
  { key: 'shots', label: 'L', title: 'Laukaukset', priority: 6, width: 38, value: (r) => r.shots, format: (r) => plain(r.shots) },
  { key: 'shootingPct', label: 'L%', title: 'Laukaisuprosentti', priority: 9, width: 44, value: (r) => r.shootingPct, format: (r) => pct(r.shootingPct) },
  { key: 'powerPlayGoals', label: 'YVM', title: 'Ylivoimamaalit', priority: 8, width: 38, value: (r) => r.powerPlayGoals, format: (r) => plain(r.powerPlayGoals) },
  { key: 'toiPerGame', label: 'Aika', title: 'Peliaika / ottelu', priority: 5, width: 48, value: (r) => r.toiPerGame, format: (r) => formatToi(r.toiPerGame) },
  { key: 'faceoffPct', label: 'A%', title: 'Aloitusvoitto-%', priority: 10, width: 44, value: (r) => r.faceoffPct, format: (r) => pct(r.faceoffPct) },
  { key: 'pointsPerGame', label: 'P/O', title: 'Pisteet / ottelu', priority: 11, width: 42, value: (r) => r.pointsPerGame, format: (r) => decimal(r.pointsPerGame, 2) },
];

export const GOALIE_COLUMNS: StatColumn<GoalieStatRow, GoalieKey>[] = [
  { key: 'gamesPlayed', label: 'O', title: 'Ottelut', priority: 1, width: 32, value: (r) => r.gamesPlayed, format: (r) => plain(r.gamesPlayed) },
  { key: 'wins', label: 'V', title: 'Voitot', priority: 2, width: 32, value: (r) => r.wins, format: (r) => plain(r.wins) },
  { key: 'savePct', label: 'T%', title: 'Torjuntaprosentti', priority: 0, width: 48, value: (r) => r.savePct, format: (r) => savePctText(r.savePct) },
  { key: 'goalsAgainstAverage', label: 'PAA', title: 'Päästettyjen keskiarvo', priority: 3, width: 44, ascending: true, value: (r) => r.goalsAgainstAverage, format: (r) => decimal(r.goalsAgainstAverage, 2) },
  { key: 'losses', label: 'H', title: 'Häviöt', priority: 5, width: 32, value: (r) => r.losses, format: (r) => plain(r.losses) },
  { key: 'otLosses', label: 'JH', title: 'Jatkoaikahäviöt', priority: 7, width: 32, value: (r) => r.otLosses, format: (r) => plain(r.otLosses) },
  { key: 'shutouts', label: 'NP', title: 'Nollapelit', priority: 4, width: 32, value: (r) => r.shutouts, format: (r) => plain(r.shutouts) },
  { key: 'saves', label: 'TO', title: 'Torjunnat', priority: 8, width: 42, value: (r) => r.saves, format: (r) => plain(r.saves) },
  { key: 'shotsAgainst', label: 'LV', title: 'Laukaukset vastaan', priority: 6, width: 42, value: (r) => r.shotsAgainst, format: (r) => plain(r.shotsAgainst) },
  { key: 'goalsAgainst', label: 'PM', title: 'Päästetyt maalit', priority: 9, width: 36, ascending: true, value: (r) => r.goalsAgainst, format: (r) => plain(r.goalsAgainst) },
];

/**
 * Picks the columns that fit in `available` points, most important first,
 * keeping the original column order. Columns with no data in any row are skipped.
 */
export function fitColumns<Row, Key extends string>(
  columns: StatColumn<Row, Key>[],
  rows: Row[],
  available: number,
  gap = 4,
): StatColumn<Row, Key>[] {
  const withData = columns.filter((column) => rows.length === 0 || rows.some((row) => column.value(row) != null));
  const chosen = new Set<Key>();
  let used = 0;
  for (const column of [...withData].sort((a, b) => a.priority - b.priority)) {
    const need = column.width + gap;
    if (used + need > available) continue;
    used += need;
    chosen.add(column.key);
  }
  return withData.filter((column) => chosen.has(column.key));
}

/* ---------- sorting & filtering ---------- */

export type SortDir = 'asc' | 'desc';

export function sortStatRows<Row extends { name: string }>(
  rows: Row[],
  column: Pick<StatColumn<Row>, 'value'>,
  dir: SortDir,
  tieBreak?: (row: Row) => number | null,
): Row[] {
  const factor = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const av = column.value(a);
    const bv = column.value(b);
    if (av == null && bv == null) return a.name.localeCompare(b.name, 'fi');
    if (av == null) return 1;
    if (bv == null) return -1;
    if (av !== bv) return (av - bv) * factor;
    if (tieBreak) {
      const at = tieBreak(a) ?? 0;
      const bt = tieBreak(b) ?? 0;
      if (at !== bt) return bt - at;
    }
    return a.name.localeCompare(b.name, 'fi');
  });
}

export interface StatFilter {
  query?: string;
  teamId?: string | null;
  group?: 'all' | 'forward' | 'defense';
  nationality?: string | null;
}

function fold(value: string): string {
  return value
    .toLocaleLowerCase('fi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function filterStatRows<Row extends { name: string; teamId: string | null; teamName: string; teamAbbrev: string; nationality: string | null; group?: string }>(
  rows: Row[],
  filter: StatFilter,
): Row[] {
  const query = fold(filter.query?.trim() ?? '');
  const nationality = normalizeCountry(filter.nationality);
  return rows.filter((row) => {
    if (filter.teamId && row.teamId !== filter.teamId) return false;
    if (filter.group && filter.group !== 'all' && row.group && row.group !== filter.group) return false;
    if (nationality && normalizeCountry(row.nationality) !== nationality) return false;
    if (query) {
      const hay = fold(`${row.name} ${row.teamName} ${row.teamAbbrev} ${countryName(row.nationality)}`);
      if (!query.split(/\s+/).every((part) => hay.includes(part))) return false;
    }
    return true;
  });
}

/** Goalies with at least 30 % of the busiest goalie's games, so save % rankings are meaningful. */
export function qualifiedGoalies(rows: GoalieStatRow[], share = 0.3): GoalieStatRow[] {
  const most = rows.reduce((max, row) => Math.max(max, row.gamesPlayed), 0);
  const min = Math.max(1, Math.ceil(most * share));
  return rows.filter((row) => row.gamesPlayed >= min);
}

export function teamOptions(rows: { teamId: string | null; teamName: string; teamAbbrev: string }[]): { id: string; label: string }[] {
  const map = new Map<string, string>();
  for (const row of rows) {
    if (!row.teamId) continue;
    if (!map.has(row.teamId)) map.set(row.teamId, row.teamName || row.teamAbbrev);
  }
  return [...map.entries()].map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label, 'fi'));
}

export function nationalityOptions(rows: { nationality: string | null }[]): { code: string; label: string; flag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const code = normalizeCountry(row.nationality);
    if (!code) continue;
    counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([code, count]) => ({ code, label: countryName(code), flag: countryFlag(code), count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'fi'));
}

/** Per-game box score columns. */
export const BOX_SKATER_COLUMNS: StatColumn<BoxSkater>[] = [
  { key: 'goals', label: 'M', title: 'Maalit', priority: 1, width: 28, value: (r) => r.goals, format: (r) => plain(r.goals) },
  { key: 'assists', label: 'S', title: 'Syötöt', priority: 1, width: 28, value: (r) => r.assists, format: (r) => plain(r.assists) },
  { key: 'points', label: 'P', title: 'Pisteet', priority: 0, width: 28, value: (r) => r.points, format: (r) => plain(r.points) },
  { key: 'plusMinus', label: '+/-', title: 'Plus/miinus', priority: 2, width: 34, value: (r) => r.plusMinus, format: (r) => signed(r.plusMinus) },
  { key: 'shots', label: 'L', title: 'Laukaukset', priority: 3, width: 28, value: (r) => r.shots, format: (r) => plain(r.shots) },
  { key: 'penaltyMinutes', label: 'JM', title: 'Jäähyminuutit', priority: 4, width: 30, value: (r) => r.penaltyMinutes, format: (r) => plain(r.penaltyMinutes) },
  { key: 'toi', label: 'Aika', title: 'Peliaika', priority: 5, width: 46, value: (r) => r.toiSeconds, format: (r) => formatToi(r.toiSeconds) },
];

export const BOX_GOALIE_COLUMNS: StatColumn<BoxGoalie>[] = [
  { key: 'shotsAgainst', label: 'L', title: 'Laukaukset', priority: 2, width: 30, value: (r) => r.shotsAgainst, format: (r) => plain(r.shotsAgainst) },
  { key: 'saves', label: 'TO', title: 'Torjunnat', priority: 0, width: 30, value: (r) => r.saves, format: (r) => plain(r.saves) },
  { key: 'goalsAgainst', label: 'PM', title: 'Päästetyt maalit', priority: 1, width: 30, ascending: true, value: (r) => r.goalsAgainst, format: (r) => plain(r.goalsAgainst) },
  { key: 'savePct', label: 'T%', title: 'Torjuntaprosentti', priority: 0, width: 48, value: (r) => r.savePct, format: (r) => savePctText(r.savePct) },
  { key: 'toi', label: 'Aika', title: 'Peliaika', priority: 3, width: 46, value: (r) => r.toiSeconds, format: (r) => formatToi(r.toiSeconds) },
];

/** Team totals for the match summary, derived from the box score. */
export function boxTotals(team: { skaters: BoxSkater[] } | undefined): { penaltyMinutes: number | null; shots: number | null } {
  if (!team?.skaters.length) return { penaltyMinutes: null, shots: null };
  const sum = (pick: (row: BoxSkater) => number | null) => {
    const values = team.skaters.map(pick).filter((value): value is number => value != null);
    return values.length ? values.reduce((total, value) => total + value, 0) : null;
  };
  return { penaltyMinutes: sum((row) => row.penaltyMinutes), shots: sum((row) => row.shots) };
}

/**
 * Team roster as stat rows. Prefers the league stats table (has nationality,
 * shots, TOI…) and falls back to the roster's own stat lines.
 */
export function teamStatRows(
  team: Team,
  roster: RosterPlayer[],
  table: StatsTable | null | undefined,
): { skaters: SkaterStatRow[]; goalies: GoalieStatRow[] } {
  const fromTable = {
    skaters: (table?.skaters ?? []).filter((row) => row.teamId === team.id),
    goalies: (table?.goalies ?? []).filter((row) => row.teamId === team.id),
  };
  const ids = new Set([...fromTable.skaters, ...fromTable.goalies].map((row) => row.playerId));
  const base = { teamId: team.id, teamName: team.shortName || team.name, teamAbbrev: team.abbrev || team.shortName || '' };
  const skaters = [...fromTable.skaters];
  const goalies = [...fromTable.goalies];
  for (const player of roster) {
    if (ids.has(player.id)) continue;
    const stats = player.stats;
    if (player.group === 'goalie') {
      const line = stats?.kind === 'goalie' ? stats : null;
      goalies.push({
        ...base,
        playerId: player.id,
        name: player.name,
        nationality: null,
        gamesPlayed: line?.gamesPlayed ?? 0,
        wins: line?.wins ?? null,
        losses: line?.losses ?? null,
        otLosses: line?.otLosses ?? null,
        savePct: line?.savePct == null ? null : line.savePct > 1 ? line.savePct / 100 : line.savePct,
        goalsAgainstAverage: line?.goalsAgainstAverage ?? null,
        shutouts: line?.shutouts ?? null,
        saves: null,
        shotsAgainst: null,
        goalsAgainst: null,
      });
    } else {
      const line = stats?.kind === 'skater' ? stats : null;
      const games = line?.gamesPlayed ?? 0;
      skaters.push({
        ...base,
        playerId: player.id,
        name: player.name,
        group: player.group === 'defense' ? 'defense' : 'forward',
        positionCode: player.position,
        nationality: null,
        gamesPlayed: games,
        goals: line?.goals ?? 0,
        assists: line?.assists ?? 0,
        points: line?.points ?? 0,
        plusMinus: line?.plusMinus ?? null,
        penaltyMinutes: line?.penaltyMinutes ?? null,
        shots: null,
        shootingPct: null,
        powerPlayGoals: null,
        toiPerGame: null,
        faceoffPct: null,
        pointsPerGame: games ? (line?.points ?? 0) / games : null,
      });
    }
  }
  return { skaters, goalies };
}
