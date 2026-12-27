import { Fragment, useEffect } from 'react';
import { useStore, type PageId } from './state/store';
import { Overview } from './components/Overview';
import { Athlete } from './components/Athlete';
import { Course } from './components/Course';
import { Strategy } from './components/Strategy';
import { History } from './components/History';
import { Settings } from './components/Settings';
import { RaceSwitcher } from './components/RaceSwitcher';
import { SignIn } from './components/SignIn';
import { accountsAvailable } from './storage/account';

const NAV: { id: PageId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'athlete', label: 'Athlete' },
  { id: 'course', label: 'Course' },
  { id: 'strategy', label: 'Race Strategy' },
  { id: 'report', label: 'History' },
];

export function App() {
  const { page, setPage, theme, init, raceId, signedIn } = useStore();

  useEffect(() => {
    void init();
  }, [init]);
  useEffect(() => {
    document.body.setAttribute('data-theme', theme);
  }, [theme]);

  if (accountsAvailable && !signedIn) return <SignIn checking={signedIn === null} />;

  return (
    <>
      <div className="shell">
        <header className="top">
          <div className="brand">
            RACE<span>PLAN</span>
          </div>
          <div className="top-actions">
            <div className="tag">
              ENDURANCE RACE INTELLIGENCE
              <br />
              TRAIL &amp; ULTRA EDITION
            </div>
            <button className="settings-trigger" type="button" onClick={() => setPage('settings')} aria-label="Open settings" title="Settings">
              ⚙
            </button>
          </div>
        </header>
        <nav className="nav no-print" aria-label="Main navigation">
          {NAV.map((n) => (
            <button key={n.id} className={page === n.id ? 'active' : ''} onClick={() => setPage(n.id)}>
              {n.label}
            </button>
          ))}
        </nav>
        <RaceSwitcher />
        {/* Keyed by race, so half-typed forms and chosen files do not carry across races. */}
        <Fragment key={raceId}>
          {page === 'overview' && <Overview />}
          {page === 'athlete' && <Athlete />}
          {page === 'course' && <Course />}
          {page === 'strategy' && <Strategy />}
          {page === 'report' && <History />}
          {page === 'settings' && <Settings />}
        </Fragment>
        <div className="footer">RACEPLAN prototype · No live wearable connection · Mock data is labelled</div>
      </div>
      <footer className="app-footer no-print" aria-label="RACEPLAN version information">
        <div className="footer-brand">RACEPLAN</div>
        <div className="footer-tagline">PLAN SMART. RACE STRONG.</div>
        <div className="footer-version">Component rebuild · based on prototype 0.9.32</div>
      </footer>
    </>
  );
}
