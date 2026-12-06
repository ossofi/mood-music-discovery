import { INestApplication } from '@nestjs/common';
import { API, bearer, createApp, http, login } from './helpers';

describe('smoke', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('GET /health is public and reports the database', async () => {
    const res = await http(app).get(`${API}/health`).expect(200);
    expect(res.body).toEqual({ status: 'ok', database: 'up', version: '1.0.0' });
  });

  it('rejects calls without a token with a problem+json body', async () => {
    const res = await http(app).get(`${API}/users/me`).expect(401);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body).toMatchObject({ code: 'UNAUTHENTICATED', status: 401 });
    expect(res.body.traceId).toBeDefined();
  });

  it('logs in a demo user and reads the profile', async () => {
    const token = await login(app, 'alice@example.com');
    const res = await http(app).get(`${API}/users/me`).set(bearer(token)).expect(200);
    expect(res.body.email).toBe('alice@example.com');
  });

  it('returns the quiz', async () => {
    const token = await login(app, 'alice@example.com');
    const res = await http(app).get(`${API}/quiz`).set(bearer(token)).expect(200);
    expect(res.body.questions).toHaveLength(4);
  });
});
