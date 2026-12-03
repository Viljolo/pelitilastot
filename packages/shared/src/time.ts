const HELSINKI = 'Europe/Helsinki';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function parts(date: Date, timeZone: string) {
  const list = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => list.find((part) => part.type === type)?.value ?? '';
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
  };
}

export function helsinkiYmd(date: Date = new Date()): string {
  const p = parts(date, HELSINKI);
  return `${p.year}-${p.month}-${p.day}`;
}

export function formatHelsinkiTime(iso: string): string {
  const p = parts(new Date(iso), HELSINKI);
  return `${p.hour}.${p.minute}`;
}

export function addCalendarDays(ymd: string, delta: number): string {
  const [year, month, day] = ymd.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  utc.setUTCDate(utc.getUTCDate() + delta);
  return utc.toISOString().slice(0, 10);
}

export function nhlDatesForHelsinki(ymd: string): [string, string] {
  return [addCalendarDays(ymd, -1), ymd];
}

export function liigaSeasonEndingYear(ymd: string): number {
  const [year, month] = ymd.split('-').map(Number);
  return month >= 7 ? year + 1 : year;
}

export function nhlSeasonId(date: Date = new Date()): string {
  const [year, month] = helsinkiYmd(date).split('-').map(Number);
  const start = month >= 7 ? year : year - 1;
  return `${start}${start + 1}`;
}

export function seasonLabelFromSpan(raw: number | string): string {
  const text = String(raw);
  if (/^\d{8}$/.test(text)) return `${text.slice(0, 4)}-${text.slice(6)}`;
  const ending = Number(text);
  if (Number.isFinite(ending) && ending > 1900) return `${ending - 1}-${String(ending).slice(2)}`;
  return text;
}

export function dayChipLabel(ymd: string, today: string): string {
  if (ymd === today) return 'Tänään';
  if (ymd === addCalendarDays(today, -1)) return 'Eilen';
  if (ymd === addCalendarDays(today, 1)) return 'Huomenna';
  const [year, month, day] = ymd.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  const weekday = new Intl.DateTimeFormat('fi-FI', { weekday: 'short', timeZone: 'UTC' }).format(date).replace('.', '');
  return `${weekday} ${day}.${month}.`;
}

export function formatFinnishDate(ymd: string): string {
  const [year, month, day] = ymd.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  const formatted = new Intl.DateTimeFormat('fi-FI', {
    weekday: 'long',
    day: 'numeric',
    month: 'numeric',
    timeZone: 'UTC',
  }).format(date);
  const clean = formatted.replace(/\s+/g, ' ').trim();
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function helsinkiLocalToUtc(ymd: string, hour: number, minute: number): string {
  const [year, month, day] = ymd.split('-').map(Number);
  const target = `${pad(hour)}.${pad(minute)}`;
  for (const offset of [2, 3]) {
    const utc = new Date(Date.UTC(year, month - 1, day, hour - offset, minute));
    if (helsinkiYmd(utc) === ymd && formatHelsinkiTime(utc.toISOString()) === target) {
      return utc.toISOString();
    }
  }
  return new Date(Date.UTC(year, month - 1, day, hour - 2, minute)).toISOString();
}

export function formatClockSeconds(total: number): string {
  const seconds = Math.max(0, Math.floor(total));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${pad(rest)}`;
}

export function formatCountdown(targetIso: string, nowMs: number): string {
  const diff = new Date(targetIso).getTime() - nowMs;
  if (!Number.isFinite(diff) || diff <= 0) return 'alkaa pian';
  const total = Math.floor(diff / 1000);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (days > 0) return `${days} pv ${hours} t`;
  if (hours > 0) return `${hours} t ${mins} min`;
  if (mins > 0) return `${mins} min ${secs} s`;
  return `${secs} s`;
}
