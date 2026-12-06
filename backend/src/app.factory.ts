import { INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { API_PREFIX } from './common/constants';
import { ProblemFilter } from './common/http/problem.filter';
import { toValidationError } from './common/http/validation';
import { AppConfig } from './config/app-config';

/** Everything that turns a plain Nest app into the API. Shared by main.ts and the end-to-end tests. */
export function configureApp(app: INestApplication, config: AppConfig): void {
  const logger = app.get(Logger);
  app.useLogger(logger);
  app.setGlobalPrefix(API_PREFIX);
  app.use(helmet());
  app.enableCors({
    origin: config.corsOrigins,
    allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
    maxAge: 600,
  });
  app.useGlobalFilters(new ProblemFilter(logger));
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true, // unknown fields are rejected (additionalProperties: false)
      exceptionFactory: toValidationError,
    }),
  );
}
