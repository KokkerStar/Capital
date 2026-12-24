import { useState, type JSX } from 'react';
import { CapitalProvider, useAppStatus } from '../app';
import { BackupScreen } from './BackupScreen';
import { BudgetScreen } from './BudgetScreen';
import { ClassesScreen } from './ClassesScreen';
import { DashboardScreen } from './DashboardScreen';
import { IconButton } from './IconButton';
import { ThemeToggle } from './ThemeToggle';
import { texts } from './texts';

type AppView = 'dashboard' | 'classes' | 'budget' | 'backup';

/** Na wąskim ekranie widać tylko `short` (D27); nazwa dostępna jest zawsze pełna. */
const NAV_ITEMS: readonly { view: AppView; short: string; rest: string }[] = [
  { view: 'dashboard', short: texts.navDashboard, rest: '' },
  { view: 'classes', ...splitLabel(texts.navClasses) },
  { view: 'budget', short: texts.navBudget, rest: '' },
];

function splitLabel(label: string): { short: string; rest: string } {
  const space = label.indexOf(' ');
  return { short: label.slice(0, space), rest: label.slice(space) };
}

function AppContent(): JSX.Element {
  const status = useAppStatus();
  const [view, setView] = useState<AppView>('dashboard');

  const isOutdated = status.state === 'error' && status.reason === 'outdated';

  return (
    <main className="app">
      <header className="app-header">
        <div className="app-brand">
          <img className="app-logo" src={`${import.meta.env.BASE_URL}logo.svg`} alt="" />
          <h1>{texts.appTitle}</h1>
        </div>
        <ThemeToggle />
        {!isOutdated ? (
          <IconButton
            icon="gear"
            label={texts.navBackup}
            title={texts.navBackup}
            aria-current={view === 'backup' ? 'page' : undefined}
            onClick={() => setView('backup')}
          />
        ) : null}
        {!isOutdated ? (
          <nav className="app-nav" aria-label={texts.navLabel}>
            {NAV_ITEMS.map((item) => (
              <button
                key={item.view}
                type="button"
                className={`nav-btn${view === item.view ? ' nav-btn-active' : ''}`}
                aria-label={item.short + item.rest}
                aria-current={view === item.view ? 'page' : undefined}
                onClick={() => setView(item.view)}
              >
                {item.short}
                {item.rest ? <span className="nav-label-rest">{item.rest}</span> : null}
              </button>
            ))}
          </nav>
        ) : null}
      </header>
      {status.state === 'loading' ? (
        <p className="status-message" role="status">
          {texts.loading}
        </p>
      ) : null}
      {status.state === 'error' ? (
        <p className="status-message status-error" role="alert">
          {status.reason === 'storageUnavailable'
            ? texts.storageUnavailable
            : status.reason === 'outdated'
              ? texts.outdatedError
              : texts.unknownError}
        </p>
      ) : null}
      {status.state === 'ready' && view === 'dashboard' ? (
        <DashboardScreen onGoToClasses={() => setView('classes')} />
      ) : null}
      {status.state === 'ready' && view === 'classes' ? (
        <section aria-labelledby="classes-screen-title">
          <h2 id="classes-screen-title" className="screen-title">
            {texts.classesSectionTitle}
          </h2>
          <ClassesScreen />
        </section>
      ) : null}
      {status.state === 'ready' && view === 'budget' ? (
        <BudgetScreen onGoToClasses={() => setView('classes')} />
      ) : null}
      {status.state === 'ready' && view === 'backup' ? <BackupScreen /> : null}
    </main>
  );
}

export function App({ dbName }: { dbName?: string } = {}): JSX.Element {
  return (
    <CapitalProvider dbName={dbName}>
      <AppContent />
    </CapitalProvider>
  );
}
