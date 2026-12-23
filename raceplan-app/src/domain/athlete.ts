import { daysSince } from './time';
import type { Activity } from './types';

export interface ProfileInputs {
  age: string;
  weight: string;
  weekly: string;
  longrun: string;
  resthr: string;
  maxhr: string;
  lthr: string;
}

export interface HrBin { label: string; count: number; pct: number }
export interface EvidenceRow { label: string; value: string; confidence: string; note: string }

export interface AthleteAssessment {
  level: 'Preliminary' | 'Initial' | 'Extended';
  activityCount: number;
  totalImported: number;
  recentCount: number;
  hrActivityCount: number;
  sessionTypes: number;
  longestKm: number;
  meanSessionHr: number | null;
  latestDate: string;
  gaps: string[];
  climbingActivities: number;
  hrDistribution: { bins: HrBin[]; total: number; range: string } | null;
  evidence: EvidenceRow[];
  reviewed: Activity[];
  ready: boolean;
}

export const isUsableRun = (a: Activity) => a.isRunning === true && a.distance > 0 && (a.duration ?? 0) > 0;

export function fmtPace(v: number): string {
  if (!Number.isFinite(v)) return 'Insufficient data';
  let m = Math.floor(v);
  let sec = Math.round((v - m) * 60);
  if (sec === 60) {
    m++;
    sec = 0;
  }
  return m + ':' + String(sec).padStart(2, '0') + '/km';
}

const confidence = (n: number, need: number) => (n >= need ? 'Moderate' : n > 0 ? 'Low' : 'Insufficient');

export function assessAthlete(activities: Activity[], profile: ProfileInputs, now = new Date()): AthleteAssessment {
  const runs = activities.filter(isUsableRun);
  const recent = runs.filter((a) => {
    const d = daysSince(a.activityDate, now);
    return d !== null && d <= 56;
  });
  const varied = new Set(runs.map((a) => a.sessionCategory)).size;
  const hrActs = runs.filter((a) => a.avgHr && a.hrCoverage >= 0.2);
  const activityCount = runs.length;

  const level: AthleteAssessment['level'] =
    activityCount >= 6 && recent.length >= 4 && hrActs.length >= 3 ? 'Extended' : activityCount >= 3 && recent.length >= 2 ? 'Initial' : 'Preliminary';

  const gaps: string[] = [];
  if (activityCount < 3) gaps.push(`Upload ${3 - activityCount} more activity file(s) to reach the recommended minimum of three.`);
  if (recent.length < 3) gaps.push('Add more activities dated within the last 8 weeks.');
  if (hrActs.length < 3) gaps.push('More activities with usable heart-rate samples are needed for HR-response analysis.');
  if (!profile.lthr && !profile.maxhr) gaps.push('Enter a measured maximum HR or tested lactate-threshold HR for personalised HR guidance.');
  if (varied < 2) gaps.push('Include varied sessions, such as a long run and a hilly or trail run.');

  const longestKm = runs.length ? Math.max(...runs.map((a) => a.distance)) : 0;
  const meanSessionHr = hrActs.length ? Math.round(hrActs.reduce((a, b) => a + (b.avgHr as number), 0) / hrActs.length) : null;
  const latestDate = runs.map((a) => a.activityDate).filter(Boolean).sort().at(-1) || 'Dates unavailable';

  const sorted = [...runs].sort(
    (a, b) => (a.activityDate || '9999-99-99').localeCompare(b.activityDate || '9999-99-99') || a.name.localeCompare(b.name),
  );
  const paces = sorted.map((a) => (a.duration as number) / 60 / a.distance).filter(Number.isFinite);
  const hrVals = sorted.filter((a) => a.avgHr && a.hrCoverage >= 0.2).map((a) => a.avgHr as number);
  const longRun = sorted.length ? sorted.reduce((x, y) => (y.distance > x.distance ? y : x)) : null;
  const climbVals = sorted.filter((a) => a.distance > 0 && a.gain > 0).map((a) => a.gain / ((a.duration as number) / 3600));
  const climbMedian = climbVals.length ? [...climbVals].sort((a, b) => a - b)[Math.floor(climbVals.length / 2)] : null;

  const hrSamples = sorted.flatMap((a) => a.hrSeries || []);
  let hrDistribution: AthleteAssessment['hrDistribution'] = null;
  if (hrSamples.length >= 30) {
    const lo = Math.floor(Math.min(...hrSamples.map((x) => x.hr)) / 10) * 10;
    const hi = Math.ceil(Math.max(...hrSamples.map((x) => x.hr)) / 10) * 10;
    const bins: HrBin[] = [];
    for (let b = lo; b <= hi; b += 10) {
      const count = hrSamples.filter((x) => x.hr >= b && x.hr < b + 10).length;
      if (count) bins.push({ label: `${b}–${b + 9}`, count, pct: Math.round((count / hrSamples.length) * 100) });
    }
    hrDistribution = {
      bins,
      total: hrSamples.length,
      range: `${Math.min(...hrSamples.map((x) => x.hr))}–${Math.max(...hrSamples.map((x) => x.hr))}`,
    };
  }

  const evidence: EvidenceRow[] = [
    { label: 'Recent activity volume', value: `${recent.length} of ${activityCount} activities within 8 weeks`, confidence: confidence(recent.length, 3), note: 'Date-stamped activity files' },
    {
      label: 'Observed pace range',
      value: paces.length ? `${fmtPace(Math.min(...paces))} to ${fmtPace(Math.max(...paces))}` : 'Insufficient data',
      confidence: confidence(paces.length, 3),
      note: 'Recorded activity duration ÷ recorded activity distance. Not grade-adjusted and not a controlled pace test.',
    },
    {
      label: 'Heart-rate profile',
      value: hrVals.length ? `${Math.round(Math.min(...hrVals))}–${Math.round(Math.max(...hrVals))} bpm session-average range` : 'Insufficient data',
      confidence: confidence(hrVals.length, 3),
      note: 'Per-activity average HR. This range is not a training zone or HR threshold.',
    },
    {
      label: 'Longest uploaded activity',
      value: longRun ? `${longRun.distance.toFixed(1)} km` : 'Insufficient data',
      confidence: confidence(longRun ? 1 : 0, 2),
      note: 'Longest imported activity; does not prove race-distance readiness',
    },
    {
      label: 'Average elevation gain rate',
      value: climbMedian ? `${Math.round(climbMedian)} vertical m/hour median estimate` : 'Insufficient data',
      confidence: confidence(climbVals.length, 3),
      note: 'Smoothed GPS elevation gain ÷ total elapsed activity duration. This is an overall average, not measured uphill climbing speed.',
    },
  ];

  return {
    level,
    activityCount,
    totalImported: activities.length,
    recentCount: recent.length,
    hrActivityCount: hrActs.length,
    sessionTypes: varied,
    longestKm,
    meanSessionHr,
    latestDate,
    gaps,
    climbingActivities: runs.filter((a) => a.gain > 0).length,
    hrDistribution,
    evidence,
    reviewed: sorted,
    ready: activityCount >= 3 && recent.length >= 2,
  };
}
