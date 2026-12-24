// Small localStorage helpers. Keys are identical to prototype 0.9.32 so saved preferences carry over.
export const KEYS = {
  fuel: 'raceplanFuelProfile',
  training: 'raceplan_training_context_v1',
  theme: 'raceplan_theme',
  raceFormat: 'raceplan_race_format_v1',
  weather: 'raceplan_weather_snapshots_v1',
} as const;

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

let mirror: ((key: string, value: string) => void) | null = null;
/** Lets SQLite keep its own copy of every successful write. */
export function setPrefMirror(fn: (key: string, value: string) => void): void {
  mirror = fn;
}

/** Returns false when the write failed, so callers never claim data was saved when it was not. */
export function writeJson(key: string, value: unknown): boolean {
  try {
    const raw = JSON.stringify(value);
    localStorage.setItem(key, raw);
    mirror?.(key, raw);
    return true;
  } catch {
    return false;
  }
}

export function readString(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeString(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    mirror?.(key, value);
    return true;
  } catch {
    return false;
  }
}
