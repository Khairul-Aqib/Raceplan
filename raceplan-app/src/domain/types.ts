export interface TrackPoint {
  lat: number;
  lon: number;
  ele: number | null;
  time: number | null;
  hr: number | null;
  recordedDistance?: number | null;
}

export interface Track {
  distance: number; // km
  gain: number;
  loss: number;
  min: number | null;
  max: number | null;
  points: TrackPoint[];
  dist: number[]; // metres, cumulative
  sm: (number | null)[]; // smoothed elevation
  validElevationPoints: number;
  elevationCoverage: number;
}

export interface Segment {
  start: number; // km
  end: number;
  startEle: number;
  endEle: number;
  gain: number;
  loss: number;
  label: string;
  avgGrade: number;
  steepestGrade: number;
  tip: string;
}

export interface Course extends Track {
  segments: Segment[];
}

export interface TimestampAudit {
  recordCount: number;
  timestamped: number;
  missingTimestamps: number;
  duplicateTimestamps: number;
  outOfOrder: number;
  gpsPoints: number;
  validHr: number;
  missingHr: number;
  minHr: number | null;
  maxHr: number | null;
  firstTimestamp: number | null;
  lastTimestamp: number | null;
  timestampSpanSeconds: number | null;
  sessionDurationDeltaSeconds: number | null;
  hrDistribution: Record<string, number>;
  maxHrGapSeconds: number;
}

export interface Activity {
  name: string;
  type: 'fit' | 'tcx' | 'gpx';
  sport: number | null;
  sportName: string;
  isRunning: boolean;
  distance: number;
  gpsDistance: number;
  gain: number;
  loss: number;
  avgHr: number | null;
  maxHr: number | null;
  duration: number | null;
  activityDate: string | null;
  sessionCategory: string;
  hrCoverage: number;
  hrSamples: number;
  hrSeries: { time: number; hr: number }[];
  timestampAudit: TimestampAudit;
  points: number;
  elevationCoverage: number;
  courseLike: boolean;
  distanceSource: string;
  warnings: string[];
  quality: string;
  fingerprint?: string;
}

export interface Stop {
  id: string;
  km: number;
  type: string;
  minutes: number;
  source: string;
  notes: string;
  /** Clock time (HH:MM) by which the runner must reach this checkpoint. */
  cutoff?: string;
}

export interface Feature {
  id: string;
  km: number;
  type: string;
  description: string;
  source: string;
}

export type RaceFormat = 'point' | 'loop' | 'timed';

export interface RouteSample {
  fraction: number;
  km: number;
  lat: number;
  lon: number;
  elevation: number | null;
}

export interface HourlyForecast {
  time: string[];
  [key: string]: (number | null)[] | string[];
}

export interface RouteForecast {
  samples: RouteSample[];
  locations: { hourly: HourlyForecast }[];
  date: string;
  start: string;
  checkedAt: string;
  source: string;
}

export interface FuelProfile {
  name: string;
  carbs: number | string;
}
