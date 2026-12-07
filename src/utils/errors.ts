import { AppError } from '../types';
import type { ErrorCode } from '../types';

const KNOWN_CODES: readonly ErrorCode[] = [
  'E_NOT_FOUND',
  'E_INVALID_ARGUMENT',
  'E_APP_NOT_LAUNCHABLE',
  'E_QUOTA_EXCEEDED',
  'E_STORAGE',
  'E_DATABASE',
  'E_NOT_INITIALIZED',
  'E_SCAN_FAILED',
  'E_NOT_AVAILABLE',
  'E_UNKNOWN',
];

/** Normalizes native promise rejections (which carry `code`) into AppError. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }
  if (typeof error === 'object' && error !== null) {
    const { code, message } = error as { code?: unknown; message?: unknown };
    const known = KNOWN_CODES.find(c => c === code);
    return new AppError(
      known ?? 'E_UNKNOWN',
      typeof message === 'string' && message.length > 0
        ? message
        : 'Something went wrong.',
    );
  }
  return new AppError('E_UNKNOWN', String(error));
}

export function errorMessage(error: unknown): string {
  return toAppError(error).message;
}
