import { Limits, SECONDS_PER_DAY } from '../common/constants';
import { AppConfig } from './app-config';

type Env = Record<string, string | undefined>;

const JWT_SECRET_MIN_LENGTH = 32;
const DEFAULT_PORT = 3000;
const NODE_ENVS = ['development', 'test', 'production'] as const;

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

function parseInteger(name: string, value: string | undefined, fallback: number): number {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} must be a non-negative integer`);
  return n;
}

/**
 * Reads and validates the environment once at start-up.
 * A missing or weak setting stops the process with a clear message instead of failing later.
 */
export function loadConfig(env: Env): AppConfig {
  const problems: string[] = [];

  const nodeEnv = (env.NODE_ENV ?? 'development') as AppConfig['nodeEnv'];
  if (!NODE_ENVS.includes(nodeEnv))
    problems.push(`NODE_ENV must be one of ${NODE_ENVS.join(', ')}`);

  const databaseUrl = env.DATABASE_URL ?? '';
  if (!/^postgres(ql)?:\/\//.test(databaseUrl))
    problems.push('DATABASE_URL must be a postgres:// URL');

  const secret = env.JWT_SECRET ?? '';
  if (secret.length < JWT_SECRET_MIN_LENGTH)
    problems.push(`JWT_SECRET must be at least ${JWT_SECRET_MIN_LENGTH} characters`);

  let bcryptCost: number = Limits.BCRYPT_MIN_COST;
  let port: number = DEFAULT_PORT;
  let expiresInSeconds: number = SECONDS_PER_DAY;
  try {
    bcryptCost = parseInteger('BCRYPT_COST', env.BCRYPT_COST, Limits.BCRYPT_MIN_COST);
    port = parseInteger('PORT', env.PORT, DEFAULT_PORT);
    expiresInSeconds = parseInteger('JWT_EXPIRES_IN', env.JWT_EXPIRES_IN, SECONDS_PER_DAY);
  } catch (error) {
    problems.push((error as Error).message);
  }
  if (bcryptCost < Limits.BCRYPT_MIN_COST)
    problems.push(`BCRYPT_COST must be at least ${Limits.BCRYPT_MIN_COST} (database constraint)`);

  if (problems.length > 0) throw new Error(`Invalid configuration:\n- ${problems.join('\n- ')}`);

  return {
    nodeEnv,
    port,
    logLevel: env.LOG_LEVEL ?? (nodeEnv === 'test' ? 'silent' : 'info'),
    corsOrigins: (env.CORS_ORIGINS ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    database: { url: databaseUrl, ssl: parseBool(env.DB_SSL, false) },
    jwt: { secret, expiresInSeconds },
    bcryptCost,
    runMigrations: parseBool(env.RUN_MIGRATIONS, false),
    seedDemoData: parseBool(env.SEED_DEMO_DATA, false),
    migrationsDir: env.MIGRATIONS_DIR ?? './migrations',
    version: env.APP_VERSION ?? '1.0.0',
  };
}
