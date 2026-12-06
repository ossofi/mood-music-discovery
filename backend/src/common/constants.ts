/** Stable machine-readable error codes (the `code` field of every Problem response). */
export const ErrorCode = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  QUIZ_INCOMPLETE: 'QUIZ_INCOMPLETE',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  FORBIDDEN: 'FORBIDDEN',
  HISTORY_CONSENT_REQUIRED: 'HISTORY_CONSENT_REQUIRED',
  NOT_FOUND: 'NOT_FOUND',
  EMAIL_ALREADY_REGISTERED: 'EMAIL_ALREADY_REGISTERED',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export const PROBLEM_TYPE_BASE_URL = 'https://api.moodmusic.example/problems';
export const PROBLEM_CONTENT_TYPE = 'application/problem+json';

export const REQUEST_ID_HEADER = 'x-request-id';
export const AUTH_SCHEME = 'Bearer';
export const API_PREFIX = 'api/v1';

export const FACT_TYPES = ['history', 'creation', 'influence', 'trivia'] as const;
export type FactType = (typeof FACT_TYPES)[number];

/** Business limits that also appear in the OpenAPI contract and in database CHECK constraints. */
export const Limits = {
  EMAIL_MAX_LENGTH: 254,
  PASSWORD_MIN_LENGTH: 10,
  PASSWORD_MAX_BYTES: 72, // bcrypt ignores everything after 72 bytes
  DISPLAY_NAME_MAX_LENGTH: 50,
  QUIZ_MAX_ANSWERS: 5,
  PLAYLIST_DEFAULT_LIMIT: 10,
  PLAYLIST_MAX_LIMIT: 50,
  PAGE_DEFAULT_LIMIT: 20,
  PAGE_MAX_LIMIT: 50,
  RATING_MIN: 1,
  RATING_MAX: 5,
  LISTENED_SECONDS_MAX: 86_400,
  DEFAULT_FAMILIAR_WEIGHT: 0.5,
  /** The database only accepts bcrypt hashes with a work factor of at least 12. */
  BCRYPT_MIN_COST: 12,
} as const;

export const LoginThrottle = {
  MAX_FAILURES: 5,
  WINDOW_SECONDS: 900,
} as const;

export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
export const SECONDS_PER_DAY = 86_400;
