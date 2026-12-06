import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { configureApp } from './app.factory';
import { APP_CONFIG, AppConfig } from './config/app-config';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  const config = app.get<AppConfig>(APP_CONFIG);
  configureApp(app, config);
  app.set('trust proxy', 1); // behind Render / nginx: correct client information in logs
  app.enableShutdownHooks(); // finish in-flight requests on SIGTERM
  await app.listen(config.port, '0.0.0.0');
  app.get(Logger).log(`API listening on port ${config.port}`);
}

void bootstrap();
