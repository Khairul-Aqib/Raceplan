# RACEPLAN calculation audit

**Date:** 20 December 2026
**Build audited:** 0.9.32 (`RacePlan/index.html`)
**Method:** Code read-through, plus the app's own functions run in Node against `test-data/` (LAGONG30 GPX and the four Padel FIT files).
**Status:** Findings only. No code has been changed.

Line numbers refer to `RacePlan/index.html` at the time of the audit.

---

## 1. Confirmed bugs

| # | Severity | Area | Status |
|---|---|---|---|
| 1 | High | Segment boundaries lose 100 m each | Open |
| 2 | High | Checkpoint in a segment gap breaks the simulation | Open |
| 3 | High | Elevation gain undercounted | Open |
| 4 | Medium | FIT max HR reads the wrong field | Open |
| 5 | Medium | Overview "Expected finish" never shows | Open |

### 1. Segments skip 100 m between each pair
- **Where:** `makeSegments`, lines 683-684 and 704.
- **Cause:** a chunk ends at sample `i-1` and the next starts at sample `i`, so each boundary drops one 100 m sample step.
- **Measured:** LAGONG30 produces 21 segments covering 31.39 km of 33.39 km, about 6% short. Gaps are exactly 100 m (3.70 to 3.80, 5.00 to 5.10 and so on).
- **Impact:** the simulation sums per-segment distance, so every estimated time is short by about the same proportion.

### 2. A checkpoint inside a gap breaks the simulation
- **Where:** the stop loop, lines 1900-1903, and the accounting check at line 1944.
- **Cause:** a stop at, say, KM 3.75 is not consumed by the segment before the gap. The next segment then consumes it (`stopIndex++`) but skips it because `km < start`. It is never added to `stopTotal`.
- **Result:** the simulation throws "Checkpoint stop accounting failed".
- **Evidence:** from reading the code, not run. About 6% of possible stop positions fall in a gap.
- **Fixing bug 1 also fixes this.**

### 3. Elevation gain is probably undercounted
- **Where:** `analyseTrack`, line 643. Each point-to-point step of 2 m or less on the smoothed profile is ignored.
- **Cause:** GPX points are 10-15 m apart, so most real climbing is steps under 2 m and is discarded.
- **Measured on LAGONG30:**
  - App gain: 852 m
  - Smoothed profile with 3 m hysteresis: 1,382 m
  - Raw sum of positive deltas: 3,092 m (noise, not a valid figure)
- **Action:** compare against the organiser's published elevation gain to pick the correct method and threshold.
- **Impact:** also feeds activity gain, climb density, the m/h climb rate and the session category.

### 4. FIT max HR reads the wrong field
- **Where:** `parseActivity`, line 768. It reads session fields 15 and 16 as avg and max HR.
- **Cause:** in the FIT session message, field 15 is max speed, 16 is avg HR and 17 is max HR.
- **Measured (Padel files):** field 16 is 117-122 (the average) and field 17 is 144-154 (the maximum).
- **Result:** "max HR" shows the average. A false "Invalid FIT session average HR ignored" warning is also logged. Average HR still comes out correct via the per-record fallback.

### 5. Overview "Expected finish" never appears
- **Where:** `raceplanLatestSimulation` is assigned at line 1947, before `projectedFinishLabel` and `raceStartDate` are assigned at lines 1959-1961.
- **Cause:** variable hoisting. The values are `undefined` when the object is built.
- **Result:** `estimate()` (line 1408) never matches the race date and clock, so the finish label is always empty.
- **Fix direction:** compute the projected finish before building the object.

---

## 2. Smaller issues

