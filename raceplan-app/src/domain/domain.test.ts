import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { activityFingerprint, activityIdentity, parseActivity, type FileLike } from './activity';
import { assessAthlete } from './athlete';
import { decodeFit } from './fit';
import { parseXmlPoints } from './gpx';
import { runSimulation } from './simulation';
import { parseHHMM, localDateString, raceClockAt } from './time';
import { analyseTrack, ascentOf, buildCourse } from './track';
import { refreshIntervalMs, routeSamples, weatherAt } from './weather';
import type { Stop } from './types';

const FIX = join(__dirname, '__fixtures__');
const HAS = existsSync(join(FIX, 'LAGONG30_course.gpx')); // local test files are not committed
function fileLike(name: string): FileLike {
  const buf = readFileSync(join(FIX, name));
  return {
    name,
    text: async () => buf.toString('utf8'),
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer,
  };
}
function memFile(name: string, content: string): FileLike {
  const buf = Buffer.from(content, 'utf8');
  return { name, text: async () => content, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer };
}

const gpx = HAS ? readFileSync(join(FIX, 'LAGONG30_course.gpx'), 'utf8') : '';
const course = (HAS ? buildCourse(analyseTrack(parseXmlPoints(gpx, 'gpx'))) : null) as ReturnType<typeof buildCourse>;

const baseInput = (stops: Stop[] = []) => ({
  course,
  format: 'point' as const,
  loopCount: 1,
  timeLimitHours: 24,
  stops,
  ambition: 'complete' as const,
  carb: 40,
  fuel: { name: '', carbs: '' },
  startClock: '06:00',
  startDate: '2026-12-25',
  targetRaw: '',
  cutoffRaw: '',
  activities: [],
  ownershipConfirmed: false,
  forecast: null,
});

describe.skipIf(!HAS)('course segmentation (audit bug 1)', () => {
  it('measures the LAGONG30 route as ~33.39 km', () => {
    expect(course.distance).toBeCloseTo(33.39, 1);
  });
  it('covers the whole course with no gaps between segments', () => {
    const segs = course.segments;
    expect(segs[0].start).toBe(0);
    for (let i = 1; i < segs.length; i++) expect(segs[i].start).toBeCloseTo(segs[i - 1].end, 6);
    expect(segs[segs.length - 1].end).toBeCloseTo(course.distance, 2);
    const covered = segs.reduce((s, x) => s + (x.end - x.start), 0);
    expect(covered).toBeCloseTo(course.distance, 2);
  });
});

describe.skipIf(!HAS)('simulation (audit bugs 2 and 5)', () => {
  it('counts a checkpoint that used to fall in a 100 m segment gap', () => {
    const gapKm = (course.segments[0].end + course.segments[1].start) / 2 + 0.0001;
    const stops: Stop[] = [{ id: 's1', km: Number(gapKm.toFixed(3)), type: 'Water / aid station', minutes: 10, source: 'x', notes: '' }];
    const r = runSimulation(baseInput(stops));
    expect(r.stopMinutes).toBe(10);
    expect(r.elapsedMinutes).toBeCloseTo(r.movingMinutes + 10, 6);
  });
  it('publishes the projected finish label for the overview', () => {
    const r = runSimulation(baseInput());
    expect(r.raceStartDate).toBe('2026-12-25');
    expect(r.projectedFinishLabel).toMatch(/2026/);
    expect(r.projectedFinishClock).toMatch(/^\d{2}:\d{2}$/);
  });
  it('simulates the full course distance, not a shortened one', () => {
    const r = runSimulation(baseInput());
    const km = r.rows.reduce((s, x) => s + x.distance, 0);
    expect(km).toBeCloseTo(course.distance, 2);
  });
  it('reports cutoff buffer and whole-pack fuel reminders', () => {
    const r = runSimulation({ ...baseInput(), cutoffRaw: '18:00', fuel: { name: 'Test Gel', carbs: 25 } });
    expect(r.cutoffWindowMinutes).toBe(12 * 60);
    expect(r.rows.some((x) => x.fuelDueMinutes.length > 0)).toBe(true);
    expect(r.fuel.kind).toBe('GEL');
  });
  it('rejects malformed durations', () => {
    expect(() => runSimulation({ ...baseInput(), targetRaw: 'abc' })).toThrow();
  });
  it('repeats the master loop and checkpoints for loop races', () => {
    const stops: Stop[] = [{ id: 's1', km: 10, type: 'Food / resupply', minutes: 5, source: 'x', notes: '' }];
    const r = runSimulation({ ...baseInput(stops), format: 'loop', loopCount: 3 });
    expect(r.lapCount).toBe(3);
    expect(r.stopMinutes).toBe(15);
    expect(r.rows[r.rows.length - 1].end).toBeCloseTo(course.distance * 3, 1);
  });
});

describe('elevation gain (audit bug 3)', () => {
  it('counts a long gentle climb made of sub-threshold steps', () => {
    const climb = Array.from({ length: 101 }, (_, i) => i * 1); // 100 m in 1 m steps
    expect(ascentOf(climb)).toBeGreaterThan(95);
  });
  it('ignores sub-threshold noise on flat ground', () => {
    const noise = Array.from({ length: 200 }, (_, i) => 100 + (i % 2 ? 1 : 0));
    expect(ascentOf(noise)).toBe(0);
  });
  it.skipIf(!HAS)('reports a plausible LAGONG30 ascent (organiser figure still to be confirmed)', () => {
    expect(course.gain).toBeGreaterThan(1100);
    expect(course.gain).toBeLessThan(2000);
  });
});

