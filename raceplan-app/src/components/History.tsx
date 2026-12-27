import { useStore } from '../state/store';
import { Card, Eyebrow, TextField } from './ui';

const fmtDur = (v: number | null) => {
  const n = Math.max(0, Math.round(Number(v) || 0));
  return Math.floor(n / 3600) + 'h ' + String(Math.floor((n % 3600) / 60)).padStart(2, '0') + 'm';
};

interface CardInput {
  name: string;
  raceName: string;
  km: number | null;
  gain: number | null;
  time: string;
  avgHr: string;
  pace: string;
  highlight: string;
}

function cardBlob(r: CardInput): Promise<Blob | null> {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1350;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 1080, 1350);
  g.addColorStop(0, '#192735');
  g.addColorStop(0.58, '#0b1118');
  g.addColorStop(1, '#26351d');
  x.fillStyle = g;
  x.fillRect(0, 0, 1080, 1350);
  x.fillStyle = '#f3f7fb';
  x.font = '900 54px Arial';
  x.fillText('RACE', 75, 105);
  x.fillStyle = '#c8ff42';
  x.fillText('PLAN', 245, 105);
  x.font = 'bold 25px Arial';
  x.fillText('RACE RECAP  /  SAMPLE', 75, 205);
  x.fillStyle = '#f3f7fb';
  x.font = '900 72px Arial';
  x.fillText((r.name || 'TRAIL RUNNER').toUpperCase().slice(0, 20), 75, 330);
  x.fillText('FINISHER.', 75, 420);
  x.fillStyle = '#aab9c7';
  x.font = '28px Arial';
  x.fillText(`${(r.raceName || 'YOUR RACE').toUpperCase().slice(0, 40)}${r.km ? '  ·  ' + r.km.toFixed(2) + ' KM' : ''}`, 75, 485);
  const stats = [
    ['FINISH TIME', r.time || '--'],
    ['ELEVATION GAIN', r.gain !== null ? Math.round(r.gain) + ' m' : '--'],
    ['AVERAGE HEART RATE', (r.avgHr || '--') + ' bpm'],
    ['AVERAGE PACE', (r.pace || '--') + '/km'],
  ];
  stats.forEach((s, i) => {
    const xx = 75 + (i % 2) * 475;
    const yy = 565 + Math.floor(i / 2) * 190;
    x.fillStyle = '#071018';
    x.fillRect(xx, yy, 430, 145);
    x.fillStyle = '#aab9c7';
    x.font = 'bold 21px Arial';
    x.fillText(s[0], xx + 25, yy + 42);
    x.fillStyle = '#f3f7fb';
    x.font = 'bold 48px Arial';
    x.fillText(s[1], xx + 25, yy + 105);
  });
  x.fillStyle = '#f3f7fb';
  x.font = '28px Arial';
  x.fillText((r.highlight || 'Race completed.').slice(0, 58), 75, 1170);
  x.fillStyle = '#c8ff42';
  x.font = 'bold 25px Arial';
  x.fillText('RACE PLANNED WITH RACEPLAN', 75, 1265);
  x.fillStyle = '#91a1b2';
  x.font = '18px Arial';
  x.fillText('SAMPLE PREVIEW · ENTER VERIFIED RACE RESULTS', 75, 1305);
  return new Promise((res) => c.toBlob(res, 'image/png'));
}

