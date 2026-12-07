import NativeCloneManager from '../specs/NativeCloneManager';
import type { NativeInitResult } from '../specs/NativeCloneManager';
import { toAppError } from '../utils/errors';
import { LATEST_SCHEMA_VERSION, MIGRATIONS } from './migrations';

export type DatabaseInitResult = NativeInitResult;

let initPromise: Promise<DatabaseInitResult> | null = null;

/**
 * Opens the SQLite database, applies pending migrations and reconciles the
 * private instance directories with the database. Safe to call repeatedly.
 */
export function initializeDatabase(): Promise<DatabaseInitResult> {
  if (!initPromise) {
    initPromise = NativeCloneManager.initializeStore(
      MIGRATIONS.map(m => ({
        version: m.version,
        statements: [...m.statements],
      })),
    )
      .then(result => {
        if (result.schemaVersion < LATEST_SCHEMA_VERSION) {
          throw new Error(
            `Database schema is at v${result.schemaVersion}, expected v${LATEST_SCHEMA_VERSION}`,
          );
        }
        return result;
      })
      .catch(error => {
        initPromise = null; // allow retry
        throw toAppError(error);
      });
  }
  return initPromise;
}
