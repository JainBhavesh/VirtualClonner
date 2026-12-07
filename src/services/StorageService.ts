import NativeCloneManager from '../specs/NativeCloneManager';
import type { StorageSummary } from '../types';
import { toAppError } from '../utils/errors';

export const StorageService = {
  /** Recomputes per-instance directory sizes and persists them to SQLite. */
  async refreshStorageUsage(): Promise<StorageSummary> {
    try {
      return await NativeCloneManager.refreshStorageUsage();
    } catch (error) {
      throw toAppError(error);
    }
  },

  /** Removes every instance record, directory and cached plan on this device. */
  async deleteAllLocalData(): Promise<void> {
    try {
      await NativeCloneManager.deleteAllLocalData();
    } catch (error) {
      throw toAppError(error);
    }
  },
};
