import { isUsableRun } from './athlete';
import { weatherAt, type WeatherPoint } from './weather';
import { parseHHMM, raceClockAt } from './time';
import type { Activity, Course, FuelProfile, RaceFormat, RouteForecast, Segment, Stop } from './types';

export type Ambition = 'complete' | 'time' | 'competitive';

export interface SimulationInput {
  course: Course;
  format: RaceFormat;
  loopCount: number;
  timeLimitHours: number;
  stops: Stop[];
  ambition: Ambition;
  carb: number;
  fuel: FuelProfile;
  startClock: string; // HH:MM
  startDate: string; // YYYY-MM-DD
  targetRaw: string;
  cutoffRaw: string;
  activities: Activity[];
  ownershipConfirmed: boolean;
  forecast: RouteForecast | null;
}

export interface CheckpointLoad {
  actualMovingMinutes: number;
  actualAscentMetres: number;
  actualDescentMetres: number;
  effectiveTimeLoadMinutes: number;
  effectiveAscentLoadMetres: number;
  effectiveDescentLoadMetres: number;
}

export interface CheckpointRecord {
  type: string; km: number; minutes: number;
  beforePct: number; afterPct: number; nextSegmentStartPct: number; reductionPct: number;
  elapsedAtArrival: number; elapsedAfterStop: number;
  loadBefore: CheckpointLoad; loadAfter: CheckpointLoad;
}

export interface SegmentStop {
  id: string; km: number; type: string; minutes: number; source: string; notes: string; cutoff?: string;
  recoveryPct: number; beforeFatiguePct: number; afterFatiguePct: number;
  elapsedAtArrival: number; elapsedAfterStop: number;
}

export interface SimRow {
  start: number; end: number; distance: number; grade: number; label: string;
  gain: number; loss: number; minutes: number; elapsed: number; elapsedAtArrival: number;
  stops: SegmentStop[];
  carbs: number;
  action: string; effortCue: string;
  fuelDueMinutes: number[];
  eta: string | null; departureEta: string | null;
  cutoffBufferMinutes: number | null;
  fatigueFactor: number; fatiguePct: number; controlFatiguePct: number;
  recoverySavedMinutes: number;
  weather: WeatherPoint | null; weatherFactor: number; weatherDelta: number; weatherLabels: string[];
  splitForCheckpoint: boolean;
  fatigueAtStartPct: number; fatigueAfterStopsPct: number;
  cumulativeRecoverySavedSeconds: number;
}

export interface SimulationResult {
  rows: SimRow[];
  movingMinutes: number;
  stopMinutes: number;
  elapsedMinutes: number;
  cutoffWindowMinutes: number | null;
  cutoffBufferMinutes: number | null;
  cutoffRaw: string;
  target: number | null;
  targetDiff: number | null;
  projectedFinishClock: string | null;
  projectedFinishDate: string;
  projectedFinishLabel: string;
  raceStartDate: string;
  raceStartClock: string;
  format: RaceFormat;
  lapCount: number;
  loopDistance: number;
  loopDuration: number | null;
  ambition: Ambition;
  calibration: { text: string; calibrated: boolean; baselinePace: number | null; sustainedCount: number; usableCount: number };
  paceEvidence: string[];
  recoveryEvents: number;
  recoveryLoadReductionPct: number;
  recoveryMinutesSaved: number;
  checkpointAudit: CheckpointRecord[];
  fatigueProgression: { start: number; end: number; startPct: number; preStopPct: number; postStopPct: number; saved: number }[];
  weatherNote: string;
  weatherAddedMinutes: number;
  weatherWarnings: string[];
  fuel: { name: string; packCarbs: number; kind: string; intervalMinutes: number | null; carb: number };
}

export function fatiguePct(timeLoad: number, climbLoad: number, descentLoad: number): number {
  const t = Math.min(0.1, (timeLoad / 60) * 0.012);
  const c = Math.min(0.05, (climbLoad / 1000) * 0.025);
  const d = Math.min(0.03, (descentLoad / 1000) * 0.015);
  return Math.min(0.18, t + c + d) * 100;
}

