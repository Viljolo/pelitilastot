import type { MatchEvent, MatchStatus, PeriodKind, Strength } from './types.js';
import { formatClockSeconds, formatHelsinkiTime } from './time.js';

export function strengthLabel(strength?: Strength): string {
  switch (strength) {
    case 'pp':
      return 'YV';
    case 'sh':
      return 'AV';
    case 'en':
      return 'TM';
    case 'ps':
      return 'RL';
    default:
      return '';
  }
}

export function periodTitle(kind: PeriodKind, period: number): string {
  if (kind === 'overtime' || kind === 'extra-time') return 'Jatkoaika';
  if (kind === 'shootout') return 'Voittolaukaukset';
  if (kind === 'penalties') return 'Rankkarit';
  if (kind === 'half') {
    if (period === 1) return '1. puoliaika';
    if (period === 2) return '2. puoliaika';
    return `${period}. puoliaika`;
  }
  return `${period}. erä`;
}

export function periodShort(kind: PeriodKind, period: number): string {
  if (kind === 'overtime' || kind === 'extra-time') return 'JA';
  if (kind === 'shootout' || kind === 'penalties') return 'VL';
  return String(period);
}

export function statusLabel(status: MatchStatus, startUtc: string): string {
  if (status === 'live') return 'LIVE';
  if (status === 'intermission') return 'Erätauko';
  if (status === 'finished') return 'Päättynyt';
  if (status === 'postponed') return 'Siirretty';
  if (status === 'cancelled') return 'Peruttu';
  return formatHelsinkiTime(startUtc);
}

export function clockLabel(input: {
  status: MatchStatus;
  startUtc: string;
  clock?: { kind: 'countdown' | 'elapsed'; seconds: number; period: number; periodKind: PeriodKind };
}): string {
  if (input.status === 'live' || input.status === 'intermission') {
    if (input.status === 'intermission') return 'Erätauko';
    if (!input.clock) return 'LIVE';
    const period = periodTitle(input.clock.periodKind, input.clock.period);
    return `${period} ${formatClockSeconds(input.clock.seconds)}`;
  }
  return statusLabel(input.status, input.startUtc);
}

export function describeEvent(event: MatchEvent): { title: string; detail: string; time: string } {
  if (event.type === 'goal') {
    const assists = event.assists.map((player) => player.name).filter(Boolean);
    const bits = [strengthLabel(event.strength), assists.length ? `syötöt ${assists.join(', ')}` : ''].filter(
      Boolean,
    );
    return {
      title: event.scorer.name || 'Maali',
      detail: bits.join(', '),
      time: formatClockSeconds(event.seconds),
    };
  }
  if (event.type === 'penalty') {
    return {
      title: event.player?.name || 'Jäähy',
      detail: `${event.minutes} min, ${event.reason}`,
      time: formatClockSeconds(event.seconds),
    };
  }
  if (event.type === 'card') {
    return {
      title: event.player.name,
      detail: event.color === 'red' ? 'Punainen kortti' : 'Keltainen kortti',
      time: `${event.minute}'`,
    };
  }
  return {
    title: 'Vaihto',
    detail: `${event.in.name} sisään, ${event.out.name} ulos`,
    time: `${event.minute}'`,
  };
}

export function formatUpdated(iso: string, stale: boolean): string {
  const clock = formatHelsinkiTime(iso);
  return stale ? `Päivitetty ${clock}, vanha tieto` : `Päivitetty ${clock}`;
}
