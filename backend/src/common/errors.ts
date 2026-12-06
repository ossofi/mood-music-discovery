import { ErrorCode } from './constants';

export interface FieldError {
  field: string;
  message: string;
}

/** Base class of every error the API reports on purpose. The global filter turns it into a Problem body. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    readonly title: string,
    readonly detail: string,
    readonly errors?: FieldError[],
    readonly headers: Record<string, string> = {},
  ) {
    super(detail);
    this.name = new.target.name;
  }
}

export class ValidationFailedError extends AppError {
  constructor(errors: FieldError[], detail = 'One or more fields are invalid.') {
    super(422, ErrorCode.VALIDATION_ERROR, 'Validation failed', detail, errors);
  }
}

export class QuizIncompleteError extends AppError {
  constructor(answered: number, required: number) {
    super(
      422,
      ErrorCode.QUIZ_INCOMPLETE,
      'Quiz incomplete',
      `${answered} of ${required} required questions were answered.`,
    );
  }
}

export class UnauthenticatedError extends AppError {
  constructor(detail = 'Sign in to use this endpoint.') {
    super(401, ErrorCode.UNAUTHENTICATED, 'Not signed in', detail);
  }
}

export class TokenExpiredError extends AppError {
  constructor() {
    super(
      401,
      ErrorCode.TOKEN_EXPIRED,
      'Session expired',
      'Your session has expired. Sign in again.',
    );
  }
}

export class InvalidCredentialsError extends AppError {
  constructor() {
    super(
      401,
      ErrorCode.INVALID_CREDENTIALS,
      'Invalid credentials',
      'E-mail or password is incorrect.',
    );
  }
}

export class HistoryConsentRequiredError extends AppError {
  constructor() {
    super(
      403,
      ErrorCode.HISTORY_CONSENT_REQUIRED,
      'Listening history is switched off',
      'Enable listening history in your profile to record plays.',
    );
  }
}

export class NotFoundError extends AppError {
  constructor(what: string) {
    super(404, ErrorCode.NOT_FOUND, 'Not found', `${what} was not found.`);
  }
}

export class EmailAlreadyRegisteredError extends AppError {
  constructor() {
    super(
      409,
      ErrorCode.EMAIL_ALREADY_REGISTERED,
      'E-mail already registered',
      'An account with this e-mail already exists.',
    );
  }
}

export class RateLimitedError extends AppError {
  constructor(readonly retryAfterSeconds: number) {
    super(
      429,
      ErrorCode.RATE_LIMITED,
      'Too many attempts',
      `Try again in ${retryAfterSeconds} seconds.`,
      undefined,
      { 'Retry-After': String(retryAfterSeconds) },
    );
  }
}