export function paceText(p: number): string {
  if (!Number.isFinite(p)) return 'Unavailable';
  const seconds = Math.round(p * 60);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') + ' min/km';
}

export function runSimulation(input: SimulationInput): SimulationResult {
  const { course, format } = input;
  if (!course) throw new Error('No course is loaded in this RACEPLAN session. Open Course Plan and upload the GPX first.');
  if (!Array.isArray(course.segments) || !course.segments.length) {
    throw new Error('The GPX is loaded, but no course segments were generated. Re-upload the GPX and check Course Plan.');
  }
  let sourceSegments: Segment[] = course.segments;
  const loopDistance = Number(course.distance) || Number(sourceSegments[sourceSegments.length - 1].end) || 0;
  const requestedLoops = Math.max(1, Math.min(200, Math.floor(Number(input.loopCount) || 1)));
  const timeLimitHours = Math.max(1, Math.min(168, Number(input.timeLimitHours) || 24));
  const lapCount = format === 'point' ? 1 : format === 'timed' ? Math.min(requestedLoops, Math.floor(timeLimitHours)) : requestedLoops;
  if (format !== 'point' && (!Number.isFinite(loopDistance) || loopDistance <= 0)) throw new Error('The uploaded GPX loop distance is unavailable.');

  if (format !== 'point') {
    const expanded: Segment[] = [];
    for (let lap = 0; lap < lapCount; lap++) {
      sourceSegments.forEach((src) => expanded.push({ ...src, start: src.start + lap * loopDistance, end: src.end + lap * loopDistance }));
    }
    sourceSegments = expanded;
  }

  const originalStops = input.stops.slice().sort((a, b) => a.km - b.km);
  const stops: Stop[] =
    format === 'point'
      ? originalStops
      : Array.from({ length: lapCount }, (_, lap) => originalStops.map((st) => ({ ...st, km: st.km + lap * loopDistance })))
          .flat()
          .sort((a, b) => a.km - b.km);

  // Split course segments at every planned stop so recovery applies at the stop location.
  const segments: (Segment & { _split?: boolean })[] = [];
  sourceSegments.forEach((src) => {
    const a = src.start;
    const b = src.end;
    if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) {
      segments.push(src);
      return;
    }
    const cuts = stops.map((s) => s.km).filter((km) => Number.isFinite(km) && km > a + 0.001 && km < b - 0.001).sort((x, y) => x - y);
    const bounds = [a, ...cuts, b];
    for (let part = 0; part < bounds.length - 1; part++) {
      const left = bounds[part];
      const right = bounds[part + 1];
      const share = (right - left) / (b - a);
      segments.push({ ...src, start: left, end: right, gain: (src.gain || 0) * share, loss: (src.loss || 0) * share, _split: cuts.length > 0 });
    }
  });

  const ambition = input.ambition || 'complete';
  const carb = Number(input.carb) || 40;
  const fuelName = String(input.fuel?.name || '').trim();
  const fuelPackCarbs = Number(input.fuel?.carbs) || 0;
  const fuelIntervalMinutes = fuelName && fuelPackCarbs > 0 && carb > 0 ? (fuelPackCarbs / carb) * 60 : null;
  const fuelKind = /gel/i.test(fuelName) ? 'GEL' : /bar/i.test(fuelName) ? 'BAR' : 'PACK';

  const raceStartClock = input.startClock || '';
  const target = parseHHMM(input.targetRaw);
  const cutoffClock = parseHHMM(input.cutoffRaw);
  const startClockMinutes = parseHHMM(raceStartClock);
  const cutoffWindowMinutes = cutoffClock === null || startClockMinutes === null ? null : (cutoffClock - startClockMinutes + 1440) % 1440 || 1440;

  const factor = ambition === 'competitive' ? 0.94 : ambition === 'time' ? 0.98 : 1.06;
  const athleteRuns = input.ownershipConfirmed ? input.activities.filter(isUsableRun) : [];
  const sustainedRuns = athleteRuns.filter((a) => a.distance >= 5 && (a.duration as number) >= 45 * 60);
  const fallbackRuns = athleteRuns.filter((a) => a.distance >= 3 && (a.duration as number) >= 20 * 60);
  const calibrationRuns = sustainedRuns.length >= 3 ? sustainedRuns : sustainedRuns.length ? sustainedRuns : fallbackRuns;
  const observedPaces = calibrationRuns
    .map((a) => (a.duration as number) / 60 / a.distance)
    .filter((p) => Number.isFinite(p) && p >= 3 && p <= 30)
    .sort((a, b) => a - b);
  let baselinePace: number | null = null;
  if (observedPaces.length) {
    const mid = Math.floor(observedPaces.length / 2);
    baselinePace = observedPaces.length % 2 ? observedPaces[mid] : (observedPaces[mid - 1] + observedPaces[mid]) / 2;
  }
  const paceEvidence = athleteRuns.map((a) => {
    const p = (a.duration as number) / 60 / a.distance;
    const eligible = a.distance >= 5 && (a.duration as number) >= 45 * 60;
    return `${a.name || 'Running activity'}: ${a.distance.toFixed(1)} km, ${paceText(p)}${eligible ? ' (eligible for pace calibration)' : ' (history only, excluded from sustained-pace calibration)'}`;
  });

  let elapsed = 0;
  let movingTotal = 0;
  let stopTotal = 0;
  let stopIndex = 0;
  const rows: SimRow[] = [];
  let accMoving = 0, accAscent = 0, accDescent = 0;
  let actualMoving = 0, actualAscent = 0, actualDescent = 0;
  let ctrlMoving = 0, ctrlAscent = 0, ctrlDescent = 0;
  let recoveryMinutesSaved = 0;
  let recoveryEvents = 0;
  let recoveryLoadReductionPct = 0;
  const fatigueProgression: SimulationResult['fatigueProgression'] = [];
  const checkpointAudit: CheckpointRecord[] = [];
  let cumulativeRecoverySavedSeconds = 0;
  let wxMatched = 0, wxApplied = 0, wxUnavailable = 0, weatherAddedMinutes = 0;
  const wxWarnings: string[] = [];
  const looped = format !== 'point';
  const totalKm = Number(course.distance) || Number(segments[segments.length - 1].end) || 1;

  const snapshotLoad = (): CheckpointLoad => ({
    actualMovingMinutes: actualMoving, actualAscentMetres: actualAscent, actualDescentMetres: actualDescent,
    effectiveTimeLoadMinutes: accMoving, effectiveAscentLoadMetres: accAscent, effectiveDescentLoadMetres: accDescent,
  });

  // Experimental recovery model. Ordinary aid/food/foot-care stops do not reduce modelled fatigue.
  // Recovery break: 1% of accumulated load per 10 min. Power nap: 2% per 10 min. Capped at 20% per event.
  function applyRecovery(stop: Stop, minutes: number): number {
    const type = String(stop.type || '').toLowerCase();
    const rate = type.includes('power nap') ? 0.02 : type.includes('recovery break') ? 0.01 : 0;
    const reduction = Math.min(0.2, rate * (minutes / 10));
    if (reduction > 0) {
      accMoving *= 1 - reduction;
      accAscent *= 1 - reduction;
      accDescent *= 1 - reduction;
      recoveryEvents++;
      recoveryLoadReductionPct = 100 * (1 - (1 - recoveryLoadReductionPct / 100) * (1 - reduction));
    }
    return reduction * 100;
  }

  segments.forEach((s) => {
    const segmentElapsedStart = elapsed;
    const { start, end } = s;
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) throw new Error('A course segment has invalid distance boundaries.');
    const distance = end - start;
    const grade = Number.isFinite(Number(s.avgGrade)) ? Number(s.avgGrade) : ((s.endEle - s.startEle) / Math.max(50, distance * 1000)) * 100;
    const climb = /climb/i.test(String(s.label || '')) || grade >= 6;
    const descent = /descent/i.test(String(s.label || '')) || grade <= -6;
    // Terrain multipliers are provisional heuristics, not validated grade-adjusted physiology.
    const base = baselinePace === null ? 13 : baselinePace;
    const terrainFactor = climb ? (grade >= 12 ? 2.0 : 1.55) : descent ? (Math.abs(grade) >= 12 ? 1.35 : 1.18) : 1.0;
    const pace = base * terrainFactor;

    const fatigueFactorFor = (m: number, a: number, d: number) =>
      1 + Math.min(0.18, Math.min(0.1, (m / 60) * 0.012) + Math.min(0.05, (a / 1000) * 0.025) + Math.min(0.03, (d / 1000) * 0.015));
    const fatigueFactor = fatigueFactorFor(accMoving, accAscent, accDescent);
    const controlFatigueFactor = fatigueFactorFor(ctrlMoving, ctrlAscent, ctrlDescent);
    const fatigueAtStartPct = (fatigueFactor - 1) * 100;
    const baseMinutes = Math.max(2, distance * pace * factor * fatigueFactor);
    const controlBaseMinutes = Math.max(2, distance * pace * factor * controlFatigueFactor);

    const wx = weatherAt(input.forecast, (start + end) / 2, elapsed + baseMinutes / 2, totalKm, looped);
    let weatherFactor = 1;
    const weatherLabels: string[] = [];
    if (wx) {
      wxMatched++;
      if (wx.temp !== null && wx.humidity !== null && wx.temp >= 30 && wx.humidity >= 70) { weatherFactor += 0.06; weatherLabels.push('hot and humid +6%'); }
      else if (wx.temp !== null && wx.humidity !== null && wx.temp >= 28 && wx.humidity >= 75) { weatherFactor += 0.03; weatherLabels.push('warm and humid +3%'); }
      if (wx.rain !== null && wx.rain >= 60 && descent) { weatherFactor += 0.04; weatherLabels.push('rain risk on descent +4%'); }
      else if (wx.precip !== null && wx.precip >= 1 && descent) { weatherFactor += 0.03; weatherLabels.push('wet descent allowance +3%'); }
      if (wx.wind !== null && wx.wind >= 30) { weatherFactor += 0.02; weatherLabels.push('strong wind +2%'); }
      if (wx.code !== null && wx.code >= 95) wxWarnings.push('Thunderstorm code forecast near KM ' + ((start + end) / 2).toFixed(1) + '. Follow organiser safety instructions and reassess race participation.');
      if (weatherLabels.length) wxApplied++;
    } else wxUnavailable++;
    weatherFactor = Math.min(1.12, weatherFactor);

    const segmentMinutes = baseMinutes * weatherFactor;
    const controlSegmentMinutes = controlBaseMinutes * weatherFactor;
    const recoverySavedThisSegment = controlSegmentMinutes - segmentMinutes;
    recoveryMinutesSaved += recoverySavedThisSegment;
    const weatherDelta = segmentMinutes - baseMinutes;
    weatherAddedMinutes += weatherDelta;
    elapsed += segmentMinutes;
    movingTotal += segmentMinutes;
    const g = Math.max(0, Number(s.gain) || 0);
    const l = Math.max(0, Number(s.loss) || 0);
    actualMoving += segmentMinutes; actualAscent += g; actualDescent += l;
    accMoving += segmentMinutes; accAscent += g; accDescent += l;
    ctrlMoving += controlSegmentMinutes; ctrlAscent += g; ctrlDescent += l;

    const fatigueBeforeCheckpointPct = fatiguePct(accMoving, accAscent, accDescent);
    const segmentStops: SegmentStop[] = [];
    const elapsedAtSegmentArrival = elapsed;
    // Any stop located up to the end of this segment is processed here. Segments are
    // contiguous, so every stop belongs to exactly one segment.
    while (stopIndex < stops.length && stops[stopIndex].km <= end + 0.001) {
      const st = stops[stopIndex++];
      const mins = Math.max(0, Number(st.minutes) || 0);
      const arrival = elapsed;
      elapsed += mins;
      stopTotal += mins;
      const beforePct = fatiguePct(accMoving, accAscent, accDescent);
      const loadBefore = snapshotLoad();
      const reductionPct = applyRecovery(st, mins);
      const afterPct = fatiguePct(accMoving, accAscent, accDescent);
      checkpointAudit.push({ type: st.type || 'Stop', km: Number(st.km) || end, minutes: mins, beforePct, afterPct, nextSegmentStartPct: afterPct, reductionPct, elapsedAtArrival: arrival, elapsedAfterStop: elapsed, loadBefore, loadAfter: snapshotLoad() });
      segmentStops.push({ ...st, minutes: mins, recoveryPct: reductionPct, beforeFatiguePct: beforePct, afterFatiguePct: afterPct, elapsedAtArrival: arrival, elapsedAfterStop: elapsed });
    }
    const fatigueAfterStopsPct = fatiguePct(accMoving, accAscent, accDescent);
    const segmentSavedSeconds = recoverySavedThisSegment * 60;
    cumulativeRecoverySavedSeconds += segmentSavedSeconds;

    const action = descent ? 'CONTROLLED DESCENT' : grade >= 12 ? 'POWER HIKE' : climb ? 'HIKE STEEPENING / RUN WHEN COMFORTABLE' : 'SUSTAINABLE RUN / WALK AS NEEDED';
    const effortCue = descent
      ? 'Keep steps short and controlled. Avoid chasing speed.'
      : grade >= 12
        ? 'Keep effort conversational where possible. Hike the sustained steep pitch.'
        : climb
          ? 'Use a controlled effort. Hike if breathing or form deteriorates.'
          : 'Keep a sustainable effort and avoid surges.';

    // Whole-pack reminders: one complete pack at each interval of elapsed race time.
    const fuelDueMinutes: number[] = [];
    if (fuelIntervalMinutes && fuelIntervalMinutes > 0) {
      let n = Math.floor((segmentElapsedStart + 0.001) / fuelIntervalMinutes) + 1;
      while (n * fuelIntervalMinutes <= elapsed + 0.001 && fuelDueMinutes.length < 20) {
        fuelDueMinutes.push(n * fuelIntervalMinutes);
        n++;
      }
    }

    rows.push({
      start, end, distance, grade, label: s.label || 'Course segment', gain: Number(s.gain) || 0, loss: Number(s.loss) || 0,
      minutes: segmentMinutes, elapsed, elapsedAtArrival: elapsedAtSegmentArrival, stops: segmentStops,
      carbs: Math.round((carb * segmentMinutes) / 60), action, effortCue, fuelDueMinutes,
      eta: raceClockAt(raceStartClock, elapsedAtSegmentArrival),
      departureEta: segmentStops.length ? raceClockAt(raceStartClock, elapsed) : null,
      cutoffBufferMinutes: cutoffWindowMinutes === null ? null : cutoffWindowMinutes - elapsed,
      fatigueFactor, fatiguePct: (fatigueFactor - 1) * 100, controlFatiguePct: (controlFatigueFactor - 1) * 100,
      recoverySavedMinutes: recoverySavedThisSegment, weather: wx, weatherFactor, weatherDelta, weatherLabels,
      splitForCheckpoint: !!s._split, fatigueAtStartPct, fatigueAfterStopsPct, cumulativeRecoverySavedSeconds,
    });
    fatigueProgression.push({ start, end, startPct: fatigueAtStartPct, preStopPct: fatigueBeforeCheckpointPct, postStopPct: fatigueAfterStopsPct, saved: segmentSavedSeconds });
  });

  const expectedStopTotal = stops.reduce((sum, st) => sum + (Number.isFinite(st.minutes) && st.minutes > 0 ? st.minutes : 0), 0);
  if (Math.abs(stopTotal - expectedStopTotal) > 0.01) throw new Error('Checkpoint stop accounting failed. A planned stop was omitted or counted more than once.');
  if (Math.abs(elapsed - (movingTotal + stopTotal)) > 0.01) throw new Error('Race-time accounting failed. Elapsed time must equal moving time plus planned stops.');

  // Projected finish is computed BEFORE the result is published (the prototype read these too early).
  let projectedFinishClock = raceClockAt(raceStartClock, elapsed);
  let projectedFinishDate = '';
  let projectedFinishLabel = '';
  const startDate = input.startDate || '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(startDate) && /^\d{2}:\d{2}$/.test(raceStartClock)) {
    const startDt = new Date(startDate + 'T' + raceStartClock + ':00');
    if (!Number.isNaN(startDt.getTime())) {
      const end = new Date(startDt.getTime() + Math.round(elapsed) * 60000);
      projectedFinishDate = end.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      projectedFinishClock = String(end.getHours()).padStart(2, '0') + ':' + String(end.getMinutes()).padStart(2, '0');
      projectedFinishLabel = projectedFinishDate + ' · ' + projectedFinishClock;
    }
  }

  const calibrated = baselinePace !== null && sustainedRuns.length >= 3;
  const calibrationText =
    baselinePace === null
      ? 'No usable running pace evidence found. The simulation uses a generic 13:00 min/km planning placeholder. Do not treat this as a personalised finish prediction.'
      : sustainedRuns.length >= 3
        ? `Athlete pace reference: median ${paceText(baselinePace)} from ${observedPaces.length} sustained runs. Terrain adjustments remain provisional.`
        : `Early athlete pace reference: median ${paceText(baselinePace)} from ${observedPaces.length} usable runs. At least 3 sustained runs of 5 km or more and 45 minutes or more are preferred for stronger calibration. Terrain adjustments remain provisional.`;

  const fmtMin = (m: number) => `${Math.floor(Math.max(0, Math.round(m)) / 60)}h ${String(Math.max(0, Math.round(m)) % 60).padStart(2, '0')}m`;
  const weatherNote = input.forecast
    ? `Route-hour weather matched to estimated segment arrival times at five GPX positions. Forecast matched for ${wxMatched} of ${segments.length} segments; ${wxUnavailable} segments had no matching hourly data. ${wxApplied} segments received provisional weather adjustments. ${wxUnavailable ? 'Forecast coverage is incomplete. Missing segments received no weather adjustment. ' : ''}Total experimental weather time impact: ${weatherAddedMinutes >= 0 ? '+' : '-'}${fmtMin(Math.abs(weatherAddedMinutes))}.`
    : 'No route-wide hourly forecast loaded. Weather adjustments are not applied. Use CHECK FORECAST after uploading the GPX.';

  return {
    rows, movingMinutes: movingTotal, stopMinutes: stopTotal, elapsedMinutes: elapsed,
    cutoffWindowMinutes, cutoffBufferMinutes: cutoffWindowMinutes === null ? null : cutoffWindowMinutes - elapsed,
    cutoffRaw: input.cutoffRaw, target, targetDiff: target === null ? null : elapsed - target,
    projectedFinishClock, projectedFinishDate, projectedFinishLabel, raceStartDate: startDate, raceStartClock,
    format, lapCount, loopDistance, loopDuration: format === 'point' ? null : elapsed / Math.max(1, lapCount), ambition,
    calibration: { text: calibrationText, calibrated, baselinePace, sustainedCount: sustainedRuns.length, usableCount: observedPaces.length },
    paceEvidence, recoveryEvents, recoveryLoadReductionPct, recoveryMinutesSaved, checkpointAudit, fatigueProgression,
    weatherNote, weatherAddedMinutes, weatherWarnings: Array.from(new Set(wxWarnings)),
    fuel: { name: fuelName, packCarbs: fuelPackCarbs, kind: fuelKind, intervalMinutes: fuelIntervalMinutes, carb },
  };
}
