# RACEPLAN app (component rebuild)

Rebuild of prototype 0.9.32 (`../RacePlan/index.html`, left unchanged as the reference baseline) as a typed, component-based app.

## Stack
- Vite, TypeScript, React 19
- Zustand for state
- vite-plugin-pwa (service worker and manifest)
- Vitest and jsdom for tests

## Commands
```
npm install
npm run dev        # local dev server
npm test           # domain tests and UI smoke tests
npm run typecheck
npm run build      # outputs dist/ (deploy to Vercel as a Vite project)
```

## Supabase
Connection only for now: no sign-in or sync, and no screen uses it yet.

1. Copy `.env.example` to `.env.local`.
2. Fill in the project URL and publishable key (Supabase dashboard, **Connect**).
3. Add the same two variables in Vercel, then redeploy.

The client is in `src/storage/supabase.ts`. Never use the secret or `service_role` key: anything prefixed `VITE_` is readable by anyone who opens the site.

## Structure
- `src/domain/`: pure logic with no UI. `track` (GPX analysis and segmentation), `fit`, `gpx` (GPX/TCX parsing), `activity`, `athlete`, `weather`, `simulation`, `time`.
- `src/storage/`: see Storage below.
- `src/state/`: Zustand store plus selectors. The assessment and race simulation are derived values, so they update automatically with no hidden button, timers or DOM observers.
- `src/components/`: the six screens (Overview, Athlete, Course, Strategy, History, Settings).
- `src/styles/global.css`: the original CSS copied unchanged, so the look matches 0.9.32.

## Storage
SQLite WASM in a worker (`src/storage/db/`), stored in OPFS with the `opfs-sahpool` VFS, so no special Vercel headers are needed.

- `storage/index.ts` is what the app uses. Activity history is read from SQLite, and also written to the 0.9.32 IndexedDB/localStorage stores.
- The first load migrates those stores into SQLite. Later loads pick up anything written while SQLite was unavailable. Nothing legacy is deleted by the migration.
- A second open tab, or a browser without OPFS, uses IndexedDB. Settings shows which is in use.
- The schema is in `storage/db/schema.ts` (13 tables). The spec's `raceplan_local_schema_v1.sql` was not available, so it was written from spec section 9.
- Only activity history, preferences and weather snapshots are stored so far. Profile, race, course, checkpoints and strategy are Phase 3.

## Behaviour differences from 0.9.32
- Bug fixes listed in `../CALCULATION_AUDIT.md` section 5.
- The race strategy generates automatically; there is no generate button.
- The athlete assessment shows automatically when activities exist; there is no re-run button.
- CLEAR HISTORY now asks for confirmation.
- Overview countdown shows days, hours and minutes.
- The report card uses the entered race name and course distance instead of the hard-coded LAGONG30 text.

## Not done yet
- Course map (Leaflet) and elevation chart: waiting for a mockup.
- Phase 3 persistence, full backup and restore, accounts and cloud sync.
- SQLite not yet tested on Android Chrome or iOS Safari.
- App icons for installability (a placeholder SVG is used).
- Checked in desktop Chrome only; not on a phone or against Vercel.
