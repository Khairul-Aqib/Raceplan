/**
 * RACEPLAN local schema (spec section 9, 13 tables). Each entry is one migration,
 * applied in order and tracked with PRAGMA user_version. Never edit a released
 * entry: append a new one.
 *
 * Every row has a text id, created_at, updated_at and deleted_at so a later cloud
 * sync (Phase 7) does not need the tables rebuilt.
 */
const stamps = `
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT`;
const id = 'id TEXT PRIMARY KEY';
const json = (col: string) => `${col} TEXT NOT NULL CHECK (json_valid(${col}))`;
const fk = (col: string, table: string) => `${col} TEXT NOT NULL REFERENCES ${table}(id) ON DELETE CASCADE`;

export const MIGRATIONS: string[] = [
  `
  CREATE TABLE app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE app_preferences (key TEXT PRIMARY KEY, version INTEGER NOT NULL DEFAULT 1, value TEXT NOT NULL, ${stamps});
  CREATE TABLE athlete_profile (${id}, ${json('payload')}, ${stamps});

  CREATE TABLE activities (
    ${id}, position INTEGER NOT NULL, activity_date TEXT, sport_name TEXT, fingerprint TEXT,
    ${json('payload')}, ${stamps});
  CREATE INDEX activities_date ON activities(activity_date);
  CREATE INDEX activities_sport ON activities(sport_name);
  CREATE INDEX activities_fingerprint ON activities(fingerprint);
  CREATE TABLE activity_files (${id}, ${fk('activity_id', 'activities')}, name TEXT NOT NULL, mime_type TEXT, size INTEGER, content BLOB, ${stamps});
  CREATE INDEX activity_files_activity ON activity_files(activity_id);

  CREATE TABLE races (${id}, name TEXT, race_date TEXT, ${json('payload')}, ${stamps});
  CREATE INDEX races_date ON races(race_date);
  CREATE TABLE courses (${id}, race_id TEXT REFERENCES races(id) ON DELETE SET NULL, name TEXT, ${json('payload')}, ${stamps});
  CREATE INDEX courses_race ON courses(race_id);
  CREATE TABLE course_segments (${id}, ${fk('course_id', 'courses')}, position INTEGER NOT NULL, ${json('payload')}, ${stamps}, UNIQUE (course_id, position));
  CREATE TABLE course_features (${id}, ${fk('course_id', 'courses')}, km REAL NOT NULL CHECK (km >= 0), type TEXT NOT NULL, ${json('payload')}, ${stamps});
  CREATE INDEX course_features_course ON course_features(course_id);
  CREATE TABLE checkpoints (${id}, ${fk('course_id', 'courses')}, km REAL NOT NULL CHECK (km >= 0), type TEXT NOT NULL, ${json('payload')}, ${stamps});
  CREATE INDEX checkpoints_course ON checkpoints(course_id);

  CREATE TABLE weather_snapshots (${id}, race_date TEXT, checked_at TEXT NOT NULL, ${json('payload')}, ${stamps});
  CREATE INDEX weather_snapshots_checked ON weather_snapshots(checked_at);
  CREATE TABLE race_strategies (${id}, ${fk('race_id', 'races')}, course_id TEXT REFERENCES courses(id) ON DELETE SET NULL, ${json('payload')}, ${stamps});
  CREATE INDEX race_strategies_race ON race_strategies(race_id);
  CREATE TABLE sync_metadata (entity TEXT NOT NULL, entity_id TEXT NOT NULL, state TEXT, last_synced_at TEXT, PRIMARY KEY (entity, entity_id));
  `,
];
