import { haversine } from './geo';
import type { Course, Segment, Track, TrackPoint } from './types';

/** Minimum rise (m) on the smoothed profile before it counts as gain or loss. */
export const ELEVATION_THRESHOLD_M = 3;

export function smoothMedian(values: (number | null)[], w = 51): (number | null)[] {
  return values.map((_, i) => {
    const a = values
      .slice(Math.max(0, i - Math.floor(w / 2)), Math.min(values.length, i + Math.floor(w / 2) + 1))
      .filter((x): x is number => Number.isFinite(x as number))
      .sort((x, y) => x - y);
    return a.length ? a[Math.floor(a.length / 2)] : null;
  });
}

/**
 * Cumulative ascent of a profile. A rise only counts once it exceeds `threshold`
 * above the lowest point since the last counted rise (valley tracking), so a long
 * gentle climb made of sub-threshold steps is still counted.
 * Descent is the same calculation on the negated profile.
 */
export function ascentOf(values: (number | null)[], threshold = ELEVATION_THRESHOLD_M): number {
  let total = 0;
  let ref: number | null = null;
  for (const e of values) {
    if (e == null || !Number.isFinite(e)) continue;
    if (ref === null) {
      ref = e;
      continue;
    }
    if (e - ref >= threshold) {
      total += e - ref;
      ref = e;
    } else if (e < ref) {
      ref = e;
    }
  }
  return total;
}

export function elevationGainLoss(sm: (number | null)[], threshold = ELEVATION_THRESHOLD_M) {
  return {
    gain: ascentOf(sm, threshold),
    loss: ascentOf(
      sm.map((e) => (e == null ? null : -e)),
      threshold,
    ),
  };
}

export function analyseTrack(points: TrackPoint[]): Track {
  if (!points || points.length < 2) throw new Error('Not enough GPS track points.');
  const clean: TrackPoint[] = [];
  for (const p of points) {
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
    if (clean.length) {
      const jump = haversine(clean[clean.length - 1], p);
      if (!Number.isFinite(jump) || jump > 1000) continue;
    }
    clean.push(p);
  }
  if (clean.length < 2) throw new Error('The file has too few valid GPS points.');
  const dist = [0];
  for (let i = 1; i < clean.length; i++) {
    const d = haversine(clean[i - 1], clean[i]);
    dist.push(dist[i - 1] + (Number.isFinite(d) && d < 1000 ? d : 0));
  }
  const elev = clean.map((p) => p.ele);
  const valid = elev.filter((e): e is number => Number.isFinite(e as number));
  const sm = smoothMedian(elev, Math.max(5, Math.min(31, Math.floor(clean.length / 30) * 2 + 1)));
  const { gain, loss } = elevationGainLoss(sm);
  return {
    distance: dist[dist.length - 1] / 1000,
    gain,
    loss,
    min: valid.length ? Math.min(...valid) : null,
    max: valid.length ? Math.max(...valid) : null,
    points: clean,
    dist,
    sm,
    validElevationPoints: valid.length,
    elevationCoverage: valid.length / clean.length,
  };
}

const STEP = 100;

