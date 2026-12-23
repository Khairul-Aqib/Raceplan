/** Strict HH:MM parser. Returns null for an empty value and throws for malformed input. */
export function parseHHMM(value: string): number | null {
  const v = (value ?? '').trim();
  if (!v) return null;
  const m = v.match(/^(\d{1,3}):([0-5]\d)$/);
  if (!m) throw new Error('Enter target and cutoff durations as HH:MM, for example 10:30.');
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Lenient clock parser used by form mirrors. */
export function parseClockMinutes(value: string): number | null {
  if (!value) return null;
  const a = value.split(':').map(Number);
  return a.length === 2 && a.every(Number.isFinite) ? a[0] * 60 + a[1] : null;
}

/** Minutes -> "3h 05m". */
export function fmtHM(mins: number): string {
  const m = Math.max(0, Math.round(mins));
  return Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm';
}

/** Seconds -> "H:MM". */
export function fmtDurationSeconds(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return '--';
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}:${String(m).padStart(2, '0')}`;
}

/** Clock label for the time of day after `elapsedMinutes`, with a "(+N day)" suffix. */
export function raceClockAt(startClock: string, elapsedMinutes: number): string | null {
  const m = String(startClock || '').match(/^(\d{2}):(\d{2})$/);
  if (!m) return null;
  let total = Number(m[1]) * 60 + Number(m[2]) + Math.max(0, Number(elapsedMinutes) || 0);
  total = Math.round(total);
  const day = Math.floor(total / 1440);
  const clock = ((total % 1440) + 1440) % 1440;
  return (
    String(Math.floor(clock / 60)).padStart(2, '0') +
    ':' +
    String(clock % 60).padStart(2, '0') +
    (day ? ` (+${day} day${day === 1 ? '' : 's'})` : '')
  );
}

/** Local calendar date (YYYY-MM-DD) for an epoch-ms timestamp. Not UTC. */
export function localDateString(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Start of the local day for a YYYY-MM-DD string. */
export function startOfLocalDay(date: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const d = new Date(date + 'T00:00:00');
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Whole days since a local date, never negative. Counts the whole of today as day 0. */
export function daysSince(date: string | null | undefined, now = new Date()): number | null {
  if (!date) return null;
  const d = startOfLocalDay(date);
  if (!d) return null;
  return Math.max(0, (now.getTime() - d.getTime()) / 86400000);
}
