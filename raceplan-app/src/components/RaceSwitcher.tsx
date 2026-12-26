import { useEffect, useState } from 'react';
import { useStore } from '../state/store';
import type { RaceRecord } from '../storage/workspace';

const dayOf = (date: string) => (date ? new Date(date + 'T00:00:00') : null);
const format = (date: string, options: Intl.DateTimeFormatOptions) => dayOf(date)?.toLocaleDateString('en-GB', options) ?? '';

function daysAway(date: string): number | null {
  const day = dayOf(date);
  if (!day) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((day.getTime() - today.getTime()) / 86_400_000);
}

function summary({ race, course }: RaceRecord): string {
  const days = daysAway(race.date);
  const km = course?.distance ?? (Number(race.raceDistance) || 0);
  return [
    race.date ? format(race.date, { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date',
    km ? `${km.toFixed(1)} km` : '',
    days === null ? '' : days < 0 ? 'finished' : days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`,
  ].filter(Boolean).join(' · ');
}

/** Upcoming races soonest first, then undated, then finished (most recent first). */
function order(a: RaceRecord, b: RaceRecord): number {
  const rank = (r: RaceRecord) => { const d = daysAway(r.race.date); return d === null ? 1 : d < 0 ? 2 : 0; };
  return rank(a) - rank(b) || (rank(a) === 2 ? b.race.date.localeCompare(a.race.date) : a.race.date.localeCompare(b.race.date));
}

export function RaceSwitcher() {
  const s = useStore();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const current: RaceRecord = { id: s.raceId, race: s.race, strategy: s.strategy, report: s.report, lat: s.lat, lon: s.lon, course: s.course, courseFile: s.courseFile, stops: s.stops, features: s.features, forecast: s.forecast };
  const name = (r: RaceRecord) => r.race.raceName.trim() || 'Untitled race';
  const close = () => { setOpen(false); setMenu(null); };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="no-print">
      <button className="btn secondary race-bar" type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <span>{name(current)}{s.race.date ? ' · ' + format(s.race.date, { day: 'numeric', month: 'short' }) : ''}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <>
          <div className="race-shade" onClick={close} />
          <div className="card race-sheet" role="dialog" aria-modal="true" aria-label="Switch race">
            <div className="eyebrow">SWITCH RACE</div>
            {[current, ...s.otherRaces].sort(order).map((r) => (
              <div key={r.id}>
                <div className={'race-row' + (r.id === s.raceId ? ' current' : '')}>
                  <div className="race-row-text"><b>{name(r)}</b><div className="hint">{summary(r)}</div></div>
                  {r.id === s.raceId
                    ? <span className="pill">Planning</span>
                    : <button className="btn secondary" type="button" onClick={() => { s.openRace(r.id); close(); }}>OPEN</button>}
                  <button className="race-more" type="button" aria-label={`More options for ${name(r)}`} aria-expanded={menu === r.id} onClick={() => setMenu(menu === r.id ? null : r.id)}>⋮</button>
                </div>
                {menu === r.id && (
                  <button className="btn secondary race-delete" type="button" onClick={() => {
                    if (!window.confirm(`Delete ${name(r)}? Its course, checkpoints and plan are removed. This cannot be undone.`)) return;
                    s.deleteRace(r.id);
                    setMenu(null);
                  }}>DELETE RACE</button>
                )}
              </div>
            ))}
            <button className="btn race-new" type="button" onClick={() => { s.newRace(); close(); }}>+ NEW RACE</button>
          </div>
        </>
      )}
    </div>
  );
}
