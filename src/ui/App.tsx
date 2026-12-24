import { useState, type JSX } from 'react';
import { CapitalProvider, useAppStatus } from '../app';
import { BackupScreen } from './BackupScreen';
import { BudgetScreen } from './BudgetScreen';
import { ClassesScreen } from './ClassesScreen';
import { DashboardScreen } from './DashboardScreen';
import { ThemeToggle } from './ThemeToggle';
import { texts } from './texts';

type AppView = 'dashboard' | 'classes' | 'budget' | 'backup';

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
          <nav className="app-nav" aria-label={texts.navLabel}>
            <button
              type="button"
              className={`nav-btn${view === 'dashboard' ? ' nav-btn-active' : ''}`}
              aria-current={view === 'dashboard' ? 'page' : undefined}
              onClick={() => setView('dashboard')}
            >
              {texts.navDashboard}
            </button>
            <button
              type="button"
              className={`nav-btn${view === 'classes' ? ' nav-btn-active' : ''}`}
              aria-current={view === 'classes' ? 'page' : undefined}
              onClick={() => setView('classes')}
            >
              {texts.navClasses}
            </button>
            <button
              type="button"
              className={`nav-btn${view === 'budget' ? ' nav-btn-active' : ''}`}
              aria-current={view === 'budget' ? 'page' : undefined}
              onClick={() => setView('budget')}
            >
              {texts.navBudget}
            </button>
            <button
              type="button"
              className={`nav-btn${view === 'backup' ? ' nav-btn-active' : ''}`}
              aria-current={view === 'backup' ? 'page' : undefined}
              onClick={() => setView('backup')}
            >
              {texts.navBackup}
            </button>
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
      {status.state === 'ready' && view === 'budget' ? <BudgetScreen /> : null}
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
