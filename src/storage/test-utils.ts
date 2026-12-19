import { deleteDB } from 'idb';
import { openCapitalDb, type CapitalDatabase } from './db';

let dbCounter = 0;

export function uniqueDbName(prefix = 'capital-test'): string {
  dbCounter += 1;
  return `${prefix}-${dbCounter}-${crypto.randomUUID()}`;
}

export async function openTestDb(name = uniqueDbName()): Promise<{
  name: string;
  db: CapitalDatabase;
}> {
  const db = await openCapitalDb({ name });
  return { name, db };
}

export async function closeAndDeleteDb(db: CapitalDatabase, name: string): Promise<void> {
  db.close();
  await deleteDB(name);
}
