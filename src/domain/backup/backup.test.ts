import { describe, expect, it } from 'vitest';
import {
  BACKUP_FORMAT,
  BACKUP_SCHEMA_VERSION,
  backupFileName,
  countBackup,
  serializeBackup,
} from './backup';
import { makeSyntheticBackupData } from './test-fixtures';

describe('backup serialization and helpers', () => {
  it('formats backup file name from ISO date', () => {
    expect(backupFileName('2026-12-20')).toBe('capital-backup-2026-12-20.json');
  });

  it('counts records in BackupData', () => {
    const data = makeSyntheticBackupData();
    expect(countBackup(data)).toEqual({
      assetClasses: 2,
      holdings: 3,
      valuations: 4,
    });
  });

  it('serializes deterministically regardless of input array order and without mutating input', () => {
    const data = makeSyntheticBackupData();
    const reversed = {
      settings: { ...data.settings },
      assetClasses: [...data.assetClasses].reverse(),
      holdings: [...data.holdings].reverse(),
      valuations: [...data.valuations].reverse(),
    };
    const originalHoldingIds = reversed.holdings.map((h) => h.id);

    const exportedAt = '2026-12-20T10:15:00.000Z';
    const jsonA = serializeBackup(data, exportedAt);
    const jsonB = serializeBackup(reversed, exportedAt);

    expect(jsonA).toBe(jsonB);
    expect(jsonA.endsWith('\n')).toBe(true);
    expect(reversed.holdings.map((h) => h.id)).toEqual(originalHoldingIds);

    const parsed = JSON.parse(jsonA);
    expect(parsed.format).toBe(BACKUP_FORMAT);
    expect(parsed.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(parsed.exportedAt).toBe(exportedAt);
    expect(parsed.data).toEqual(data);
  });
});
