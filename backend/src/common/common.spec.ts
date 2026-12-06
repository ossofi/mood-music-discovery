import { HttpException, NotFoundException } from '@nestjs/common';
import { ValidationError } from 'class-validator';
import { decodeCursor, encodeCursor } from './cursor';
import {
  EmailAlreadyRegisteredError,
  QuizIncompleteError,
  RateLimitedError,
  ValidationFailedError,
} from './errors';
import { parseId, parseLimit } from './http/params';
import { problemTypeUrl } from './http/problem';
import { generateRequestId, resolveRequestId } from './http/request-id';
import { toProblem } from './http/to-problem';
import { toValidationError } from './http/validation';
import { ErrorCode } from './constants';

describe('cursor', () => {
  const isId = (v: unknown): v is { id: number } =>
    typeof v === 'object' && v !== null && 'id' in v;
  it('round-trips a payload', () => {
    expect(decodeCursor(encodeCursor({ id: 5 }), isId)).toEqual({ id: 5 });
  });
  it('treats a missing cursor as the first page', () => {
    expect(decodeCursor(undefined, isId)).toBeUndefined();
    expect(decodeCursor('', isId)).toBeUndefined();
  });
  it.each(['%%%', encodeCursor({ other: 1 }), Buffer.from('not json').toString('base64url')])(
    'rejects an invalid cursor %s',
    (value) => {
      expect(() => decodeCursor(value, isId)).toThrow(ValidationFailedError);
    },
  );
});

describe('params', () => {
  it('accepts positive integer ids only', () => {
    expect(parseId('id', '42')).toBe(42);
    for (const bad of ['0', '-1', '1.5', 'abc', '', '01', '99999999999999999999']) {
      expect(() => parseId('id', bad)).toThrow(ValidationFailedError);
    }
  });
  it('parses the page size with defaults and bounds', () => {
    expect(parseLimit(undefined)).toBe(20);
    expect(parseLimit('')).toBe(20);
    expect(parseLimit('50')).toBe(50);
    for (const bad of ['0', '51', 'x', '1.5'])
      expect(() => parseLimit(bad)).toThrow(ValidationFailedError);
  });
});

describe('request id', () => {
  it('keeps a well-formed id from the caller and replaces anything else', () => {
    expect(resolveRequestId('trace-1234-abcd')).toBe('trace-1234-abcd');
    expect(resolveRequestId(['trace-1234-abcd', 'other'])).toBe('trace-1234-abcd');
    expect(resolveRequestId('bad id\nwith newline')).toMatch(/^[0-9a-f-]{36}$/);
    expect(resolveRequestId(undefined)).toMatch(/^[0-9a-f-]{36}$/);
  });
  it('echoes the id in the response header', () => {
    const headers: Record<string, string> = {};
    const res = { setHeader: (k: string, v: string) => (headers[k] = v) };
    const id = generateRequestId(
      { headers: { 'x-request-id': 'trace-1234-abcd' } } as never,
      res as never,
    );
    expect(id).toBe('trace-1234-abcd');
    expect(headers['X-Request-Id']).toBe('trace-1234-abcd');
  });
});

describe('toProblem', () => {
  it('maps application errors with their code, status and headers', () => {
    const { problem, headers, unexpected } = toProblem(new RateLimitedError(30), 'abc');
    expect(problem).toMatchObject({ status: 429, code: ErrorCode.RATE_LIMITED, traceId: 'abc' });
    expect(problem.type).toBe('https://api.moodmusic.example/problems/rate-limited');
    expect(headers['Retry-After']).toBe('30');
    expect(unexpected).toBe(false);
  });
  it('keeps field errors', () => {
    const { problem } = toProblem(
      new ValidationFailedError([{ field: 'a', message: 'bad' }]),
      undefined,
    );
    expect(problem.errors).toEqual([{ field: 'a', message: 'bad' }]);
  });
  it('describes quiz and e-mail conflicts', () => {
    expect(toProblem(new QuizIncompleteError(2, 4), undefined).problem.detail).toBe(
      '2 of 4 required questions were answered.',
    );
    expect(toProblem(new EmailAlreadyRegisteredError(), undefined).problem.status).toBe(409);
  });
  it('maps framework HTTP exceptions', () => {
    expect(toProblem(new NotFoundException(), undefined).problem).toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
    expect(toProblem(new HttpException('big', 413), undefined).problem).toMatchObject({
      status: 422,
      code: 'VALIDATION_ERROR',
    });
    expect(toProblem(new HttpException('no', 403), undefined).problem).toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
    });
  });
  it('hides everything else behind a generic 500', () => {
    const { problem, unexpected } = toProblem(
      new Error('connection string postgres://secret'),
      't1',
    );
    expect(problem).toMatchObject({ status: 500, code: 'INTERNAL_ERROR', traceId: 't1' });
    expect(JSON.stringify(problem)).not.toContain('secret');
    expect(unexpected).toBe(true);
    expect(toProblem(new HttpException('teapot', 418), undefined).unexpected).toBe(true);
  });
  it('builds problem type urls from codes', () => {
    expect(problemTypeUrl(ErrorCode.EMAIL_ALREADY_REGISTERED)).toMatch(
      /\/email-already-registered$/,
    );
  });
});

describe('toValidationError', () => {
  it('flattens nested class-validator errors into field/message pairs', () => {
    const inner = Object.assign(new ValidationError(), {
      property: 'optionId',
      constraints: { isInt: 'Must be a whole number.' },
    });
    const outer = Object.assign(new ValidationError(), {
      property: 'answers',
      children: [Object.assign(new ValidationError(), { property: '0', children: [inner] })],
    });
    const top = Object.assign(new ValidationError(), {
      property: 'email',
      constraints: { isEmail: 'Must be a valid e-mail address.' },
    });
    const error = toValidationError([top, outer]);
    expect(error.status).toBe(422);
    expect(error.errors).toEqual([
      { field: 'email', message: 'Must be a valid e-mail address.' },
      { field: 'answers.0.optionId', message: 'Must be a whole number.' },
    ]);
  });
});
