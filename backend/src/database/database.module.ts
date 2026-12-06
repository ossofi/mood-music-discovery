import { Module, OnApplicationBootstrap, Inject } from '@nestjs/common';
import { InjectDataSource, TypeOrmModule } from '@nestjs/typeorm';
import { Logger } from 'nestjs-pino';
import { DataSource } from 'typeorm';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { buildDataSourceOptions } from './data-source.options';
import { migrate } from './migrator';
import { DataSourceSqlRunner } from './pg-sql-runner';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => buildDataSourceOptions(config),
    }),
  ],
})
export class DatabaseModule implements OnApplicationBootstrap {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly logger: Logger,
  ) {}

  /** Optional: applies pending SQL migrations at start-up (RUN_MIGRATIONS=true), e.g. on first deploy. */
  async onApplicationBootstrap(): Promise<void> {
    if (!this.config.runMigrations) return;
    const report = await migrate(
      new DataSourceSqlRunner(this.dataSource),
      this.config.migrationsDir,
      this.config.seedDemoData,
    );
    this.logger.log({ ...report }, 'Database migrations checked');
  }
}
