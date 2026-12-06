import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.factory';
import { APP_CONFIG, AppConfig } from '../src/config/app-config';

export const API = '/api/v1';
export const DEMO_PASSWORD = 'TestPass123!';

export function useTestEnvironment(): void {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL ??= 'postgres://postgres@localhost:5544/musicmood?host=/tmp';
  process.env.JWT_SECRET ??= 'test-only-secret-test-only-secret-1234';
  process.env.BCRYPT_COST ??= '12';
}

export async function createApp(): Promise<INestApplication> {
  useTestEnvironment();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ bufferLogs: true });
  configureApp(app, app.get<AppConfig>(APP_CONFIG));
  await app.init();
  return app;
}

export const http = (app: INestApplication) => request(app.getHttpServer());

export async function login(
  app: INestApplication,
  email: string,
  password = DEMO_PASSWORD,
): Promise<string> {
  const res = await http(app).post(`${API}/auth/login`).send({ email, password }).expect(200);
  return (res.body as { accessToken: string }).accessToken;
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export const dataSourceOf = (app: INestApplication): DataSource => app.get(DataSource);