describe.skipIf(!HAS)('FIT decoding (audit bug 4)', () => {
  const fits = (HAS ? readdirSync(FIX) : []).filter((f) => f.endsWith('.fit'));
  it('has the Padel fixtures', () => expect(fits.length).toBe(4));
  for (const f of fits) {
    it(`reads avg and max HR from the right session fields: ${f}`, async () => {
      const a = await parseActivity(fileLike(f));
      expect(a.avgHr).toBeGreaterThan(110);
      expect(a.avgHr).toBeLessThan(130);
      expect(a.maxHr).toBeGreaterThan(140);
      expect(a.maxHr).toBeLessThan(160);
      expect(a.maxHr as number).toBeGreaterThan(a.avgHr as number);
      expect(a.warnings.join(' ')).not.toMatch(/Invalid FIT session/);
      expect(a.isRunning).toBe(false);
      expect(a.sportName).toBe('padel');
    });
  }
  it('decodes the FIT header and records', () => {
    const buf = readFileSync(join(FIX, fits[0]));
    const d = decodeFit(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
    expect(d.pts.length).toBeGreaterThan(1000);
  });
});

describe('TCX import', () => {
  it.skipIf(!HAS)('imports the synthetic running files as running activities', async () => {
    for (const f of ['A01_activity_1_easy_endurance.tcx', 'A01_activity_2_long_endurance.tcx', 'A01_activity_3_hill_repeats.tcx']) {
      const a = await parseActivity(fileLike(f));
      expect(a.isRunning).toBe(true);
      expect(a.distance).toBeGreaterThan(1);
      expect(a.duration).toBeGreaterThan(60);
    }
  });
  it('sums every lap of a multi-lap file (audit: first lap only)', async () => {
    const lap = (start: string, m: number, s: number) =>
      `<Lap StartTime="${start}"><TotalTimeSeconds>${s}</TotalTimeSeconds><DistanceMeters>${m}</DistanceMeters><Track>` +
      `<Trackpoint><Time>${start}</Time><Position><LatitudeDegrees>3.1</LatitudeDegrees><LongitudeDegrees>101.6</LongitudeDegrees></Position></Trackpoint>` +
      `<Trackpoint><Time>${start}</Time><Position><LatitudeDegrees>3.101</LatitudeDegrees><LongitudeDegrees>101.6</LongitudeDegrees></Position></Trackpoint></Track></Lap>`;
    const xml = `<?xml version="1.0"?><TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="Running"><Id>2026-12-01T07:00:00Z</Id>${lap('2026-12-01T07:00:00Z', 5000, 1500)}${lap('2026-12-01T07:25:00Z', 5000, 1500)}</Activity></Activities></TrainingCenterDatabase>`;
    const a = await parseActivity(memFile('two_laps.tcx', xml));
    expect(a.distance).toBeCloseTo(10, 5);
    expect(a.duration).toBe(3000);
  });
});

describe('dates and clocks', () => {
  it('uses the local calendar date, not the UTC date', () => {
    expect(localDateString(new Date(2026, 5, 7, 6, 0).getTime())).toBe('2026-06-07');
    expect(localDateString(new Date(2026, 5, 7, 0, 30).getTime())).toBe('2026-06-07');
  });
  it('parses HH:MM strictly', () => {
    expect(parseHHMM('10:30')).toBe(630);
    expect(parseHHMM('')).toBeNull();
    expect(() => parseHHMM('10:75')).toThrow();
  });
  it('rolls the race clock over midnight', () => {
    expect(raceClockAt('22:00', 180)).toBe('01:00 (+1 day)');
  });
});

describe('athlete assessment and duplicates', () => {
  it.skipIf(!HAS)('assesses only identified running activities', async () => {
    const acts = [];
    for (const f of readdirSync(FIX).filter((x) => x.endsWith('.tcx') || x.endsWith('.fit'))) acts.push(await parseActivity(fileLike(f)));
    const a = assessAthlete(acts, { age: '', weight: '', weekly: '', longrun: '', resthr: '', maxhr: '', lthr: '' }, new Date(2026, 11, 20));
    expect(a.activityCount).toBe(3);
    expect(a.totalImported).toBe(7);
    expect(a.recentCount).toBe(3);
  });
  it.skipIf(!HAS)('fingerprints identical content identically and detects the same activity', async () => {
    const f = fileLike('Padel_2026-10-21T21_00_05.fit');
    expect(await activityFingerprint(f)).toBe(await activityFingerprint(fileLike('Padel_2026-10-21T21_00_05.fit')));
    const a = await parseActivity(f);
    expect(activityIdentity(a)).toBe(activityIdentity(await parseActivity(fileLike('Padel_2026-10-21T21_00_05.fit'))));
  });
});

describe('weather helpers', () => {
  it.skipIf(!HAS)('samples five route positions', () => {
    const s = routeSamples(course);
    expect(s.length).toBe(5);
    expect(s[0].fraction).toBe(0);
    expect(s[4].fraction).toBe(1);
  });
  it('returns null without a forecast', () => {
    expect(weatherAt(null, 5, 30, 33, false)).toBeNull();
  });
  it('only schedules refreshes inside the 16 day window', () => {
    const now = new Date(2026, 11, 20, 12, 0).getTime();
    expect(refreshIntervalMs('2027-02-01', '06:00', now)).toBeNull();
    expect(refreshIntervalMs('2026-12-21', '06:00', now)).toBe(3 * 3600000);
  });
});
