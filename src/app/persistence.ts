export type PersistenceState = 'persisted' | 'notPersisted' | 'unsupported';

function resolveStorage(storage?: StorageManager): StorageManager | undefined {
  if (storage !== undefined) {
    return storage;
  }
  if (typeof navigator !== 'undefined' && navigator.storage) {
    return navigator.storage;
  }
  return undefined;
}

export async function getPersistenceState(storage?: StorageManager): Promise<PersistenceState> {
  const manager = resolveStorage(storage);
  if (!manager || typeof manager.persisted !== 'function') {
    return 'unsupported';
  }
  try {
    return (await manager.persisted()) ? 'persisted' : 'notPersisted';
  } catch {
    return 'unsupported';
  }
}

export async function requestPersistence(storage?: StorageManager): Promise<PersistenceState> {
  const manager = resolveStorage(storage);
  if (!manager || typeof manager.persist !== 'function') {
    return 'unsupported';
  }
  try {
    return (await manager.persist()) ? 'persisted' : 'notPersisted';
  } catch {
    return 'notPersisted';
  }
}
