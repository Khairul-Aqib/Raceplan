/** The plan reduced to what a runner needs at each point on race day. */
import type { SimulationResult } from './simulation';
import { parseClockMinutes, raceClockAt } from './time';

export interface SheetPoint {
  label: string;
  km: number;
  eta: string;
  cutoff: string | null;
  overCutoff: boolean;
  /** What happens at this point: stop type, planned minutes, notes. */
  here: string | null;
  /** Clock times to take fuel between this point and the next. */
  fuelTimes: string[];
}

/** Minutes after the start at which a clock-time cutoff falls (under 24 hours, as for the race cutoff). */
function cutoffAfterStart(startClock: string, cutoff: string): number | null {
  const start = parseClockMinutes(startClock), end = parseClockMinutes(cutoff);
  return start === null || end === null ? null : (end - start + 1440) % 1440 || 1440;
}

export function raceSheet(result: SimulationResult): SheetPoint[] {
  const clock = (mins: number) => raceClockAt(result.raceStartClock, mins) ?? '--';
  const stops = result.rows.flatMap((r) => r.stops);
  const looped = result.format !== 'point';
  const fuel = result.rows.flatMap((r) => r.fuelDueMinutes);
  const late = (at: number, cutoff: string | null) => {
    const limit = cutoff ? cutoffAfterStart(result.raceStartClock, cutoff) : null;
    return limit !== null && Math.round(at) > limit;
  };

  const perLap = looped ? stops.length / result.lapCount : stops.length;
  const points = stops.map((s, i) => {
    // A clock-time cutoff cannot apply to every lap, so loop races show only the race cutoff.
    const cutoff = !looped && s.cutoff ? s.cutoff : null;
    const lap = looped ? `Lap ${Math.floor(i / perLap) + 1} · ` : '';
    return {
      label: `${lap}CP${(i % perLap) + 1}`,
      km: s.km,
      at: s.elapsedAtArrival,
      cutoff,
      overCutoff: late(s.elapsedAtArrival, cutoff),
      here: [s.type, s.minutes ? `${s.minutes} min` : '', s.notes].filter(Boolean).join(' · '),
    };
  });
  const finishCutoff = result.cutoffRaw || null;
  const all = [
    { label: 'START', km: 0, at: 0, cutoff: null, overCutoff: false, here: null as string | null },
    ...points,
    { label: 'FINISH', km: result.rows.length ? result.rows[result.rows.length - 1].end : 0, at: result.elapsedMinutes, cutoff: finishCutoff, overCutoff: late(result.elapsedMinutes, finishCutoff), here: null },
  ];
  return all.map(({ at, ...p }, i) => {
    const next = all[i + 1];
    return {
      ...p,
      eta: clock(at),
      fuelTimes: next ? fuel.filter((t) => t > at + 0.001 && t <= next.at + 0.001).map(clock) : [],
    };
  });
}
