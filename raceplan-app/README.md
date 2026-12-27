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

## Structure
- `src/domain/`: pure logic with no UI. `track` (GPX analysis and segmentation), `fit`, `gpx` (GPX/TCX parsing), `activity`, `athlete`, `weather`, `simulation`, `time`.
- `src/storage/`: see Storage below.
- `src/state/`: Zustand store plus selectors. The assessment and race simulation are derived values, so they update automatically with no hidden button, timers or DOM observers.
- `src/components/`: the six screens (Overview, Athlete, Course, Strategy, History, Settings).
- `src/styles/global.css`: the original CSS copied unchanged, so the look matches 0.9.32.

## Storage
- The device copy (IndexedDB and localStorage) is what the app reads and writes, so it works offline.
- Once Firebase is configured, an email and password account is required to open the app (no email verification yet). It works offline after sign-in, and history, settings and races are synced to Firestore. Data is gzipped and split into parts (`storage/cloud.ts`).
- Signing in merges the device's data with the account's (`storage/sync.ts`, `merge.ts`). Changes from another device arrive on the next load.
- Profile, race, course (with the uploaded GPX), checkpoints, course features, forecast and strategy are saved shortly after each change (`storage/workspace.ts`).
- Several races can be saved; the bar under the navigation switches between them. Each has its own course, checkpoints, plan and report. Athlete profile, activities and fuel are shared.
- Importing new activities clears the athlete-ownership confirmation.

## Firebase setup
1. In the Firebase console, create a project (Spark plan) and add a Web app.
2. Authentication > Sign-in method: enable **Email/Password**.
3. Firestore Database: create it, then paste `firestore.rules` into the Rules tab and publish.
4. Copy `.env.example` to `.env.local`, fill it in, and add the same variables in Vercel.

## Course map, race-day sheet, account deletion
- The Course page shows the route on an OpenStreetMap background (Leaflet) with an elevation chart. The background needs internet. OpenStreetMap's free tile server suits light use only, so a widely used app needs a paid tile provider.
- Race Strategy opens a printable race-day sheet. Checkpoint cutoffs are optional and shown for point-to-point races.
- Settings can delete the account, its cloud backup and the data on the device (password required). Another signed-in device keeps its own local copy.

## Behaviour differences from 0.9.32
- Bug fixes listed in `../CALCULATION_AUDIT.md` section 5.
- The race strategy generates automatically; there is no generate button.
- The athlete assessment shows automatically when activities exist; there is no re-run button.
- CLEAR HISTORY now asks for confirmation.
- Overview countdown shows days, hours and minutes.
- The report card uses the entered race name and course distance instead of the hard-coded LAGONG30 text.

## Not done yet
- Full backup and restore (the history backup does not include the race or course), live sync between open devices.
- Forgot password is not tested.
- App icons for installability (a placeholder SVG is used).
- Checked in desktop Chrome only; not on a phone or against Vercel.
