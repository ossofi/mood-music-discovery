/** Typed application settings. Every value comes from environment variables (nothing is hard-coded). */
export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  logLevel: string;
  corsOrigins: string[];
  database: { url: string; ssl: boolean };
  jwt: { secret: string; expiresInSeconds: number };
  bcryptCost: number;
  runMigrations: boolean;
  seedDemoData: boolean;
  migrationsDir: string;
  version: string;
}

/** Injection token for the configuration object. */
export const APP_CONFIG = Symbol('APP_CONFIG');
