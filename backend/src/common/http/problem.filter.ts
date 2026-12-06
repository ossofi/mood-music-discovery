import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import { Request, Response } from 'express';
import { Logger } from 'nestjs-pino';
import { PROBLEM_CONTENT_TYPE } from '../constants';
import { toProblem } from './to-problem';

/** One place that turns every error into an `application/problem+json` response and logs it. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  constructor(private readonly logger: Logger) {}

  catch(error: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const traceId = typeof request.id === 'string' ? request.id : undefined;

    const { problem, headers, unexpected } = toProblem(error, traceId);

    const context = { traceId, status: problem.status, code: problem.code, path: request.path };
    if (unexpected) this.logger.error({ ...context, err: error }, 'Unhandled error');
    else this.logger.warn(context, problem.title);

    response.status(problem.status).set(headers).type(PROBLEM_CONTENT_TYPE).send(problem);
  }
}
