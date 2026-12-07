import { toAppError } from '../src/utils/errors';
import { formatBytes, shortId } from '../src/utils/format';
import { AppError } from '../src/types';
import { LATEST_SCHEMA_VERSION, MIGRATIONS } from '../src/database/migrations';
import { PLANS } from '../src/services/SubscriptionService';

describe('toAppError', () => {
  it('keeps known native codes', () => {
    const e = toAppError({ code: 'E_QUOTA_EXCEEDED', message: 'full' });
    expect(e).toBeInstanceOf(AppError);
    expect(e.code).toBe('E_QUOTA_EXCEEDED');
    expect(e.message).toBe('full');
  });
  it('maps unknown codes to E_UNKNOWN', () => {
    expect(toAppError({ code: 'WAT', message: 'x' }).code).toBe('E_UNKNOWN');
    expect(toAppError('boom').message).toBe('boom');
  });
});

describe('format', () => {
  it('formats bytes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(5 * 1024 ** 3)).toBe('5.0 GB');
  });
  it('shortens ids', () => {
    expect(shortId('123e4567-e89b-12d3-a456-426614174000')).toBe('123e4567');
  });
});

describe('migrations', () => {
  it('have unique ascending versions', () => {
    const versions = MIGRATIONS.map(m => m.version);
    expect(new Set(versions).size).toBe(versions.length);
    expect([...versions].sort((a, b) => a - b)).toEqual(versions);
    expect(LATEST_SCHEMA_VERSION).toBe(Math.max(...versions));
  });
  it('create the spec tables with a cascading storage FK', () => {
    const sql = MIGRATIONS.flatMap(m => m.statements).join('\n');
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS app_instances/);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS subscription/);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS instance_storage/);
    expect(sql).toMatch(
      /REFERENCES app_instances \(instance_id\) ON DELETE CASCADE/,
    );
  });
});

describe('plans', () => {
  it('match the spec quotas', () => {
    const quota = Object.fromEntries(PLANS.map(p => [p.id, p.instanceLimit]));
    expect(quota).toEqual({ FREE: 2, BASIC: 5, PRO: 20, BUSINESS: null });
  });
});
