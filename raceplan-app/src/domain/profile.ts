/** Positions and elevations at a distance along the course, for the map and chart. */
import type { Course } from './types';

export interface CoursePoint { km: number; lat: number; lon: number; ele: number | null; grade: number | null }

/** Index of the first track point at or beyond `metres`. */
function indexAt(dist: number[], metres: number): number {
  let lo = 0;
  let hi = dist.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (dist[mid] < metres) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function interpolate(course: Course, metres: number) {
  const j = indexAt(course.dist, metres);
  const i = Math.max(0, j - 1);
  const span = course.dist[j] - course.dist[i];
  const f = span > 0 ? Math.max(0, Math.min(1, (metres - course.dist[i]) / span)) : 1;
  const mix = (a: number, b: number) => a + (b - a) * f;
  const a = course.points[i], b = course.points[j];
  const e0 = course.sm[i], e1 = course.sm[j];
  return { lat: mix(a.lat, b.lat), lon: mix(a.lon, b.lon), ele: e0 == null || e1 == null ? null : mix(e0, e1) };
}

export function pointAt(course: Course, km: number): CoursePoint {
  const total = course.dist[course.dist.length - 1];
  const metres = Math.max(0, Math.min(total, km * 1000));
  // Gradient over about 100 m, so GPS noise between neighbouring points does not show.
  const from = Math.max(0, metres - 50), to = Math.min(total, metres + 50);
  const a = interpolate(course, from).ele, b = interpolate(course, to).ele;
  const grade = a == null || b == null || to <= from ? null : ((b - a) / (to - from)) * 100;
  return { km: metres / 1000, ...interpolate(course, metres), grade };
}
