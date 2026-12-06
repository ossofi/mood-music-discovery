import { DataSource } from 'typeorm';
import { loadConfig } from '../config/load-config';
import { buildDataSourceOptions } from './data-source.options';
import { migrate } from './migrator';
import { DataSourceSqlRunner } from './pg-sql-runner';

/** `npm run db:migrate` - applies pending SQL migrations and exits. */
async function main(): Promise<void> {
  const config = loadConfig(process.env);
  const dataSource = await new DataSource(buildDataSourceOptions(config)).initialize();
  try {
    const report = await migrate(
      new DataSourceSqlRunner(dataSource),
      config.migrationsDir,
      config.seedDemoData,
    );
    process.stdout.write(`${JSON.stringify({ msg: 'migrations', ...report })}\n`);
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${JSON.stringify({ msg: 'migration failed', error: String(error) })}\n`);
  process.exit(1);
});