export function makeSegments(route: Pick<Track, 'points' | 'sm' | 'dist' | 'distance'>): Segment[] {
  if (!route?.points?.length || !route?.sm?.length || !route?.dist?.length) return [];
  const total = route.distance * 1000;
  if (!Number.isFinite(total) || total < 200) return [];

  // Resample the smoothed elevation profile by distance so dense and sparse GPS
  // recording intervals are not treated as equal terrain distances.
  const sampleAt = (d: number): number | null => {
    let lo = 0;
    let hi = route.dist.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (route.dist[mid] < d) lo = mid + 1;
      else hi = mid;
    }
    const j = lo;
    const i = Math.max(0, j - 1);
    const d0 = route.dist[i];
    const d1 = route.dist[j];
    const e0 = route.sm[i];
    const e1 = route.sm[j];
    if (e0 == null || e1 == null || !Number.isFinite(e0) || !Number.isFinite(e1)) return null;
    if (d1 <= d0) return e1;
    const f = Math.max(0, Math.min(1, (d - d0) / (d1 - d0)));
    return e0 + (e1 - e0) * f;
  };

  const samples: { d: number; e: number }[] = [];
  for (let d = 0; d < total; d += STEP) {
    const e = sampleAt(d);
    if (e !== null && Number.isFinite(e)) samples.push({ d, e });
  }
  const lastE = sampleAt(total);
  if (lastE !== null && Number.isFinite(lastE)) samples.push({ d: total, e: lastE });
  if (samples.length < 4) return [];

  // Grade uses a ~300 m baseline to reduce point-to-point GPS elevation noise.
  const grades = samples.map((_, i) => {
    const a = samples[Math.max(0, i - 1)];
    const b = samples[Math.min(samples.length - 1, i + 2)];
    return b.d > a.d ? ((b.e - a.e) / (b.d - a.d)) * 100 : 0;
  });
  const classify = (g: number) =>
    g >= 12 ? 'Steep climb' : g >= 6 ? 'Sustained climb' : g <= -12 ? 'Steep descent' : g <= -6 ? 'Sustained descent' : 'Low-gradient';
  const raw = grades.map(classify);
  const stable = raw.slice();

  // A terrain state must persist for at least 300 m before it can change the state.
  for (let i = 0; i < raw.length; ) {
    let j = i + 1;
    while (j < raw.length && raw[j] === raw[i]) j++;
    const span = samples[Math.min(j, samples.length - 1)].d - samples[i].d;
    if (span < 300 && i > 0) for (let k = i; k < j; k++) stable[k] = stable[i - 1];
    i = j;
  }

  type Chunk = { a: number; b: number; type: string };
  const chunks: Chunk[] = [];
  let begin = 0;
  let state = stable[0];
  for (let i = 1; i < stable.length; i++) {
    if (stable[i] !== state) {
      chunks.push({ a: begin, b: i - 1, type: state });
      begin = i;
      state = stable[i];
    }
  }
  chunks.push({ a: begin, b: stable.length - 1, type: state });

  // Span of a chunk runs to the start of the next sample so adjacent chunks share a boundary.
  const spanOf = (c: Chunk) => samples[Math.min(c.b + 1, samples.length - 1)].d - samples[c.a].d;

  // Fragments shorter than 500 m are absorbed into the preceding segment.
  const merged: Chunk[] = [];
  for (const c of chunks) {
    if (spanOf(c) < 500 && merged.length) merged[merged.length - 1].b = c.b;
    else merged.push({ ...c });
  }
  if (merged.length > 1) {
    const tail = merged[merged.length - 1];
    if (spanOf(tail) < 500) merged[merged.length - 2].b = tail.b;
    if (spanOf(tail) < 500) merged.pop();
  }

  const result: Segment[] = merged.map((c, idx) => {
    const isLast = idx === merged.length - 1;
    // Each segment ends exactly where the next one starts, so the course is fully covered.
    const endIdx = isLast ? samples.length - 1 : merged[idx + 1].a;
    const a = samples[c.a];
    const b = samples[endIdx];
    let gain = 0;
    let loss = 0;
    let prev = sampleAt(a.d);
    const step = (d: number) => {
      const e = sampleAt(d);
      if (e === null || prev === null || !Number.isFinite(e) || !Number.isFinite(prev)) return;
      const delta = e - prev;
      if (delta > 0) gain += delta;
      else loss -= delta;
      prev = e;
    };
    for (let d = a.d + 50; d <= b.d; d += 50) step(d);
    step(b.d);
    const netGrade = ((b.e - a.e) / Math.max(1, b.d - a.d)) * 100;
    const gvals = grades.slice(c.a, isLast ? endIdx + 1 : endIdx).filter(Number.isFinite);
    const avgGrade = gvals.length ? gvals.reduce((x, y) => x + y, 0) / gvals.length : netGrade;
    const steepest = gvals.length ? Math.max(...gvals.map(Math.abs)) : Math.abs(netGrade);
    const tip = c.type.includes('climb')
      ? 'Sustained uphill effort. Power hike when running no longer feels economical.'
      : c.type.includes('descent')
        ? 'Downhill load. Control speed and protect footing and leg strength.'
        : 'Gradient is relatively low. Choose effort based on confirmed surface and conditions.';
    return {
      start: a.d / 1000,
      end: b.d / 1000,
      startEle: a.e,
      endEle: b.e,
      gain,
      loss,
      label: c.type,
      avgGrade,
      steepestGrade: steepest,
      tip,
    };
  });
  return result.filter((s) => s.end - s.start >= 0.05);
}

export function buildCourse(track: Track): Course {
  return { ...track, segments: makeSegments(track) };
}
