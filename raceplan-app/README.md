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
- `src/storage/`: `HistoryRepository` interface. `browserHistory` uses IndexedDB and localStorage, with the same keys as 0.9.32, so existing saved history and preferences carry over on the same origin. The SQLite WASM implementation (Phase 2) replaces this module without UI changes.
- `src/state/`: Zustand store plus selectors. The assessment and race simulation are derived values, so they update automatically with no hidden button, timers or DOM observers.
- `src/components/`: the six screens (Overview, Athlete, Course, Strategy, History, Settings).
- `src/styles/global.css`: the original CSS copied unchanged, so the look matches 0.9.32.

## Behaviour differences from 0.9.32
- Bug fixes listed in `../CALCULATION_AUDIT.md` section 5.
- The race strategy generates automatically; there is no generate button.
- The athlete assessment shows automatically when activities exist; there is no re-run button.
- CLEAR HISTORY now asks for confirmation.
- Overview countdown shows days, hours and minutes.
- The report card uses the entered race name and course distance instead of the hard-coded LAGONG30 text.

## Not done yet
- Course map (Leaflet) and elevation chart: waiting for a mockup.
- SQLite migration, accounts and cloud sync (spec Phases 2, 3 and 7).
- App icons for installability (a placeholder SVG is used).
- Not checked in a real browser, on a phone, or against Vercel.
