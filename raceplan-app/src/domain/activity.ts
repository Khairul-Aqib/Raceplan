import { decodeFit, FIT_EPOCH_MS, SESSION } from './fit';
import { parseTcxLaps, parseXml, parseXmlPoints, xmlFirst } from './gpx';
import { analyseTrack } from './track';
import { localDateString } from './time';
import type { Activity, TrackPoint } from './types';

export interface FileLike {
  name: string;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

const FIT_SPORT_NAMES: Record<number, string> = {
  0: 'generic', 1: 'running', 2: 'cycling', 3: 'transition', 4: 'fitness equipment', 5: 'swimming', 6: 'basketball',
  7: 'soccer', 8: 'tennis', 9: 'american football', 10: 'training', 11: 'walking', 12: 'cross-country skiing',
  13: 'alpine skiing', 14: 'snowboarding', 15: 'rowing', 16: 'mountaineering', 17: 'hiking', 18: 'multisport',
  19: 'paddling', 20: 'flying', 21: 'e-biking', 22: 'motorcycling', 23: 'boating', 24: 'driving', 25: 'golf',
  26: 'hang gliding', 27: 'horseback riding', 28: 'hunting', 29: 'fishing', 30: 'inline skating', 31: 'rock climbing',
  32: 'sailing', 33: 'ice skating', 34: 'sky diving', 35: 'snowshoeing', 36: 'snowmobiling', 37: 'stand-up paddleboarding',
  38: 'surfing', 39: 'wakeboarding', 40: 'water skiing', 41: 'kayaking', 42: 'rafting', 43: 'windsurfing',
  44: 'kitesurfing', 45: 'tactical', 46: 'jumpmaster', 47: 'boxing', 48: 'floor climbing', 49: 'baseball', 64: 'padel',
};

const validHr = (x: number | null | undefined): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 40 && x <= 230;

export async function parseActivity(file: FileLike): Promise<Activity> {
  const lower = file.name.toLowerCase();
  const isFit = lower.endsWith('.fit');
  const type: Activity['type'] = isFit ? 'fit' : lower.endsWith('.tcx') ? 'tcx' : 'gpx';

  let doc: Document | null = null;
  let fit: ReturnType<typeof decodeFit> | null = null;
  let pts: TrackPoint[] = [];
  if (isFit) {
    fit = decodeFit(await file.arrayBuffer());
    pts = fit.pts.map((p) => ({ lat: p.lat as number, lon: p.lon as number, ele: p.ele, time: p.time, hr: p.hr }));
  } else {
    const txt = await file.text();
    try {
      doc = parseXml(txt);
    } catch {
      throw new Error('Invalid activity file.');
    }
    pts = parseXmlPoints(txt, type as 'gpx' | 'tcx');
  }

  const gpsPts = pts.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  const r =
    gpsPts.length >= 2
      ? analyseTrack(gpsPts)
      : { distance: 0, gain: 0, loss: 0, validElevationPoints: 0, elevationCoverage: 0 };
  const sourceTimes = pts.map((p) => p.time).filter((t): t is number => Number.isFinite(t as number));
  const times = [...sourceTimes].sort((a, b) => a - b);
  const hrs = pts.map((p) => p.hr).filter(validHr);

  let recordedDistance: number | null = null;
  let summaryDuration: number | null = null;
  let summaryAvgHr: number | null = null;
  let summaryMaxHr: number | null = null;

  if (type === 'tcx' && doc) {
    // Sum every lap. Reading only the first lap under-reports multi-lap activities.
    const laps = parseTcxLaps(doc);
    const dist = laps.reduce((s, l) => s + (l.distanceMeters && l.distanceMeters > 0 ? l.distanceMeters : 0), 0);
    const secs = laps.reduce((s, l) => s + (l.totalTimeSeconds && l.totalTimeSeconds > 0 ? l.totalTimeSeconds : 0), 0);
    if (dist > 0) recordedDistance = dist / 1000;
    if (secs > 0) summaryDuration = secs;
    const weighted = laps.filter((l) => validHr(l.avgHr) && (l.totalTimeSeconds ?? 0) > 0);
    const wTime = weighted.reduce((s, l) => s + (l.totalTimeSeconds as number), 0);
    if (wTime > 0) summaryAvgHr = weighted.reduce((s, l) => s + (l.avgHr as number) * (l.totalTimeSeconds as number), 0) / wTime;
    const maxes = laps.map((l) => l.maxHr).filter(validHr);
    if (maxes.length) summaryMaxHr = Math.max(...maxes);
  }

  if (isFit && fit) {
    const s = fit.session;
    const num = (k: number) => (typeof s[k] === 'number' ? (s[k] as number) : null);
    const timer = num(SESSION.totalTimerTime);
    const dist = num(SESSION.totalDistance);
    if (timer !== null) summaryDuration = timer / 1000;
    if (dist !== null) recordedDistance = dist / 100000;
    const a = num(SESSION.avgHeartRate);
    const m = num(SESSION.maxHeartRate);
    if (validHr(a)) summaryAvgHr = a;
    if (validHr(m)) summaryMaxHr = m;
  }

  const gpsDistance = r.distance;
  const distance = recordedDistance || gpsDistance;
  const duration = summaryDuration || (times.length > 1 ? (times[times.length - 1] - times[0]) / 1000 : null);

  let activityStart: number | null = times.length ? times[0] : null;
  if (activityStart === null) {
    if (type === 'tcx' && doc) {
      const act = doc.getElementsByTagNameNS('*', 'Activity')[0];
      const id = act?.getElementsByTagNameNS('*', 'Id')[0]?.textContent;
      const lap = doc.getElementsByTagNameNS('*', 'Lap')[0]?.getAttribute('StartTime');
      activityStart = Date.parse(id || '') || Date.parse(lap || '') || null;
    } else if (isFit && fit && typeof fit.session[SESSION.startTime] === 'number') {
      activityStart = FIT_EPOCH_MS + (fit.session[SESSION.startTime] as number) * 1000;
    }
  }
  // Local calendar date of the activity start, not the UTC date.
  const activityDate = activityStart !== null && Number.isFinite(activityStart) ? localDateString(activityStart) : null;

  const climbingDensity = distance > 0 ? r.gain / distance : 0;
  const hrCoverage = pts.length ? hrs.length / pts.length : 0;
  const tcxSport = type === 'tcx' && doc ? (doc.getElementsByTagNameNS('*', 'Activity')[0]?.getAttribute('Sport') || '').toLowerCase() : '';
  const sportCode = isFit ? fit?.sport ?? null : null;
  const sportName = isFit ? FIT_SPORT_NAMES[sportCode as number] || 'unknown FIT sport' : type === 'tcx' ? tcxSport || 'unknown TCX sport' : 'unknown GPX sport';
  const isRunning = isFit ? sportCode === 1 : type === 'tcx' ? tcxSport === 'running' : false;
  const isKnownNonRunning = isFit && sportCode !== 1;
  const sessionCategory = !isRunning
    ? isKnownNonRunning
      ? 'Non-running / cross-training'
      : 'Sport not identified'
    : distance >= 15 || (duration ?? 0) >= 5400
      ? 'Long endurance'
      : climbingDensity >= 20
        ? 'Hilly / elevation'
        : 'Short / steady';

  const recordAvgHr = hrs.length ? hrs.reduce((a, b) => a + b, 0) / hrs.length : null;
  const recordMaxHr = hrs.length ? Math.max(...hrs) : null;
  const avgHr = validHr(summaryAvgHr) ? summaryAvgHr : recordAvgHr;
  const maxHr = validHr(summaryMaxHr) ? summaryMaxHr : recordMaxHr;
  const discrepancy = recordedDistance && gpsDistance > 0 ? Math.abs(recordedDistance - gpsDistance) / recordedDistance : null;

  const warnings: string[] = [];
  if (!r.validElevationPoints) warnings.push('No GPS/elevation track');
  if (!hrs.length && !avgHr) warnings.push('No heart-rate samples');
  if (discrepancy !== null && discrepancy > 0.1) warnings.push('Recorded distance differs from GPS-derived distance');
  if (!duration) warnings.push('No reliable duration');
  if (isFit && gpsPts.length < 2) warnings.push('FIT activity has no usable GPS track');

  const hrPts = pts.filter((p) => Number.isFinite(p.time as number) && validHr(p.hr));
  const tt = hrPts.map((p) => p.time as number).sort((a, b) => a - b);
  const bins: Record<string, number> = {};
  for (let lo = 40; lo < 220; lo += 10) bins[lo + '-' + (lo + 9)] = hrPts.filter((p) => (p.hr as number) >= lo && (p.hr as number) < lo + 10).length;
  const span = times.length > 1 ? (times[times.length - 1] - times[0]) / 1000 : null;
  let maxGap = 0;
  for (let i = 1; i < tt.length; i++) maxGap = Math.max(maxGap, (tt[i] - tt[i - 1]) / 1000);
  const sessTimer = isFit && fit && typeof fit.session[SESSION.totalTimerTime] === 'number' ? (fit.session[SESSION.totalTimerTime] as number) : null;

  return {
    name: file.name,
    type,
    sport: sportCode,
    sportName,
    isRunning,
    distance,
    gpsDistance,
    gain: r.gain,
    loss: r.loss,
    avgHr,
    maxHr,
    duration,
    activityDate,
    sessionCategory,
    hrCoverage,
    hrSamples: hrs.length,
    hrSeries: hrPts.map((p) => ({ time: p.time as number, hr: p.hr as number })),
    timestampAudit: {
      recordCount: pts.length,
      timestamped: sourceTimes.length,
      missingTimestamps: pts.length - sourceTimes.length,
      duplicateTimestamps: sourceTimes.length - new Set(sourceTimes).size,
      outOfOrder: sourceTimes.slice(1).filter((t, i) => t < sourceTimes[i]).length,
      gpsPoints: gpsPts.length,
      validHr: hrPts.length,
      missingHr: pts.length - hrPts.length,
      minHr: hrPts.length ? Math.min(...hrPts.map((p) => p.hr as number)) : null,
      maxHr: hrPts.length ? Math.max(...hrPts.map((p) => p.hr as number)) : null,
      firstTimestamp: times.length ? times[0] : null,
      lastTimestamp: times.length ? times[times.length - 1] : null,
      timestampSpanSeconds: span,
      sessionDurationDeltaSeconds: sessTimer !== null && span !== null ? span - sessTimer / 1000 : null,
      hrDistribution: bins,
      maxHrGapSeconds: maxGap,
    },
    points: pts.length,
    elevationCoverage: r.elevationCoverage,
    courseLike: /lagong|gombak/i.test(file.name),
    distanceSource: isFit ? 'FIT session summary' : recordedDistance ? 'TCX lap summary' : 'GPS track',
    warnings,
    quality: warnings.length ? 'Check data' : 'Basic fields present',
  };
}

/** 64-bit FNV-1a content fingerprint, used only for duplicate detection. */
export async function activityFingerprint(file: Pick<FileLike, 'arrayBuffer'>): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < bytes.length; i++) {
    h ^= BigInt(bytes[i]);
    h = BigInt.asUintN(64, h * 0x100000001b3n);
  }
  return 'fnv1a64-' + h.toString(16).padStart(16, '0');
}

/** Stable identity used to catch the same activity imported from a different file. */
export function activityIdentity(a: Partial<Activity>): string {
  const start = a.timestampAudit && Number.isFinite(a.timestampAudit.firstTimestamp) ? Math.round((a.timestampAudit.firstTimestamp as number) / 1000) : 'no-time';
  const duration = Number.isFinite(a.duration as number) ? Math.round(a.duration as number) : 'no-duration';
  const sport = String(a.sportName || a.sport || a.sessionCategory || 'unknown').toLowerCase();
  return [a.type || '', sport, start, duration].join('|');
}

export { xmlFirst };
