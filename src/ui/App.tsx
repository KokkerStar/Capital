import type { JSX } from 'react';
import { CapitalProvider, useAppStatus } from '../app';
import { ClassesScreen } from './ClassesScreen';
import { texts } from './texts';

function AppContent(): JSX.Element {
  const status = useAppStatus();

  return (
    <main className="app">
      <header className="app-header">
        <h1>{texts.appTitle}</h1>
      </header>
      {status.state === 'loading' ? (
        <p className="status-message" role="status">
          {texts.loading}
        </p>
      ) : null}
      {status.state === 'error' ? (
        <p className="status-message status-error" role="alert">
          {status.reason === 'storageUnavailable' ? texts.storageUnavailable : texts.unknownError}
        </p>
      ) : null}
      {status.state === 'ready' ? <ClassesScreen /> : null}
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
