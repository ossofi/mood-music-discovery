import { HttpException } from '@nestjs/common';
import { ErrorCode } from '../constants';
import { AppError } from '../errors';
import { buildProblem, Problem } from './problem';

export interface ProblemResult {
  problem: Problem;
  headers: Record<string, string>;
  /** Unexpected errors are logged with their stack; expected ones only as a warning. */
  unexpected: boolean;
}

const INTERNAL_DETAIL = 'Something went wrong on our side.';

const CODE_BY_STATUS: Record<number, ErrorCode> = {
  400: ErrorCode.VALIDATION_ERROR,
  401: ErrorCode.UNAUTHENTICATED,
  403: ErrorCode.FORBIDDEN,
  404: ErrorCode.NOT_FOUND,
  413: ErrorCode.VALIDATION_ERROR,
  415: ErrorCode.VALIDATION_ERROR,
  422: ErrorCode.VALIDATION_ERROR,
  429: ErrorCode.RATE_LIMITED,
};

/** Maps any thrown value to a Problem. Internal details never reach the client. */
export function toProblem(error: unknown, traceId: string | undefined): ProblemResult {
  if (error instanceof AppError) {
    return {
      problem: buildProblem({
        title: error.title,
        status: error.status,
        code: error.code,
        detail: error.detail,
        errors: error.errors,
        traceId,
      }),
      headers: error.headers,
      unexpected: false,
    };
  }

  if (error instanceof HttpException) {
    const status = error.getStatus();
    const code = CODE_BY_STATUS[status];
    if (code !== undefined) {
      return {
        problem: buildProblem({
          title: status === 404 ? 'Not found' : 'Bad request',
          status: status === 400 || status === 413 || status === 415 ? 422 : status,
          code,
          detail:
            status === 404 ? 'The requested resource does not exist.' : 'The request is not valid.',
          traceId,
        }),
        headers: {},
        unexpected: false,
      };
    }
  }

  return {
    problem: buildProblem({
      title: 'Internal error',
      status: 500,
      code: ErrorCode.INTERNAL_ERROR,
      detail: INTERNAL_DETAIL,
      traceId,
    }),
    headers: {},
    unexpected: true,
  };
}
