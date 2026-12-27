import { useState } from 'react';
import { fmtHM, raceClockAt } from '../domain/time';
import type { SimRow, SimulationResult } from '../domain/simulation';
import { useStore } from '../state/store';
import { useStrategy } from '../state/selectors';
import { RaceSheet } from './RaceSheet';
import { Card, Eyebrow, Metric, Notice, SelectField, TextField } from './ui';

const fmtRecoveryDelta = (mins: number) => {
  const seconds = Math.round(Math.abs(mins) * 60);
  return `${seconds} sec (${Math.abs(mins).toFixed(2)} min) ${mins >= 0 ? 'saved' : 'added'}`;
};
const fmtClock = (result: SimulationResult, mins: number) => raceClockAt(result.raceStartClock, mins) ?? '--';

function FuelCue({ r, result }: { r: SimRow; result: SimulationResult }) {
  if (!r.fuelDueMinutes.length) return null;
  const f = result.fuel;
  return (
    <small className="segment-fuel-cue">
      <b>TAKE 1 {f.kind}</b> · {f.name} · {r.fuelDueMinutes.length > 1 ? `${r.fuelDueMinutes.length} reminders: ` : ''}
      {r.fuelDueMinutes.map((t) => fmtHM(t) + ' elapsed').join(', ')}
    </small>
  );
}

function SegmentRowView({ r, result }: { r: SimRow; result: SimulationResult }) {
  const cutoffCue =
    r.cutoffBufferMinutes === null
      ? 'Cutoff not entered.'
      : r.cutoffBufferMinutes >= 0
        ? `Cutoff buffer at this point: ${fmtHM(r.cutoffBufferMinutes)}.`
        : `Projected ${fmtHM(-r.cutoffBufferMinutes)} beyond cutoff at this point.`;
  const w = r.weather;
  const n = (v: number | null, d: number, s: string, miss: string) => (v !== null && Number.isFinite(v) ? v.toFixed(d) + s : miss);
  return (
    <div className="segment">
      <div className="segkm">
        {r.start.toFixed(1)}–{r.end.toFixed(1)}
        <small style={{ display: 'block', color: 'var(--muted)' }}>KM</small>
      </div>
      <div className="segdetail">
        <b>{r.label}</b>
        <div className="execution-guidance">
          <div className="execution-action">{r.action}</div>
          <small>{r.effortCue}</small>
          <FuelCue r={r} result={result} />
        </div>
        <small>
          {r.grade.toFixed(1)}% average gradient · +{Math.round(r.gain)}m / −{Math.round(r.loss)}m
        </small>
        <small>
          Estimated moving time {fmtHM(r.minutes)} · cumulative elapsed {fmtHM(r.elapsed)}
          {r.eta ? ` · projected arrival ${r.eta}` : ''}
          {r.departureEta ? ` · projected departure ${r.departureEta}` : ''}
        </small>
        <small>{cutoffCue}</small>
        <small>
          Fatigue progression: {r.fatigueAtStartPct.toFixed(2)}% at segment start, {r.fatigueAfterStopsPct.toFixed(2)}% after segment/checkpoint.
        </small>
        <small>
          Experimental fatigue adjustment: {r.fatiguePct.toFixed(2)}% with recovery, versus {r.controlFatiguePct.toFixed(2)}% without recovery.
        </small>
        {result.recoveryEvents > 0 ? <small>Recovery comparison for this segment: {fmtRecoveryDelta(r.recoverySavedMinutes)}</small> : null}
        {r.splitForCheckpoint ? <small>Segment split at planned checkpoint to apply recovery at the correct course position.</small> : null}
        {w ? (
          <small>
            Forecast {w.time.replace('T', ' ')} · {n(w.temp, 1, '°C', 'temperature unavailable')} · {n(w.humidity, 0, '% humidity', 'humidity unavailable')} ·{' '}
            {n(w.rain, 0, '% rain probability', 'rain probability unavailable')} · {n(w.wind, 1, ' km/h wind', 'wind unavailable')}
          </small>
        ) : (
          <small>No route-hour forecast matched this segment. Weather adjustments are not applied.</small>
        )}
        {r.weatherLabels.length ? <small>Weather adjustment: {r.weatherLabels.join(', ')}</small> : null}
        {r.stops.map((st, i) => (
          <div className="execution-mini" key={i}>
            <b>CHECKPOINT · KM {st.km.toFixed(1)}</b>
            <small>
              {st.type} · {st.minutes} min planned · arrival {fmtClock(result, st.elapsedAtArrival)} · departure {fmtClock(result, st.elapsedAfterStop)}
            </small>
          </div>
        ))}
      </div>
      <div className="segstats">
        <b>{fmtHM(r.minutes)}</b>
        <small className="muted">segment time</small>
      </div>
    </div>
  );
}

