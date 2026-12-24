import 'fake-indexeddb/auto';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { texts } from './texts';

function deleteDb(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

describe('App', () => {
  const createdDbs: string[] = [];

  afterEach(async () => {
    cleanup();
    while (createdDbs.length > 0) {
      const name = createdDbs.pop()!;
      await deleteDb(name);
    }
  });

  it('renders app title, defaults to Pulpit, and loads default asset classes in Klasy i pozycje', async () => {
    const user = userEvent.setup();
    const dbName = `capital-test-${crypto.randomUUID()}`;
    createdDbs.push(dbName);

    render(<App dbName={dbName} />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(texts.appTitle);
    expect(
      await screen.findByRole('heading', { level: 2, name: texts.dashboardTitle }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('navigation'))
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual([texts.navDashboard, texts.navClasses, texts.navBudget]);
    for (const name of ['Klasy i pozycje', 'Kopia zapasowa']) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('aria-label', name);
    }

    await user.click(screen.getByRole('button', { name: texts.navClasses }));
    expect(await screen.findByRole('heading', { name: 'Akcje' })).toBeInTheDocument();

    const gear = screen.getByRole('button', { name: texts.navBackup });
    expect(gear).not.toHaveAttribute('aria-current');
    await user.click(gear);
    expect(
      await screen.findByRole('heading', { level: 2, name: texts.backupTitle }),
    ).toBeInTheDocument();
    expect(gear).toHaveAttribute('aria-current', 'page');
  });

  it('shows outdated alert without screen navigation when another tab upgrades the database (A2)', async () => {
    const dbName = `capital-test-${crypto.randomUUID()}`;
    createdDbs.push(dbName);

    render(<App dbName={dbName} />);
    await screen.findByRole('heading', { level: 2, name: texts.dashboardTitle });

    // SCHEMA_VERSION + 1 (ui/ nie importuje storage/).
    const upgradeRequest = globalThis.indexedDB.open(dbName, 4);
    const upgradedDb = await new Promise<IDBDatabase>((resolve, reject) => {
      upgradeRequest.onblocked = () => reject(new Error('Upgrade should not stay blocked'));
      upgradeRequest.onerror = () => reject(upgradeRequest.error);
      upgradeRequest.onsuccess = () => resolve(upgradeRequest.result);
    });
    upgradedDb.close();

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.outdatedError);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: texts.navBackup })).not.toBeInTheDocument();
  });
});
