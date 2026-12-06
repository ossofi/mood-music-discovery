import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Minimal port of a database connection, so the runner can be tested without PostgreSQL. */
export interface SqlRunner {
  appliedVersions(): Promise<Set<string>>;
  execute(sql: string): Promise<void>;
}

export interface MigrationFile {
  version: string;
  file: string;
}

const MIGRATION_FILE = /^(\d{3})_[a-z0-9_]+\.sql$/;
/** 003 creates roles and needs psql variables: it belongs to the database image, not to the app. */
const ROLES_VERSION = '003';
const DEMO_DATA_VERSION = '005';
const TEST_SCRIPT_VERSION = '006';

/** Migrations the application may apply itself, in order. Demo data only on request. */
export function selectMigrations(files: string[], includeDemoData: boolean): MigrationFile[] {
  return files
    .flatMap((file) => {
      const match = MIGRATION_FILE.exec(file);
      return match?.[1] ? [{ version: match[1], file }] : [];
    })
    .filter(({ version }) => version !== ROLES_VERSION && version !== TEST_SCRIPT_VERSION)
    .filter(({ version }) => includeDemoData || version !== DEMO_DATA_VERSION)
    .sort((a, b) => a.version.localeCompare(b.version));
}

/** schema_migration stores '005-test' for the demo data; compare by the numeric prefix. */
const versionKey = (version: string): string => version.slice(0, 3);

export interface MigrationReport {
  applied: string[];
  skipped: string[];
}

export async function migrate(
  runner: SqlRunner,
  directory: string,
  includeDemoData: boolean,
): Promise<MigrationReport> {
  const files = selectMigrations(await readdir(directory), includeDemoData);
  const done = new Set([...(await runner.appliedVersions())].map(versionKey));
  const report: MigrationReport = { applied: [], skipped: [] };

  for (const { version, file } of files) {
    if (done.has(version)) {
      report.skipped.push(file);
      continue;
    }
    await runner.execute(await readFile(join(directory, file), 'utf8')); // each file is its own transaction
    report.applied.push(file);
  }
  return report;
}
