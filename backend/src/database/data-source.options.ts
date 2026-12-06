import { DataSourceOptions } from 'typeorm';
import { AppConfig } from '../config/app-config';
import { ENTITIES } from './entities';
import { registerNumberParsers } from './pg-types';

/**
 * `synchronize` is off on purpose: the schema is owned by the SQL migrations in /database
 * (reviewed, versioned, with constraints and triggers), never generated from the entities.
 */
export function buildDataSourceOptions(config: AppConfig): DataSourceOptions {
  registerNumberParsers();
  return {
    type: 'postgres',
    url: config.database.url,
    ssl: config.database.ssl ? { rejectUnauthorized: false } : false,
    entities: ENTITIES,
    synchronize: false,
    migrationsRun: false,
    logging: false,
    extra: { max: 10, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 10_000 },
  };
}
