import { DataSource } from 'typeorm';
import { SqlRunner } from './migrator';

export class DataSourceSqlRunner implements SqlRunner {
  constructor(private readonly dataSource: DataSource) {}

  async appliedVersions(): Promise<Set<string>> {
    const [{ exists }] = await this.dataSource.query<{ exists: boolean }[]>(
      "SELECT to_regclass('public.schema_migration') IS NOT NULL AS exists",
    );
    if (!exists) return new Set();
    const rows = await this.dataSource.query<{ version: string }[]>(
      'SELECT version FROM schema_migration',
    );
    return new Set(rows.map((r) => r.version));
  }

  async execute(sql: string): Promise<void> {
    await this.dataSource.query(sql); // files contain their own BEGIN/COMMIT
  }
}
