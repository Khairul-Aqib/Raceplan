import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import 'leaflet/dist/leaflet.css';
import type { LayerGroup, Map as LeafletMap } from 'leaflet';
import { pointAt, type CoursePoint } from '../domain/profile';
import type { Course } from '../domain/types';
import { useStore } from '../state/store';
import { Card, Eyebrow } from './ui';

type Leaflet = typeof import('leaflet');
interface Mark { label: string; km: number }

const W = 400, H = 210, LEFT = 34, RIGHT = 10, TOP = 24, BOTTOM = 22;

/** Round tick spacing giving about four gridlines. */
function step(range: number): number {
  const raw = range / 4;
  const power = 10 ** Math.floor(Math.log10(raw || 1));
  return [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= raw)!;
}

function Elevation({ course, marks, at, onAt }: { course: Course; marks: Mark[]; at: CoursePoint | null; onAt: (km: number | null) => void }) {
  const samples = useMemo(() => Array.from({ length: 401 }, (_, i) => pointAt(course, (course.distance * i) / 400)).filter((p) => p.ele !== null), [course]);
  if (samples.length < 2) return <div className="hint">This GPX has no elevation data.</div>;

  const heights = samples.map((p) => p.ele!);
  const gap = step(Math.max(...heights) - Math.min(...heights));
  const low = Math.floor(Math.min(...heights) / gap) * gap;
  const high = Math.max(low + gap, Math.ceil(Math.max(...heights) / gap) * gap);
  const x = (km: number) => LEFT + (km / course.distance) * (W - LEFT - RIGHT);
  const y = (ele: number) => TOP + (1 - (ele - low) / (high - low)) * (H - TOP - BOTTOM);
  const line = samples.map((p, i) => `${i ? 'L' : 'M'}${x(p.km).toFixed(1)},${y(p.ele!).toFixed(1)}`).join('');
  const kmGap = step(course.distance);

  const move = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    onAt(Math.max(0, Math.min(1, (px - LEFT) / (W - LEFT - RIGHT))) * course.distance);
  };

  return (
    <>
      <div className="chart-head">
        <b>Elevation (m) by distance (km)</b>
        <span className="chart-readout" aria-live="polite">
          {at && at.ele !== null ? `${at.km.toFixed(1)} km · ${Math.round(at.ele)} m${at.grade === null ? '' : ` · ${at.grade > 0 ? '+' : ''}${Math.round(at.grade)}%`}` : ''}
        </span>
      </div>
      <svg className="elevation" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Elevation from ${Math.round(Math.min(...heights))} to ${Math.round(Math.max(...heights))} metres over ${course.distance.toFixed(1)} kilometres`} onPointerDown={move} onPointerMove={move} onPointerLeave={(e) => { if (e.pointerType === 'mouse') onAt(null); }}>
        {Array.from({ length: Math.round((high - low) / gap) + 1 }, (_, i) => low + i * gap).map((v) => (
          <g key={v}>
            <line className="grid" x1={LEFT} x2={W - RIGHT} y1={y(v)} y2={y(v)} />
            <text x={LEFT - 6} y={y(v) + 4} textAnchor="end">{Math.round(v)}</text>
          </g>
        ))}
        {Array.from({ length: Math.floor(course.distance / kmGap) + 1 }, (_, i) => i * kmGap).map((v) => (
          <text key={v} x={x(v)} y={H - 6} textAnchor="middle">{+v.toFixed(1)}</text>
        ))}
        <path className="area" d={`${line}L${x(samples[samples.length - 1].km)},${y(low)}L${x(samples[0].km)},${y(low)}Z`} />
        <path className="profile" d={line} />
        {marks.map((m) => {
          const p = pointAt(course, m.km);
          return (
            <g key={m.label}>
              <line className="mark" x1={x(p.km)} x2={x(p.km)} y1={TOP - 6} y2={y(low)} />
              <text className="mark-label" x={x(p.km)} y={TOP - 11} textAnchor="middle">{m.label}</text>
              {p.ele !== null && <circle className="dot" cx={x(p.km)} cy={y(p.ele)} r={5} />}
            </g>
          );
        })}
        {at && at.ele !== null && (
          <g>
            <line className="cursor" x1={x(at.km)} x2={x(at.km)} y1={TOP} y2={y(low)} />
            <circle className="dot" cx={x(at.km)} cy={y(at.ele)} r={6} />
          </g>
        )}
      </svg>
      <div className="hint">Touch the chart to see distance, height and gradient, and the matching point on the map.</div>
    </>
  );
}

function RouteMap({ course, marks, at }: { course: Course; marks: Mark[]; at: CoursePoint | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<{ L: Leaflet; map: LeafletMap; marks: LayerGroup; cursor: LayerGroup } | null>(null);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    let map: LeafletMap | undefined;
    let gone = false;
    void import('leaflet')
      .then((module) => {
        const L = ((module as unknown as { default?: Leaflet }).default ?? module) as Leaflet;
        if (gone || !box.current) return;
        map = L.map(box.current, { scrollWheelZoom: false });
        const route = L.polyline(course.points.map((p) => [p.lat, p.lon] as [number, number]), { color: '#c65f32', weight: 4 });
        map.fitBounds(route.getBounds(), { padding: [18, 18] });
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' })
          .on('tileerror', () => setProblem('The map background needs internet. The route is still shown.'))
          .on('tileload', () => setProblem(''))
          .addTo(map);
        route.addTo(map);
        setView({ L, map, marks: L.layerGroup().addTo(map), cursor: L.layerGroup().addTo(map) });
      })
      .catch(() => setProblem('The map could not be loaded.'));
    return () => {
      gone = true;
      setView(null);
      map?.remove();
    };
  }, [course]);

  useEffect(() => {
    if (!view) return;
    const { L } = view;
    const pin = (km: number, label: string, kind: string) => {
      const p = pointAt(course, km);
      L.marker([p.lat, p.lon], { icon: L.divIcon({ className: '', html: `<span class="map-pin ${kind}">${label}</span>`, iconSize: [0, 0] }), keyboard: false }).addTo(view.marks);
    };
    view.marks.clearLayers();
    const start = course.points[0], end = course.points[course.points.length - 1];
    // About 200 m apart or less counts as the same place.
    if (Math.abs(start.lat - end.lat) < 0.002 && Math.abs(start.lon - end.lon) < 0.002) pin(0, 'S/F', 'ends');
    else {
      pin(0, 'S', 'ends');
      pin(course.distance, 'F', 'ends');
    }
    marks.forEach((m) => pin(m.km, m.label, ''));
  }, [view, marks, course]);

  useEffect(() => {
    if (!view) return;
    view.cursor.clearLayers();
    if (at) view.L.circleMarker([at.lat, at.lon], { radius: 7, color: '#fff', weight: 3, fillColor: '#c65f32', fillOpacity: 1 }).addTo(view.cursor);
  }, [view, at]);

  return (
    <>
      <div className="map-box" ref={box} />
      {problem && <div className="hint" role="status">{problem}</div>}
    </>
  );
}

export function CourseMap() {
  const course = useStore((s) => s.course);
  const stops = useStore((s) => s.stops);
  const [km, setKm] = useState<number | null>(null);
  const marks = useMemo(() => (course ? stops.filter((s) => s.km <= course.distance).map((s, i) => ({ label: `CP${i + 1}`, km: s.km })) : []), [course, stops]);
  const at = useMemo(() => (course && km !== null ? pointAt(course, km) : null), [course, km]);
  if (!course) return null;
  return (
    <Card className="no-print">
      <Eyebrow>COURSE MAP</Eyebrow>
      <h2>Route and elevation</h2>
      <RouteMap course={course} marks={marks} at={at} />
      <Elevation course={course} marks={marks} at={at} onAt={setKm} />
    </Card>
  );
}
