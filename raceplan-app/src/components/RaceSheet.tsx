import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { raceSheet } from '../domain/raceSheet';
import type { SimulationResult } from '../domain/simulation';
import { startOfLocalDay } from '../domain/time';
import { useStore } from '../state/store';
import { Eyebrow } from './ui';

/** "08:25 (+1 day)" with the day shown small. */
function Eta({ value }: { value: string }) {
  const [time, ...day] = value.split(' ');
  return <span className="sheet-eta">{time}{day.length > 0 && <small> {day.join(' ')}</small>}</span>;
}

export function RaceSheet({ result, onClose }: { result: SimulationResult; onClose: () => void }) {
  const race = useStore((s) => s.race);
  const course = useStore((s) => s.course);
  const points = raceSheet(result);
  const date = startOfLocalDay(race.date)?.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const item = result.fuel.kind.toLowerCase();

  useEffect(() => {
    document.body.classList.add('sheet-open');
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => {
      document.body.classList.remove('sheet-open');
      window.removeEventListener('keydown', key);
    };
  }, [onClose]);

  return createPortal(
    <div className="sheet-overlay" role="dialog" aria-modal="true" aria-label="Race-day sheet">
      <div className="sheet-inner">
        <div className="sheet-actions no-print">
          <button className="btn secondary" type="button" onClick={onClose} autoFocus>← BACK</button>
          <button className="btn secondary" type="button" onClick={() => window.print()}>PRINT</button>
        </div>
        <div className="card">
          <Eyebrow>RACE-DAY SHEET</Eyebrow>
          <h2>{race.raceName || 'Your race'}</h2>
          <div className="muted sheet-summary">
            {[date, `${points[points.length - 1].km.toFixed(1)} km`, course ? `+${Math.round(course.gain * result.lapCount).toLocaleString()} m` : ''].filter(Boolean).join(' · ')}
          </div>
          {points.map((p, i) => (
            <div className="sheet-point" key={i}>
              <div className="sheet-line">
                <span><b>{p.label}</b> <small>km {+p.km.toFixed(1)}</small></span>
                <Eta value={p.eta} />
              </div>
              {p.cutoff && <div className={`sheet-cutoff${p.overCutoff ? ' over' : ''}`}>{p.overCutoff ? 'OVER CUTOFF ' : 'Cutoff '}{p.cutoff}</div>}
              {p.here && <div className="sheet-action">{p.here}</div>}
              {p.fuelTimes.length > 0 && <div className="sheet-action">Take {p.fuelTimes.length} {item}{p.fuelTimes.length > 1 ? 's' : ''} before {points[i + 1].label}: {p.fuelTimes.join(', ')}</div>}
            </div>
          ))}
          <div className="hint">Arrival times are estimates. Follow the organiser's cutoffs and instructions.</div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
