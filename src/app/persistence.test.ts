import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPersistenceState, requestPersistence } from './persistence';

function makeStorage(overrides: Partial<StorageManager> = {}): StorageManager {
  return {
    estimate: vi.fn(),
    getDirectory: vi.fn(),
    persisted: vi.fn(async () => false),
    persist: vi.fn(async () => false),
    ...overrides,
  };
}

describe('app/persistence', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns persisted when storage.persisted() resolves to true', async () => {
    const storage = makeStorage({ persisted: vi.fn(async () => true) });
    await expect(getPersistenceState(storage)).resolves.toBe('persisted');
  });

  it('returns notPersisted when storage.persisted() resolves to false', async () => {
    const storage = makeStorage({ persisted: vi.fn(async () => false) });
    await expect(getPersistenceState(storage)).resolves.toBe('notPersisted');
  });

  it('returns unsupported when navigator.storage is missing', async () => {
    vi.stubGlobal('navigator', {});
    await expect(getPersistenceState()).resolves.toBe('unsupported');
    await expect(requestPersistence()).resolves.toBe('unsupported');
  });

  it('returns persisted when requestPersistence() succeeds', async () => {
    const storage = makeStorage({ persist: vi.fn(async () => true) });
    await expect(requestPersistence(storage)).resolves.toBe('persisted');
  });

  it('returns notPersisted when storage.persist() resolves to false', async () => {
    const storage = makeStorage({ persist: vi.fn(async () => false) });
    await expect(requestPersistence(storage)).resolves.toBe('notPersisted');
  });
});
