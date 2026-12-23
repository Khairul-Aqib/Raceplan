import type { RouteForecast, RouteSample, Track } from './types';

const HOURLY = 'temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,wind_speed_10m,wind_direction_10m,weather_code';
const REQUIRED = ['temperature_2m', 'relative_humidity_2m', 'precipitation_probability', 'precipitation', 'wind_speed_10m', 'wind_direction_10m', 'weather_code'];

/** Five positions along the course (0, 25, 50, 75, 100%). */
export function routeSamples(course: Pick<Track, 'points' | 'dist' | 'sm'> | null): RouteSample[] {
  if (!course || !Array.isArray(course.points) || !Array.isArray(course.dist) || course.points.length < 2) {
    throw new Error('Upload the GPX before checking route-wide weather.');
  }
  const total = course.dist[course.dist.length - 1];
  if (!Number.isFinite(total) || total <= 0) throw new Error('The GPX has no usable route distance.');
  return [0, 0.25, 0.5, 0.75, 1]
    .map((x) => x * total)
    .map((d) => {
      let best = 0;
      let delta = Infinity;
      for (let i = 0; i < course.dist.length; i++) {
        const dd = Math.abs(course.dist[i] - d);
        if (dd < delta) {
          delta = dd;
          best = i;
        }
      }
      const p = course.points[best];
      if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) throw new Error('A route sample is missing GPS coordinates.');
      const e = course.sm[best];
      return { fraction: d / total, km: d / 1000, lat: p.lat, lon: p.lon, elevation: e != null && Number.isFinite(e) ? e : null };
    });
}

export function forecastUrl(samples: RouteSample[]): string {
  const lats = samples.map((s) => s.lat.toFixed(5)).join(',');
  const lons = samples.map((s) => s.lon.toFixed(5)).join(',');
  return `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lats)}&longitude=${encodeURIComponent(lons)}&hourly=${HOURLY}&timezone=auto&forecast_days=16`;
}

/** Validate an Open-Meteo multi-location payload and build a RouteForecast. */
export function buildRouteForecast(payload: unknown, samples: RouteSample[], date: string, start: string): RouteForecast {
  const locations = (Array.isArray(payload) ? payload : [payload]) as RouteForecast['locations'];
  if (locations.length !== samples.length) throw new Error('Weather service did not return data for all route samples.');
  const requested = date + 'T' + start.slice(0, 2) + ':00';
  locations.forEach((loc, i) => {
    const times = loc?.hourly?.time;
    if (!Array.isArray(times) || !times.length) throw new Error('Hourly forecast is missing at route position ' + (i + 1) + '.');
    const ix = times.findIndex((t) => typeof t === 'string' && t.slice(0, 13) === requested.slice(0, 13));
    if (ix < 0) throw new Error('The selected race start is outside forecast coverage at route position ' + (i + 1) + '. Refresh closer to race day.');
    REQUIRED.forEach((k) => {
      const arr = loc.hourly[k] as unknown[] | undefined;
      if (!Array.isArray(arr) || arr.length !== times.length) throw new Error('Forecast field ' + k + ' is incomplete at route position ' + (i + 1) + '.');
    });
    ['temperature_2m', 'relative_humidity_2m', 'precipitation_probability', 'wind_speed_10m'].forEach((k) => {
      if (!Number.isFinite((loc.hourly[k] as number[])[ix])) throw new Error('Forecast ' + k + ' is unavailable at route position ' + (i + 1) + ' for the selected start hour.');
    });
  });
  return { samples, locations, date, start, checkedAt: new Date().toISOString(), source: 'Open-Meteo hourly multi-location forecast' };
}

export interface WeatherPoint {
  temp: number | null; humidity: number | null; rain: number | null; precip: number | null;
  wind: number | null; windDirection: number | null; code: number | null; time: string; fraction: number;
}

