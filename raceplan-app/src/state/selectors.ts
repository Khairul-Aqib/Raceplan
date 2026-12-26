import { useMemo } from 'react';
import { assessAthlete } from '../domain/athlete';
import { runSimulation, type SimulationResult } from '../domain/simulation';
import { isUsableRun } from '../domain/athlete';
import { useStore } from './store';

/** Athlete assessment, recomputed whenever activities or profile inputs change. */
export function useAssessment() {
  const activities = useStore((s) => s.activities);
  const profile = useStore((s) => s.profile);
  return useMemo(() => (activities.length ? assessAthlete(activities, profile) : null), [activities, profile]);
}

export type StrategyState =
  | { kind: 'waiting'; message: string }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; result: SimulationResult };

/**
 * Race simulation derived from the current inputs. It re-runs automatically when the
 * course, schedule, stops, strategy or athlete data change, so no hidden button, timers or
 * DOM observers are needed.
 */
export function computeStrategy(s: ReturnType<typeof useStore.getState>): StrategyState {
  const runs = s.activities.filter(isUsableRun);
  const hasCourse = !!(s.course && s.course.segments.length);
  if (!hasCourse) return { kind: 'waiting', message: 'Add a GPX course, race date and start time. Confirm athlete data ownership if running activities are imported.' } as StrategyState;
  if (!s.race.date || !s.race.start) return { kind: 'waiting', message: 'Add a GPX course, race date and start time. Confirm athlete data ownership if running activities are imported.' };
  if (runs.length && !s.ownershipConfirmed) return { kind: 'waiting', message: 'Confirm that the imported running activities belong to the athlete being planned, then the strategy will generate.' };
  try {
    const result = runSimulation({
      course: s.course!,
      format: s.race.format,
      loopCount: Number(s.race.loopCount),
      timeLimitHours: Number(s.race.loopTimeLimit),
      stops: s.stops,
      ambition: s.strategy.ambition,
      carb: Number(s.strategy.carb),
      fuel: s.fuel,
      startClock: s.race.start,
      startDate: s.race.date,
      targetRaw: s.strategy.targetTime,
      cutoffRaw: s.race.cutoff,
      activities: s.activities,
      ownershipConfirmed: s.ownershipConfirmed,
      forecast: s.forecast,
    });
    return { kind: 'ready', result };
  } catch (e) {
    return { kind: 'error', message: e instanceof Error ? e.message : String(e) };
  }
}

export function useStrategy(): StrategyState {
  const s = useStore();
  return useMemo(() => computeStrategy(s), [s.course, s.race.format, s.race.loopCount, s.race.loopTimeLimit, s.race.date, s.race.start, s.race.cutoff, s.stops, s.strategy, s.fuel, s.activities, s.ownershipConfirmed, s.forecast]);
}
