import { seasonLabelFromSpan, type GoalieLine, type SkaterLine, type StatLine } from '@tulospalvelu/shared';
import { num, numOrNull, text } from '../util.js';

export function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

export function skaterLine(raw: Record<string, unknown> | undefined): SkaterLine | null {
  if (!raw) return null;
  const games = numOrNull(raw.gamesPlayed ?? raw.playedGames ?? raw.games);
  if (games == null && numOrNull(raw.points) == null && numOrNull(raw.goals) == null) return null;
  const goals = num(raw.goals);
  const assists = num(raw.assists);
  return {
    kind: 'skater',
    gamesPlayed: games ?? 0,
    goals,
    assists,
    points: num(raw.points, goals + assists),
    plusMinus: numOrNull(raw.plusMinus),
    penaltyMinutes: numOrNull(raw.pim ?? raw.penaltyMinutes),
  };
}

export function goalieLine(raw: Record<string, unknown> | undefined): GoalieLine | null {
  if (!raw) return null;
  const save = numOrNull(raw.savePctg ?? raw.savePercentage ?? raw.savePct);
  const gaa = numOrNull(raw.goalsAgainstAvg ?? raw.goalsAgainstAverage);
  const games = numOrNull(raw.gamesPlayed ?? raw.games);
  if (save == null && gaa == null && numOrNull(raw.wins) == null && games == null) return null;
  return {
    kind: 'goalie',
    gamesPlayed: games ?? 0,
    wins: numOrNull(raw.wins),
    losses: numOrNull(raw.losses),
    otLosses: numOrNull(raw.otLosses ?? raw.overtimeLosses),
    savePct: normalizeSavePct(save),
    goalsAgainstAverage: gaa,
    shutouts: numOrNull(raw.shutouts ?? raw.shutOut),
  };
}

export function normalizeSavePct(value: number | null): number | null {
  if (value == null) return null;
  if (value > 1 && value <= 100) return value / 100;
  return value;
}

export function statLineFor(raw: Record<string, unknown> | undefined, goalie: boolean): StatLine | null {
  if (!raw) return null;
  if (goalie || raw.savePctg != null || raw.savePercentage != null || raw.goalsAgainstAvg != null || raw.goalsAgainstAverage != null) {
    return goalieLine(raw);
  }
  return skaterLine(raw);
}

export function seasonLabel(raw: unknown): string {
  return seasonLabelFromSpan(typeof raw === 'number' || typeof raw === 'string' ? raw : text(raw));
}

export function finnishDecimal(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const lastComma = trimmed.lastIndexOf(',');
  const lastDot = trimmed.lastIndexOf('.');
  let normalized = trimmed;
  if (lastComma >= 0 && lastDot >= 0) {
    normalized = lastDot > lastComma ? trimmed.replace(/,/g, '') : trimmed.replace(/\./g, '').replace(',', '.');
  } else if (lastComma >= 0) {
    normalized = trimmed.replace(',', '.');
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}