function addMinutesToLocalHour(date: string, clock: string, minutes: number): string | null {
  const m = String(clock || '06:00').match(/^(\d{2}):(\d{2})$/);
  if (!m || !/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return null;
  const d = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)), Number(m[1]), Number(m[2]) + minutes));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(d.getUTCHours())}`;
}

/** Forecast at a course position (km, may exceed one loop) and elapsed minutes after the start. */
export function weatherAt(forecast: RouteForecast | null, km: number, elapsedMinutes: number, totalKm: number, looped: boolean): WeatherPoint | null {
  if (!forecast || !Array.isArray(forecast.samples) || !Array.isArray(forecast.locations) || !(totalKm > 0)) return null;
  const routeKm = looped ? km % totalKm : km;
  const fraction = Math.max(0, Math.min(1, routeKm / totalKm));
  let nearest = 0;
  let delta = Infinity;
  forecast.samples.forEach((s, i) => {
    const d = Math.abs(Number(s.fraction) - fraction);
    if (d < delta) {
      delta = d;
      nearest = i;
    }
  });
  const loc = forecast.locations[nearest];
  const times = loc?.hourly?.time;
  if (!Array.isArray(times)) return null;
  const key = addMinutesToLocalHour(forecast.date, forecast.start || '06:00', elapsedMinutes);
  if (!key) return null;
  const ix = times.findIndex((t) => t.slice(0, 13) === key);
  if (ix < 0) return null;
  const v = (k: string): number | null => {
    const x = (loc.hourly[k] as (number | null)[] | undefined)?.[ix];
    return typeof x === 'number' && Number.isFinite(x) ? x : null;
  };
  return { temp: v('temperature_2m'), humidity: v('relative_humidity_2m'), rain: v('precipitation_probability'), precip: v('precipitation'), wind: v('wind_speed_10m'), windDirection: v('wind_direction_10m'), code: v('weather_code'), time: times[ix], fraction };
}

/** Interval (ms) between automatic refreshes, or null outside the 16-day forecast window. */
export function refreshIntervalMs(date: string, start: string, now = Date.now()): number | null {
  if (!date) return null;
  const race = new Date(date + 'T' + (start || '06:00') + ':00');
  if (Number.isNaN(race.getTime())) return null;
  const days = (race.getTime() - now) / 86400000;
  if (days < 0 || days > 16) return null;
  const h = 3600000;
  if (days <= 1) return 3 * h;
  if (days <= 3) return 6 * h;
  if (days <= 7) return 12 * h;
  return 24 * h;
}

export interface SnapshotPoint {
  km: number; temp: number | null; humidity: number | null; rain: number | null; precip: number | null;
  wind: number | null; windDirection: number | null; code: number | null;
}
export interface WeatherSnapshot { checkedAt: string; date: string; start: string; source: string; points: SnapshotPoint[] }

export function snapshotSummary(forecast: RouteForecast): SnapshotPoint[] {
  return forecast.samples.map((sample, i) => {
    const loc = forecast.locations[i];
    const times = loc?.hourly?.time;
    const m = String(forecast.start || '06:00').match(/^(\d{2}):(\d{2})$/);
    const empty = { km: sample.km, temp: null, humidity: null, rain: null, precip: null, wind: null, windDirection: null, code: null };
    if (!Array.isArray(times) || !m) return empty;
    const key = forecast.date + 'T' + m[1];
    const ix = times.findIndex((t) => t.slice(0, 13) === key);
    if (ix < 0) return empty;
    const v = (k: string): number | null => {
      const n = (loc.hourly[k] as (number | null)[] | undefined)?.[ix];
      return typeof n === 'number' && Number.isFinite(n) ? n : null;
    };
    return { km: sample.km, temp: v('temperature_2m'), humidity: v('relative_humidity_2m'), rain: v('precipitation_probability'), precip: v('precipitation'), wind: v('wind_speed_10m'), windDirection: v('wind_direction_10m'), code: v('weather_code') };
  });
}

/** Human-readable change log between the latest and previous snapshot. */
export function describeSnapshots(items: WeatherSnapshot[]): string {
  if (!items.length) return 'Forecast history and changes will appear here after the first successful check.';
  const current = items[items.length - 1];
  const previous = items.length > 1 ? items[items.length - 2] : null;
  const disp = (v: number | null, d: number, s: string) => (Number.isFinite(v as number) ? (v as number).toFixed(d) + s : 'Unavailable');
  const lines = ['LATEST FORECAST VALUES AT RACE START', 'Checked: ' + new Date(current.checkedAt).toLocaleString(), 'Race start: ' + current.date + ' ' + current.start, 'Saved snapshots: ' + Math.min(items.length, 10)];
  current.points.forEach((p) => lines.push(`KM ${p.km.toFixed(1)}: ${disp(p.temp, 1, '°C')} temperature · ${disp(p.humidity, 0, '%')} humidity · ${disp(p.rain, 0, '%')} rain probability · ${disp(p.wind, 1, ' km/h')} wind`));
  if (previous && previous.date === current.date && previous.start === current.start) {
    lines.push('CHANGE SINCE PREVIOUS CHECK (0.0 MEANS UNCHANGED)');
    current.points.forEach((p, i) => {
      const old = previous.points?.[i];
      if (!old) return;
      const delta = (label: string, a: number | null, b: number | null, suffix: string) => {
        if (Number.isFinite(a as number) && Number.isFinite(b as number)) {
          const d = (a as number) - (b as number);
          lines.push(`KM ${p.km.toFixed(1)} ${label}: ${d > 0 ? '+' : ''}${d.toFixed(1)}${suffix}`);
        } else lines.push(`KM ${p.km.toFixed(1)} ${label}: comparison unavailable`);
      };
      delta('temperature change', p.temp, old.temp, '°C');
      delta('humidity change', p.humidity, old.humidity, ' points');
      delta('rain probability change', p.rain, old.rain, ' points');
      delta('wind change', p.wind, old.wind, ' km/h');
    });
  } else lines.push('No earlier snapshot exists for this race date and start time.');
  return lines.join('\n');
}
