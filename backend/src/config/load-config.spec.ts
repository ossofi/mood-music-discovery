import { loadConfig } from './load-config';

const valid = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  JWT_SECRET: 'x'.repeat(32),
};

describe('loadConfig', () => {
  it('reads settings and applies safe defaults', () => {
    const config = loadConfig(valid);
    expect(config).toMatchObject({
      nodeEnv: 'development',
      port: 3000,
      bcryptCost: 12,
      runMigrations: false,
      seedDemoData: false,
      logLevel: 'info',
      corsOrigins: [],
      jwt: { expiresInSeconds: 86400 },
      database: { ssl: false },
    });
  });

  it('parses lists, flags and numbers', () => {
    const config = loadConfig({
      ...valid,
      NODE_ENV: 'production',
      PORT: '8080',
      CORS_ORIGINS: 'https://a.example, https://b.example ,',
      RUN_MIGRATIONS: 'true',
      SEED_DEMO_DATA: 'yes',
      DB_SSL: '1',
      BCRYPT_COST: '13',
      JWT_EXPIRES_IN: '600',
      LOG_LEVEL: 'debug',
    });
    expect(config.port).toBe(8080);
    expect(config.corsOrigins).toEqual(['https://a.example', 'https://b.example']);
    expect(config.runMigrations && config.seedDemoData && config.database.ssl).toBe(true);
    expect(config.bcryptCost).toBe(13);
    expect(config.jwt.expiresInSeconds).toBe(600);
    expect(config.logLevel).toBe('debug');
  });

  it('is silent in tests by default', () => {
    expect(loadConfig({ ...valid, NODE_ENV: 'test' }).logLevel).toBe('silent');
  });

  it('refuses a missing database url and a weak secret, listing every problem', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL[\s\S]*JWT_SECRET/);
    expect(() => loadConfig({ ...valid, JWT_SECRET: 'short' })).toThrow(/at least 32/);
  });

  it('refuses a bcrypt cost below the database minimum and bad numbers', () => {
    expect(() => loadConfig({ ...valid, BCRYPT_COST: '10' })).toThrow(/BCRYPT_COST/);
    expect(() => loadConfig({ ...valid, PORT: 'abc' })).toThrow(/PORT/);
    expect(() => loadConfig({ ...valid, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });
});