export function History() {
  const { activities, report, setReport, profile, race, course } = useStore();
  const sorted = [...activities].sort((a, b) => String(b.activityDate || '').localeCompare(String(a.activityDate || '')));
  const blob = () =>
    cardBlob({ name: profile.runnerName, raceName: race.raceName, km: course?.distance ?? null, gain: course?.gain ?? null, time: report.time, avgHr: report.avgHr, pace: report.pace, highlight: report.highlight });
  const download = async () => {
    const b = await blob();
    if (!b) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = 'raceplan-race-report-demo.png';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const share = async () => {
    const b = await blob();
    if (!b) return;
    const f = new File([b], 'raceplan-race-report.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: 'My RACEPLAN race report' });
    else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = f.name;
      a.click();
      URL.revokeObjectURL(a.href);
      window.alert('Image downloaded. Share it from your phone gallery.');
    }
  };
  return (
    <section className="page active" id="report">
      <Card>
        <Eyebrow>TRAINING HISTORY</Eyebrow>
        <h2>Previous training sessions</h2>
        <p className="muted" style={{ fontSize: 12 }}>
          Review imported activities across sports. Running activities feed Athlete Intelligence. Other sports remain in your training record but do not calibrate running pace.
        </p>
        <div>
          {sorted.length ? (
            sorted.slice(0, 30).map((a, i) => (
              <div className="activity" key={a.fingerprint || i}>
                <div>
                  <b>{a.name || a.sportName || 'Training session'}</b>
                  <small>
                    {a.activityDate || 'Date unavailable'} · {Number(a.distance || 0).toFixed(1)} km · {fmtDur(a.duration)}
                    {a.gain > 0 ? ` · +${Math.round(a.gain)} m` : ''}
                    {a.avgHr ? ` · ${Math.round(a.avgHr)} bpm avg HR` : ''}
                  </small>
                </div>
                <span className="pill">{a.sportName || a.sessionCategory || a.type}</span>
              </div>
            ))
          ) : (
            <div className="muted">No training activities imported yet.</div>
          )}
        </div>
      </Card>

      <Card className="no-print">
        <Eyebrow>STAGE 04 · REVIEW &amp; SHARE</Eyebrow>
        <h2>Race report generator</h2>
        <p className="muted" style={{ fontSize: 12 }}>
          This is a sample report using demonstration performance data. Replace the fields with an actual completed activity when activity import is connected to the report workflow.
        </p>
        <div className="row">
          <TextField label="Finish time" value={report.time} onChange={(e) => setReport({ time: e.target.value })} />
          <TextField label="Average heart rate (bpm)" type="number" value={report.avgHr} onChange={(e) => setReport({ avgHr: e.target.value })} />
        </div>
        <div className="row">
          <TextField label="Maximum heart rate (bpm)" type="number" value={report.maxHr} onChange={(e) => setReport({ maxHr: e.target.value })} />
          <TextField label="Average pace (min/km)" value={report.pace} onChange={(e) => setReport({ pace: e.target.value })} />
        </div>
        <TextField label="Race highlight" value={report.highlight} onChange={(e) => setReport({ highlight: e.target.value })} />
        <div className="btnline">
          <button className="btn secondary" type="button" onClick={() => void download()}>DOWNLOAD SOCIAL IMAGE</button>
          <button className="btn secondary" type="button" onClick={() => void share()}>SHARE</button>
          <button className="btn secondary" type="button" onClick={() => window.print()}>PRINT / SAVE PDF</button>
        </div>
      </Card>

      <div className="report">
        <div className="reporthead">
          <div className="brand">RACE<span>PLAN</span></div>
          <span className="pill orange">SAMPLE PREVIEW</span>
        </div>
        <div className="eyebrow" style={{ marginTop: 22 }}>{(race.raceName || 'YOUR RACE').toUpperCase()}</div>
        <div className="reporttitle">
          {(profile.runnerName || 'TRAIL RUNNER').toUpperCase().replace(/[<>&"]/g, '').slice(0, 32)}
          <br />
          FINISHER.
        </div>
        <div className="muted" style={{ fontSize: 11 }}>COURSE DISTANCE · {course ? course.distance.toFixed(2) + ' KM' : '--'}</div>
        <div className="reportgrid">
          <div className="reportstat"><strong>{report.time || '--'}</strong><span>FINISH TIME</span></div>
          <div className="reportstat"><strong>{course ? Math.round(course.gain).toLocaleString() + ' m' : '--'}</strong><span>EST. ELEVATION GAIN</span></div>
          <div className="reportstat"><strong>{(report.avgHr || '--') + ' bpm'}</strong><span>AVERAGE HEART RATE</span></div>
          <div className="reportstat"><strong>{(report.pace || '--') + '/km'}</strong><span>AVERAGE PACE</span></div>
        </div>
        <div style={{ fontSize: 12, marginTop: 10 }}>{report.highlight || 'Add verified race results to create your report.'}</div>
        <div className="footbrand">RACE PLANNED WITH RACEPLAN</div>
        <div className="hint" style={{ marginTop: 5 }}>SAMPLE PREVIEW · ENTER VERIFIED RACE RESULTS</div>
      </div>
    </section>
  );
}
