import 'fake-indexeddb/auto';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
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

  it('renders app title and finishes loading', async () => {
    const dbName = `capital-test-${crypto.randomUUID()}`;
    createdDbs.push(dbName);

    render(<App dbName={dbName} />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(texts.appTitle);
    expect(screen.getByText(texts.loading)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.queryByText(texts.loading)).not.toBeInTheDocument();
    });
  });
});
