import type { TrackPoint } from './types';

function first(node: Element | Document | null, tag: string): Element | null {
  return node?.getElementsByTagNameNS('*', tag)?.[0] ?? null;
}
function num(node: Element | null, tag: string): number | null {
  const el = first(node, tag);
  if (!el) return null;
  const v = Number(el.textContent);
  return Number.isFinite(v) ? v : null;
}

export interface TcxLap {
  distanceMeters: number | null;
  totalTimeSeconds: number | null;
  avgHr: number | null;
  maxHr: number | null;
}

export function parseXml(xml: string): Document {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('This file could not be read. Please export the original GPX or TCX file again.');
  }
  return doc;
}

export function parseXmlPoints(xml: string, type: 'gpx' | 'tcx'): TrackPoint[] {
  const doc = parseXml(xml);
  const arr: TrackPoint[] = [];
  if (type === 'gpx') {
    Array.from(doc.getElementsByTagNameNS('*', 'trkpt')).forEach((n) => {
      const time = first(n, 'time');
      arr.push({
        lat: Number(n.getAttribute('lat')),
        lon: Number(n.getAttribute('lon')),
        ele: num(n, 'ele'),
        time: time ? Date.parse(time.textContent ?? '') : null,
        hr: num(n, 'hr'),
      });
    });
  } else {
    Array.from(doc.getElementsByTagNameNS('*', 'Trackpoint')).forEach((n) => {
      const pos = first(n, 'Position');
      const lat = num(pos, 'LatitudeDegrees');
      const lon = num(pos, 'LongitudeDegrees');
      if (lat === null || lon === null) return;
      const time = first(n, 'Time');
      arr.push({
        lat,
        lon,
        ele: num(n, 'AltitudeMeters'),
        time: time ? Date.parse(time.textContent ?? '') : null,
        hr: num(first(n, 'HeartRateBpm'), 'Value'),
        recordedDistance: num(n, 'DistanceMeters'),
      });
    });
  }
  return arr.filter(
    (p) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180,
  );
}

/** Every lap of a TCX file. The original prototype read only the first lap. */
export function parseTcxLaps(doc: Document): TcxLap[] {
  return Array.from(doc.getElementsByTagNameNS('*', 'Lap')).map((lap) => ({
    distanceMeters: num(lap, 'DistanceMeters'),
    totalTimeSeconds: num(lap, 'TotalTimeSeconds'),
    avgHr: num(first(lap, 'AverageHeartRateBpm'), 'Value'),
    maxHr: num(first(lap, 'MaximumHeartRateBpm'), 'Value'),
  }));
}

export { first as xmlFirst };
