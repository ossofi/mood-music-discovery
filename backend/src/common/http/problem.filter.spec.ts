import { Logger } from 'nestjs-pino';
import { NotFoundError } from '../errors';
import { ProblemFilter } from './problem.filter';

function run(error: unknown, requestId: unknown = 'trace-1') {
  const logger = { error: jest.fn(), warn: jest.fn() };
  const sent: { status?: number; headers?: object; type?: string; body?: unknown } = {};
  const response = {
    status: (s: number) => ((sent.status = s), response),
    set: (h: object) => ((sent.headers = h), response),
    type: (t: string) => ((sent.type = t), response),
    send: (b: unknown) => ((sent.body = b), response),
  };
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ id: requestId, path: '/x' }),
      getResponse: () => response,
    }),
  };
  new ProblemFilter(logger as unknown as Logger).catch(error, host as never);
  return { sent, logger };
}

describe('ProblemFilter', () => {
  it('answers expected errors as problem+json and logs a warning', () => {
    const { sent, logger } = run(new NotFoundError('Playlist 1'));
    expect(sent).toMatchObject({
      status: 404,
      type: 'application/problem+json',
      body: { code: 'NOT_FOUND', traceId: 'trace-1' },
    });
    expect(logger.warn).toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('logs unexpected errors with the stack and answers a generic 500', () => {
    const { sent, logger } = run(new Error('db password is hunter2'), undefined);
    expect(sent.status).toBe(500);
    expect(JSON.stringify(sent.body)).not.toContain('hunter2');
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ err: expect.any(Error) }),
      'Unhandled error',
    );
  });
});