- **Activity date uses UTC.** Line 773 uses `toISOString().slice(0,10)`. A 06:00 run in Malaysia (UTC+8) is dated the previous day.
- **Same-day runs before noon are left out of recent totals.** Line 1400 parses dates as `T12:00` local, and the 7-day and 28-day filters compare against `now`.
- **TCX reads only the first `<Lap>`.** Line 759. A multi-lap file reports only lap 1's distance and duration.
- **Cutoff window is limited to 24 h.** It is computed as `(cutoff - start + 1440) % 1440`, so multi-day ultras can't be represented.
- **Dead code.** The original `generateStrategy` handler (lines 1044-1107) is overridden by the capture-phase handler at line 1995. Its hard-coded 22/16/13 min/km paces never run.
- **Comment and code disagree.** The comment at line 685 says short fragments merge into the "closest gradient" neighbour. The code always merges into the previous segment.
- **Hard-coded course text.** The report card (line 1111) is fixed to "TRAIL DES GOMBAK · LAGONG30 · 33.39 KM".

---

## 3. Not verified

- **Finish-time accuracy.** Not compared with real race outcomes.
- **Heuristic coefficients.** These are hand-set, not validated:
  - Terrain multipliers: 1.55 (climb), 2.0 (steep climb), 1.18 (descent), 1.35 (steep descent).
  - Fatigue model: capped at 18%.
  - Recovery credit.
  - Weather adjustments.
- **Pace baseline.** It is the median of whole-activity average pace. That includes stops and hilly runs, but it is applied as a flat-ground pace.
- **Not tested beyond reading:** weather matching, loop and timed-loop logic, and the fuelling schedule. The pack-interval logic (`pack carbs / g/h * 60`) looked consistent.

---

## 4. Suggested fix order

1. Segment gaps (bug 1). This also resolves bug 2.
2. Elevation gain method (bug 3), after checking the organiser's figure.
3. FIT HR field numbers (bug 4).
4. Projected finish assignment order (bug 5).
5. UTC date and noon-cutoff issues.
6. Add regression tests using LAGONG30 and the Padel FIT files, so the fixes stay fixed and the SQLite migration can be checked against them.

---

## 5. Fix status in `raceplan-app/` (added during the component rebuild)

The original `RacePlan/index.html` (0.9.32) is unchanged and still contains all of the bugs above. The rebuilt app in `raceplan-app/` fixes them, each with a regression test (`src/domain/domain.test.ts`, `src/app.test.tsx`).

| # | Item | Status in `raceplan-app/` | Evidence |
|---|---|---|---|
| 1 | Segments lose 100 m each | Fixed | LAGONG30: 24 segments cover 33.39 of 33.39 km (was 21 segments, 31.39 km). Test checks contiguity. |
| 2 | Checkpoint in a gap breaks the simulation | Fixed | Segments are contiguous and stops are no longer skipped by a start-position check. Test places a stop at the old gap position. |
| 3 | Elevation gain undercounted | Fixed, **figure still to confirm** | Valley-tracking with a 3 m threshold: ascent 1,382 m, descent 1,380 m (was 852 m ascent). Check against the organiser's published figure and tune `ELEVATION_THRESHOLD_M` in `src/domain/track.ts` if needed. |
| 4 | FIT max HR reads the wrong field | Fixed | Session fields 16 (avg) and 17 (max). Test checks all four Padel files (avg 117-122, max 144-154, no false warning). |
| 5 | Overview "Expected finish" never shows | Fixed | Projected finish is computed before the result is built. App test checks the Overview shows "Expected finish". |
| - | Activity date used UTC | Fixed | Local calendar date (`localDateString`). |
| - | Same-day runs before noon left out of 7/28-day totals | Fixed | Local-day comparison in the Overview. |
| - | TCX read only the first lap | Fixed | All laps summed. Test uses a synthetic two-lap file. |
| - | Dead `generateStrategy` handler | Removed | Single pure `runSimulation` function. |
| - | Cutoff window limited to 24 h | **Still open** | Cutoff is still an HH:MM clock time. Multi-day ultras need a date or duration input. |

Unchanged by design: the pace baseline, terrain multipliers, fatigue and recovery coefficients and weather adjustments are the same provisional heuristics as 0.9.32. They are still unvalidated.
