import type { Database } from './database';
import { MIGRATIONS, type Migration } from './migrations';

export interface MigrationPlan {
  current: number;
  target: number;
  pending: Migration[];
}

export class DatabaseTooNewError extends Error {
  constructor(
    readonly databaseVersion: number,
    readonly appVersion: number,
  ) {
    super(
      `The library was saved by a newer version of ChurchSlide (schema ${databaseVersion}, this app supports ${appVersion}). Please update the app.`,
    );
    this.name = 'DatabaseTooNewError';
  }
}

export function schemaVersion(db: Database): number {
  return Number(db.get<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0);
}

export function validateMigrations(migrations: readonly Migration[]): void {
  migrations.forEach((migration, index) => {
    if (migration.version !== index + 1) {
      throw new Error(
        `Migration ${migration.name} has version ${migration.version}, expected ${index + 1}`,
      );
    }
  });
}

export function planMigrations(
  db: Database,
  migrations: readonly Migration[] = MIGRATIONS,
): MigrationPlan {
  validateMigrations(migrations);
  const current = schemaVersion(db);
  const target = migrations.length;
  if (current > target) throw new DatabaseTooNewError(current, target);
  return { current, target, pending: migrations.slice(current) };
}

/**
 * Applies pending migrations, each in its own transaction, recording progress in
 * `PRAGMA user_version`. A failing migration rolls back and leaves the previous version intact.
 */
export function runMigrations(
  db: Database,
  migrations: readonly Migration[] = MIGRATIONS,
): MigrationPlan {
  const plan = planMigrations(db, migrations);
  for (const migration of plan.pending) {
    db.transaction(() => {
      db.exec(migration.sql);
      db.exec(`PRAGMA user_version = ${migration.version}`);
    });
  }
  return plan;
}
