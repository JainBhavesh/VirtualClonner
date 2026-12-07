/**
 * Ordered SQLite schema migrations. Source of truth for the schema.
 *
 * Applied by the native CloneManagerModule inside one transaction per
 * migration, tracked with PRAGMA user_version. Never edit a released
 * migration: append a new one.
 */
export interface Migration {
  version: number;
  description: string;
  statements: string[];
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    description:
      'Initial schema: instances, subscription cache, instance storage',
    statements: [
      `CREATE TABLE IF NOT EXISTS app_instances (
        instance_id TEXT PRIMARY KEY,
        package_name TEXT NOT NULL,
        app_name TEXT NOT NULL,
        instance_name TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'CREATED',
        runtime_type TEXT NOT NULL DEFAULT 'UNCONFIGURED'
      )`,
      `CREATE INDEX IF NOT EXISTS idx_app_instances_package
        ON app_instances (package_name)`,
      `CREATE TABLE IF NOT EXISTS subscription (
        id INTEGER PRIMARY KEY,
        user_id TEXT,
        plan_name TEXT NOT NULL,
        instance_limit INTEGER NOT NULL,
        expires_at INTEGER
      )`,
      `INSERT OR IGNORE INTO subscription (id, plan_name, instance_limit)
        VALUES (1, 'Free', 2)`,
      `CREATE TABLE IF NOT EXISTS instance_storage (
        id INTEGER PRIMARY KEY,
        instance_id TEXT NOT NULL UNIQUE
          REFERENCES app_instances (instance_id) ON DELETE CASCADE,
        storage_path TEXT NOT NULL,
        storage_size INTEGER DEFAULT 0
      )`,
    ],
  },
];

export const LATEST_SCHEMA_VERSION = MIGRATIONS.reduce(
  (max, m) => Math.max(max, m.version),
  0,
);