function Summary({ result }: { result: SimulationResult }) {
  const bufferText =
    result.cutoffBufferMinutes === null
      ? '—'
      : result.cutoffBufferMinutes >= 0
        ? fmtHM(result.cutoffBufferMinutes) + ' buffer'
        : fmtHM(-result.cutoffBufferMinutes) + ' over cutoff';
  const formatLabel = result.format === 'point' ? 'Point-to-point' : result.format === 'loop' ? 'Repeated loop' : 'Timed loop';
  const netAdded = result.stopMinutes - Math.max(0, result.recoveryMinutesSaved);
  const cell = { padding: 6, borderBottom: '1px solid #405064' } as const;
  const right = { ...cell, textAlign: 'right' } as const;
  return (
    <div className="race-time-summary">
      <div className="race-time-heading">RACE TIME SUMMARY · PRELIMINARY ESTIMATE</div>
      {result.format !== 'point' ? (
        <>
          <div className="race-time-meta">
            <div><span>RACE FORMAT</span><b>{formatLabel}</b></div>
            <div><span>LOOPS SIMULATED</span><b>{result.lapCount}</b></div>
            <div><span>MASTER LOOP</span><b>{result.loopDistance.toFixed(2)} km</b></div>
          </div>
          <div className="notice" style={{ marginTop: 8 }}>
            {result.format === 'timed'
              ? "Timed-loop preview: maximum one loop start per event hour, capped by the entered event duration. Check each estimated lap against the organiser's loop deadline."
              : 'Repeated-loop simulation: the master GPX, elevation profile and entered checkpoint pattern are repeated for each lap.'}{' '}
            Estimated average lap time: {fmtHM(result.loopDuration as number)}.
          </div>
        </>
      ) : null}
      <div className="race-time-grid">
        <div className="race-time-stat">
          <div className="race-time-label">MOVING TIME</div>
          <div className="race-time-value">{fmtHM(result.movingMinutes)}</div>
          <div className="race-time-sub">Time on the course</div>
        </div>
        <div className="race-time-stat elapsed">
          <div className="race-time-label">ESTIMATED ELAPSED TIME</div>
          <div className="race-time-value">{fmtHM(result.elapsedMinutes)}</div>
          <div className="race-time-sub">Moving time plus planned stops</div>
        </div>
      </div>
      <div className="race-time-meta">
        <div><span>PLANNED STOP TIME</span><b>{fmtHM(result.stopMinutes)}</b></div>
        <div><span>RACE CUTOFF</span><b>{result.cutoffRaw ? result.cutoffRaw : 'Not entered'}</b></div>
        <div><span>CUTOFF BUFFER</span><b>{bufferText}</b></div>
      </div>
      {result.projectedFinishClock ? (
        <div className="race-finish-clock">
          <span>PROJECTED FINISH DATE &amp; TIME</span>
          <b>{result.projectedFinishLabel || result.projectedFinishClock}</b>
        </div>
      ) : null}
      <details>
        <summary>View simulation evidence and assumptions</summary>
        <div className="race-time-detail">
          <b>Athlete calibration:</b> {result.calibration.text}
          <br />
          <b>Fatigue model:</b> Experimental cumulative-load and checkpoint-recovery model (maximum 18% slowdown in this test build).
          <br />
          <b>Checkpoint recovery:</b> {result.recoveryEvents} events · {result.recoveryLoadReductionPct.toFixed(1)}% experimental model-load reduction.
          <br />
          <b>Estimated downstream time saved:</b> {Math.round(Math.max(0, result.recoveryMinutesSaved) * 60)} sec ({Math.max(0, result.recoveryMinutesSaved).toFixed(2)} min).{' '}
          <b>Net elapsed-time effect after entered stops:</b> {netAdded.toFixed(2)} min added.
          <br />
          <b>HR recovery evidence:</b> pending race activity synchronisation or post-race import. HR observations are descriptive and do not add recovery credit yet.
          <br />
          <b>Experimental weather impact:</b> {result.weatherAddedMinutes >= 0 ? '+' : '−'}
          {fmtHM(Math.abs(result.weatherAddedMinutes))}
          <br />
          <b>Scenario:</b> {result.ambition}. {result.weatherNote}
          {result.targetDiff !== null ? (
            <>
              <br />
              <b>Difference from target:</b> {result.targetDiff >= 0 ? '+' : '-'}
              {fmtHM(Math.abs(result.targetDiff))}
            </>
          ) : null}
          {result.weatherWarnings.length ? (
            <>
              <br />
              <b>Weather safety flags:</b> {result.weatherWarnings.join(' ')}
            </>
          ) : null}
          {result.paceEvidence.length ? (
            <details>
              <summary>Running pace evidence</summary>
              {result.paceEvidence.map((x, i) => (
                <div key={i}>{x}</div>
              ))}
            </details>
          ) : null}
          <details>
            <summary>Checkpoint fatigue and recovery audit</summary>
            <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
              {result.checkpointAudit.length ? (
                result.checkpointAudit.map((c, i) => (
                  <section key={i} style={{ border: '1px solid #34495b', borderRadius: 12, padding: 12, background: 'rgba(8,20,30,.42)' }}>
                    <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 10 }}>
                      KM {c.km.toFixed(1)} · {c.type}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      {[
                        ['FATIGUE BEFORE STOP', c.beforePct.toFixed(2) + '%'],
                        ['RECOVERY CREDIT', '−' + c.reductionPct.toFixed(2) + '%'],
                        ['FATIGUE AFTER STOP', c.afterPct.toFixed(2) + '%'],
                        ['NEXT SEGMENT START', c.nextSegmentStartPct.toFixed(2) + '%'],
                      ].map(([k, v]) => (
                        <div key={k} style={{ padding: 9, borderRadius: 8, background: '#0b1721' }}>
                          <small style={{ color: '#aab8c6' }}>{k}</small>
                          <div style={{ fontSize: 20, fontWeight: 800 }}>{v}</div>
                        </div>
                      ))}
                    </div>
                    <div style={{ marginTop: 9, fontSize: 12, color: '#aab8c6' }}>
                      Stop duration: <b>{c.minutes} min</b>
                    </div>
                    <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid #34495b', fontSize: 12, color: '#aab8c6' }}>
                      <b>Actual course work (unchanged by a stationary stop)</b>
                      <br />
                      Actual moving time: {c.loadAfter.actualMovingMinutes.toFixed(1)} min · ascent {c.loadAfter.actualAscentMetres.toFixed(0)} m · descent{' '}
                      {c.loadAfter.actualDescentMetres.toFixed(0)} m
                      <br />
                      <b>Effective fatigue-load proxies (experimental)</b>
                      <br />
                      Time-load {c.loadAfter.effectiveTimeLoadMinutes.toFixed(1)} min (before stop {c.loadBefore.effectiveTimeLoadMinutes.toFixed(1)}) · climb-load{' '}
                      {c.loadAfter.effectiveAscentLoadMetres.toFixed(0)} m (before {c.loadBefore.effectiveAscentLoadMetres.toFixed(0)}) · descent-load{' '}
                      {c.loadAfter.effectiveDescentLoadMetres.toFixed(0)} m (before {c.loadBefore.effectiveDescentLoadMetres.toFixed(0)})
                    </div>
                  </section>
                ))
              ) : (
                <div className="muted">No planned checkpoint stops in this scenario.</div>
              )}
            </div>
            <p style={{ fontSize: 12, color: '#aab8c6' }}>Values are experimental model indicators, not measured physiological fatigue.</p>
          </details>
          <details>
            <summary>Fatigue progression across the course</summary>
            <div style={{ overflowX: 'auto', marginTop: 8 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr>
                    <th style={{ ...cell, textAlign: 'left' }}>Course</th>
                    <th style={right}>Start</th>
                    <th style={right}>Before stop</th>
                    <th style={right}>After stop</th>
                    <th style={right}>Saved</th>
                  </tr>
                </thead>
                <tbody>
                  {result.fatigueProgression.map((p, i) => (
                    <tr key={i}>
                      <td style={cell}>{p.start.toFixed(1)}–{p.end.toFixed(1)} km</td>
                      <td style={right}>{p.startPct.toFixed(2)}%</td>
                      <td style={right}>{p.preStopPct.toFixed(2)}%</td>
                      <td style={right}>{p.postStopPct.toFixed(2)}%</td>
                      <td style={right}>{Math.round(p.saved)}s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <details>
            <summary>Fatigue and recovery assumptions</summary>
            Recovery break: 1% reduction in current accumulated model load per 10 minutes. Power nap: 2% per 10 minutes. Maximum 20% reduction per stop. Ordinary aid, food and
            foot-care stops receive no recovery credit. These are software-test assumptions, not validated physiological effects.
          </details>
          <br />
          <b>Limitations:</b> Observed flat-ground pace is not proof of trail or ultra ability. Terrain multipliers are provisional. Fatigue, recovery and route-hour weather
          adjustments are experimental and not validated. Not a finish-time guarantee.
        </div>
      </details>
    </div>
  );
}

export function Strategy() {
  const { strategy, setStrategy, race, ownershipConfirmed, setOwnership } = useStore();
  const state = useStrategy();
  const [sheet, setSheet] = useState(false);
  const print = () => {
    document.body.classList.add('print-strategy');
    window.print();
    setTimeout(() => document.body.classList.remove('print-strategy'), 1000);
  };
  const result = state.kind === 'ready' ? state.result : null;
  const first = result?.rows[0];
  const carb = Number(strategy.carb) || 40;
  return (
    <section className="page active" id="strategy">
      <Card>
        <Eyebrow>STAGE 02 → 03 · YOUR RACE EXECUTION</Eyebrow>
        <h2>Build your race strategy</h2>
        <div className="row">
          <SelectField label="Race ambition" value={strategy.ambition} onChange={(e) => setStrategy({ ambition: e.target.value as typeof strategy.ambition })}>
            <option value="complete">Complete within cutoff</option>
            <option value="time">Target finish time</option>
            <option value="competitive">Competitive effort</option>
          </SelectField>
          <TextField label="Target finish time (HH:MM), optional" placeholder="Leave blank if no target" value={strategy.targetTime} onChange={(e) => setStrategy({ targetTime: e.target.value })} />
        </div>
        <div className="row">
          <SelectField label="Carbohydrate target (g/hour)" value={strategy.carb} onChange={(e) => setStrategy({ carb: e.target.value })}>
            {[30, 40, 50, 60, 70, 80].map((n) => (
              <option key={n} value={n}>{n} g/h</option>
            ))}
          </SelectField>
          <SelectField label="Planned HR basis" value={strategy.hrBasis} onChange={(e) => setStrategy({ hrBasis: e.target.value })}>
            <option value="auto">Automatic from Athlete profile</option>
            <option value="lthr">Lactate threshold HR</option>
            <option value="max">Measured maximum HR</option>
            <option value="mock">Demonstration values only</option>
          </SelectField>
        </div>
        <Card style={{ margin: '12px 0', background: 'rgba(8,20,30,.42)' }}>
          <Eyebrow>SHARED RACE EVENT DETAILS</Eyebrow>
          <div className="metrics">
            <Metric value={race.date || 'Not set'} label="RACE DATE" />
            <Metric value={race.start || 'Not set'} label="START TIME" />
            <Metric value={race.cutoff || 'Not set'} label="RACE CUTOFF" />
          </div>
          <div className="hint">Automatically populated from Course Plan → Race Event Settings. Edit event timing there; no duplicate entry is required.</div>
        </Card>
        <div className="field" style={{ margin: '12px 0' }}>
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <input type="checkbox" style={{ width: 'auto', marginTop: 3 }} checked={ownershipConfirmed} onChange={(e) => setOwnership(e.target.checked)} />
            <span>I confirm the imported running activities belong to the athlete whose race is being planned.</span>
          </label>
          <div className="hint">Confirm only when the imported running activities belong to the athlete being assessed.</div>
        </div>
        <div className="hint" role="status">
          {state.kind === 'ready'
            ? 'Race strategy updated automatically. Review your segment plan below.'
            : state.kind === 'error'
              ? 'Race simulation could not run. See the message below.'
              : state.message}
        </div>
        <div className="btnline">
          <button className="btn" type="button" disabled={!result} onClick={() => setSheet(true)}>RACE-DAY SHEET</button>
          <button className="btn secondary" type="button" onClick={print}>PRINT RACE PLAN</button>
        </div>
        <Notice>
          Heart-rate values shown without measured athlete thresholds are illustrative mock values. The prototype does not infer your true training zones from age alone.
          Fuelling targets are planning inputs and must be practised in training.
        </Notice>
      </Card>

      {sheet && result ? <RaceSheet result={result} onClose={() => setSheet(false)} /> : null}

      <Card>
        <h2>Segment execution plan</h2>
        {state.kind === 'error' ? (
          <div className="notice" style={{ borderColor: '#ff9955' }}>
            <b>Race simulation could not run.</b>
            <br />
            {state.message}
          </div>
        ) : null}
        {state.kind === 'waiting' ? <div className="muted">{state.message}</div> : null}
        {result ? (
          <>
            <Summary result={result} />
            {result.rows.map((r, i) => (
              <SegmentRowView key={i} r={r} result={result} />
            ))}
          </>
        ) : null}
      </Card>

      <Card>
        <h2>Suunto race-day preview</h2>
        <p className="muted" style={{ fontSize: 12 }}>
          A visual prototype of the information RACEPLAN intends to send to a compatible Suunto experience. This is not connected to a watch.
        </p>
        <div className="watch-preview">
          <div className="eyebrow">RACEPLAN · NEXT SEGMENT</div>
          {first && result ? (
            <>
              <div className="watch-km">{first.start.toFixed(1)}–{first.end.toFixed(1)} km</div>
              <div className="watch-line">
                <b>{first.label}</b>
                <br />
                Manage effort according to terrain. Estimated segment time {fmtHM(first.minutes)}
                {first.fuelDueMinutes.length ? (
                  <>
                    <br />
                    TAKE 1 {result.fuel.kind} · {result.fuel.name} · {first.fuelDueMinutes.map((t) => fmtHM(t) + ' elapsed').join(', ')}
                  </>
                ) : null}
              </div>
              <div className="watch-stats">
                <span>EFFORT<br /><b>Provisional</b></span>
                <span>HR<br /><b>Not set</b></span>
                <span>FUEL<br /><b>{carb} g/h</b></span>
              </div>
            </>
          ) : (
            <>
              <div className="watch-km">Awaiting race plan</div>
              <div className="watch-line">Your race strategy will appear here once the course and schedule are set.</div>
              <div className="watch-stats">
                <span>EFFORT<br /><b>--</b></span>
                <span>HR<br /><b>--</b></span>
                <span>FUEL<br /><b>--</b></span>
              </div>
            </>
          )}
        </div>
        <div className="hint" style={{ marginTop: 8 }}>
          SuuntoPlus Guide and Sports App integration are not active in this prototype. Watch access depends on Suunto partner approval and technical validation.
        </div>
      </Card>

      <Card>
        <h2>Race-day fuelling schedule</h2>
        <p className="muted" style={{ fontSize: 12 }}>
          Your saved fuel product is used to create practical whole-serving reminders against your hourly carbohydrate target.
        </p>
        <div className="muted" style={{ fontSize: 12 }}>
          {result && result.fuel.name && result.fuel.packCarbs > 0 ? (
            <>
              <p><b>{result.fuel.name}</b> · {result.fuel.packCarbs} g carbohydrate per pack.</p>
              <p>
                Race reminders: take 1 complete {result.fuel.kind.toLowerCase()} approximately every {fmtHM(result.fuel.intervalMinutes as number)}, based on your {carb} g/hour target.
              </p>
            </>
          ) : result ? (
            <p>Add your preferred gel or bar and its carbohydrate per pack in Athlete Profile. RACEPLAN will then show simple pack reminders in the race plan.</p>
          ) : (
            <p>Your fuel reminders will appear here after Race Strategy is generated.</p>
          )}
        </div>
      </Card>
    </section>
  );
}
