import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { useStore } from './state/store';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const FIX = join(__dirname, 'domain', '__fixtures__');
const HAS = existsSync(join(FIX, 'LAGONG30_course.gpx')); // local test files are not committed
const fileOf = (name: string, type = 'application/octet-stream') => new File([readFileSync(join(FIX, name))], name, { type });

let root: Root;
let host: HTMLElement;
beforeEach(async () => {
  localStorage.clear();
  useStore.setState(useStore.getInitialState(), true);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<App />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

const go = async (page: Parameters<ReturnType<typeof useStore.getState>['setPage']>[0]) => act(async () => useStore.getState().setPage(page));

describe('RACEPLAN app smoke test', () => {
  it('renders every page without crashing', async () => {
    for (const p of ['overview', 'athlete', 'course', 'strategy', 'report', 'settings'] as const) {
      await go(p);
      expect(host.querySelector('section.page.active')).not.toBeNull();
    }
  });

  it.skipIf(!HAS)('imports FIT/TCX activities, de-duplicates and assesses the athlete', async () => {
    await go('athlete');
    const run = async (names: string[]) => act(async () => useStore.getState().importFiles(names.map((n) => fileOf(n))));
    await run(['A01_activity_1_easy_endurance.tcx', 'A01_activity_2_long_endurance.tcx', 'A01_activity_3_hill_repeats.tcx', 'Padel_2026-10-21T21_00_05.fit']);
    expect(useStore.getState().activities.length).toBe(4);
    expect(host.textContent).toContain('running assessment');
    await run(['A01_activity_1_easy_endurance.tcx']);
    expect(useStore.getState().activities.length).toBe(4);
    expect(useStore.getState().importStatus).toContain('duplicate');
    // history survives a reload through browser storage
    const saved = JSON.parse(localStorage.getItem('raceplan_activity_history_v094') || '{}');
    expect(saved.activities.length).toBe(4);
  });

  it.skipIf(!HAS)('loads the GPX, builds segments and generates the strategy and Overview finish', async () => {
    const gpx = fileOf('LAGONG30_course.gpx', 'application/gpx+xml');
    await act(async () => useStore.getState().loadCourse(gpx));
    await act(async () => useStore.getState().setRace({ raceName: 'Trail Des Gombak', date: '2026-12-25', start: '06:00', cutoff: '18:00' }));
    await go('course');
    expect(host.textContent).toContain('33.39');
    expect(host.querySelectorAll('.segment').length).toBeGreaterThan(5);
    await act(async () => { useStore.getState().addStop({ km: 10, type: 'Water / aid station', minutes: 5, source: 'x', notes: '' }); });
    expect(host.textContent).toContain('Water / aid station');
    await go('strategy');
    expect(host.textContent).toContain('ESTIMATED ELAPSED TIME');
    expect(host.textContent).toContain('PROJECTED FINISH DATE');
    await go('overview');
    expect(host.textContent).toContain('Expected finish');
    expect(host.textContent).toContain('Trail Des Gombak');
  });

  it.skipIf(!HAS)('rejects a checkpoint beyond the course and persists theme', async () => {
    await act(async () => useStore.getState().loadCourse(fileOf('LAGONG30_course.gpx')));
    expect(useStore.getState().addStop({ km: 99, type: 'x', minutes: 1, source: 'x', notes: '' })).toMatch(/within the master GPX/);
    await act(async () => useStore.getState().setTheme('field'));
    expect(document.body.getAttribute('data-theme')).toBe('field');
    expect(localStorage.getItem('raceplan_theme')).toBe('field');
  });
});

describe('athlete data ownership gate', () => {
  it.skipIf(!HAS)('holds the strategy until imported running activities are confirmed, then shows a calibrated estimate', async () => {
    await act(async () => useStore.getState().importFiles(['A01_activity_1_easy_endurance.tcx', 'A01_activity_2_long_endurance.tcx', 'A01_activity_3_hill_repeats.tcx'].map((n) => fileOf(n))));
    await act(async () => useStore.getState().loadCourse(fileOf('LAGONG30_course.gpx')));
    await act(async () => useStore.getState().setRace({ date: '2026-12-25', start: '06:00' }));
    await go('strategy');
    expect(host.textContent).not.toContain('ESTIMATED ELAPSED TIME');
    expect(host.textContent).toContain('belong to the athlete being planned');
    await act(async () => useStore.getState().setOwnership(true));
    expect(host.textContent).toContain('ESTIMATED ELAPSED TIME');
    expect(host.textContent).toMatch(/Athlete pace reference|Early athlete pace reference/);
  });
});
