import { describe, expect, it } from 'vitest';
import { pointAt } from './profile';
import { raceSheet } from './raceSheet';
import { runSimulation, type SimulationInput } from './simulation';
import { analyseTrack, buildCourse } from './track';

// A straight 10 km line climbing steadily from 100 m to 600 m.
const course = buildCourse(analyseTrack(Array.from({ length: 501 }, (_, i) => ({ lat: 3 + (i * 0.02) / 111.195, lon: 101, ele: 100 + i, time: null, hr: null }))));
const stop = (km: number, extra = {}) => ({ id: `s${km}`, km, type: 'Water / aid station', minutes: 5, source: 'x', notes: 'refill', ...extra });
const input: SimulationInput = {
  course, format: 'point', loopCount: 1, timeLimitHours: 24, stops: [stop(4, { cutoff: '06:30' }), stop(8, { cutoff: '12:00' })],
  ambition: 'complete', carb: 40, fuel: { name: 'Test gel', carbs: 20 }, startClock: '06:00', startDate: '2027-01-17',
  targetRaw: '', cutoffRaw: '14:00', activities: [], ownershipConfirmed: false, forecast: null,
};

describe('course position', () => {
  it('interpolates position, height and gradient along the route', () => {
    const p = pointAt(course, 5);
    expect(p.lat).toBeCloseTo(3 + 5 / 111.195, 3);
    expect(p.ele).toBeGreaterThan(340);
    expect(p.ele).toBeLessThan(360);
    expect(p.grade).toBeCloseTo(5, 0);
    expect(pointAt(course, 999).km).toBeCloseTo(course.distance, 5);
  });
});

describe('race-day sheet', () => {
  it('lists start, checkpoints and finish with arrival times, cutoffs and fuel', () => {
    const result = runSimulation(input);
    const points = raceSheet(result);
    expect(points.map((p) => p.label)).toEqual(['START', 'CP1', 'CP2', 'FINISH']);
    expect(points[0].eta).toBe('06:00');
    expect(points[1].overCutoff).toBe(true); // 4 km cannot be covered in 30 minutes at this pace
    expect(points[2].overCutoff).toBe(false);
    expect(points[2].here).toBe('Water / aid station · 5 min · refill');
    expect(points[3].cutoff).toBe('14:00');
    // every fuel reminder appears exactly once
    expect(points.flatMap((p) => p.fuelTimes).length).toBe(result.rows.flatMap((r) => r.fuelDueMinutes).length);
    expect(points[0].fuelTimes[0]).toBe('06:30');
  });

  it('numbers checkpoints per lap and leaves clock cutoffs off loop races', () => {
    const points = raceSheet(runSimulation({ ...input, format: 'loop', loopCount: 2 }));
    expect(points.map((p) => p.label)).toEqual(['START', 'Lap 1 · CP1', 'Lap 1 · CP2', 'Lap 2 · CP1', 'Lap 2 · CP2', 'FINISH']);
    expect(points.slice(1, -1).every((p) => p.cutoff === null)).toBe(true);
  });
});
