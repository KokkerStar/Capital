import {
  BASE_CURRENCY,
  DEFAULT_ASSET_CLASSES,
  DEFAULT_LOCALE,
  type AppSettings,
  type AssetClass,
} from '../domain';
import { SCHEMA_VERSION, type CapitalDatabase } from './db';

export interface SeedDeps {
  now: () => string;
  newId: () => string;
}

export async function ensureSeeded(db: CapitalDatabase, deps: SeedDeps): Promise<boolean> {
  const tx = db.transaction(['settings', 'assetClasses'], 'readwrite');
  try {
    const settingsStore = tx.objectStore('settings');
    const existing = await settingsStore.get('app');
    if (existing !== undefined) {
      await tx.done;
      return false;
    }

    const timestamp = deps.now();
    const settings: AppSettings = {
      id: 'app',
      baseCurrency: BASE_CURRENCY,
      locale: DEFAULT_LOCALE,
      schemaVersion: SCHEMA_VERSION,
    };

    const defaultClasses: AssetClass[] = DEFAULT_ASSET_CLASSES.map((template) => ({
      id: deps.newId(),
      name: template.name,
      color: template.color,
      order: template.order,
      archived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    }));

    const assetClassesStore = tx.objectStore('assetClasses');
    await Promise.all([
      settingsStore.put(settings),
      ...defaultClasses.map((assetClass) => assetClassesStore.put(assetClass)),
      tx.done,
    ]);

    return true;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // Transakcja mogła już zostać zakończona albo wycofana.
    }
    tx.done.catch(() => {});
    throw error;
  }
}
