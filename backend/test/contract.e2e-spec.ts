import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import Ajv2020, { ValidateFunction } from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { parse } from 'yaml';
import { API, bearer, createApp, http, login } from './helpers';

/**
 * Contract test: every response the API gives must validate against the schema in api/openapi.yaml,
 * so the code and the published documentation cannot drift apart.
 */
const spec = parse(readFileSync(join(__dirname, '../../api/openapi.yaml'), 'utf8')) as Record<
  string,
  unknown
>;
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addFormat('int64', true);
ajv.addFormat('int32', true);
ajv.addSchema(spec, 'openapi');
const schema = (name: string): ValidateFunction =>
  ajv.compile({ $ref: `openapi#/components/schemas/${name}` });

function expectValid(name: string, body: unknown): void {
  const validate = schema(name);
  const valid = validate(body);
  expect({ valid, errors: valid ? [] : validate.errors }).toEqual({ valid: true, errors: [] });
}

const ANSWERS = [1, 5, 9, 13].map((optionId, i) => ({ questionId: i + 1, optionId }));

describe('contract: responses match api/openapi.yaml', () => {
  let app: INestApplication;
  let token: string;

  beforeAll(async () => {
    app = await createApp();
    token = await login(app, 'alice@example.com');
  });
  afterAll(async () => {
    await app.close();
  });

  it('the validator really rejects data that breaks the contract', () => {
    expect(schema('Playlist')({ playlistId: 'x' })).toBe(false);
    expect(schema('Problem')({ code: 'SOMETHING_ELSE', type: 'x', title: 't', status: 500 })).toBe(
      false,
    );
  });

  it('documents every route the application serves', () => {
    const paths = Object.keys((spec as { paths: object }).paths);
    expect(paths).toEqual(
      expect.arrayContaining([
        '/auth/register',
        '/auth/login',
        '/auth/logout',
        '/users/me',
        '/users/me/history',
        '/quiz',
        '/quiz-sessions',
        '/quiz-sessions/{sessionId}/playlists',
        '/playlists',
        '/playlists/{playlistId}',
        '/playlists/{playlistId}/rating',
        '/tracks/{trackId}',
        '/artists/{artistId}',
        '/listening-events',
        '/feed',
        '/health',
      ]),
    );
  });

  it('auth and profile', async () => {
    const email = `contract${Date.now()}@example.com`;
    const reg = await http(app)
      .post(`${API}/auth/register`)
      .send({ email, password: 'correct-horse-battery', displayName: 'C' })
      .expect(201);
    expectValid('AuthResponse', reg.body);
    const log = await http(app)
      .post(`${API}/auth/login`)
      .send({ email, password: 'correct-horse-battery' })
      .expect(200);
    expectValid('AuthResponse', log.body);
    expectValid(
      'User',
      (await http(app).get(`${API}/users/me`).set(bearer(token)).expect(200)).body,
    );
    const patched = await http(app)
      .patch(`${API}/users/me`)
      .set(bearer(log.body.accessToken))
      .send({ displayName: 'D' })
      .expect(200);
    expectValid('User', patched.body);
  });

  it('quiz, playlists, rating', async () => {
    expectValid('Quiz', (await http(app).get(`${API}/quiz`).set(bearer(token)).expect(200)).body);
    const session = await http(app)
      .post(`${API}/quiz-sessions`)
      .set(bearer(token))
      .send({ answers: ANSWERS })
      .expect(201);
    expectValid('QuizSession', session.body);
    const playlist = await http(app)
      .post(`${API}/quiz-sessions/${session.body.sessionId}/playlists`)
      .set(bearer(token))
      .send({ limit: 8 })
      .expect(201);
    expectValid('Playlist', playlist.body);
    expectValid(
      'Playlist',
      (
        await http(app)
          .get(`${API}/playlists/${playlist.body.playlistId}`)
          .set(bearer(token))
          .expect(200)
      ).body,
    );
    expectValid(
      'PlaylistPage',
      (await http(app).get(`${API}/playlists`).set(bearer(token)).expect(200)).body,
    );
    const rating = await http(app)
      .put(`${API}/playlists/${playlist.body.playlistId}/rating`)
      .set(bearer(token))
      .send({ moodFitRating: 3 })
      .expect(200);
    expectValid('Rating', rating.body);
  });

  it('catalogue, listening events, feed, health', async () => {
    const track = await http(app).get(`${API}/tracks/9`).set(bearer(token)).expect(200);
    expectValid('TrackDetail', track.body);
    expectValid(
      'ArtistDetail',
      (
        await http(app)
          .get(`${API}/artists/${track.body.artist.artistId}`)
          .set(bearer(token))
          .expect(200)
      ).body,
    );
    const event = await http(app)
      .post(`${API}/listening-events`)
      .set(bearer(token))
      .send({ trackId: 9, listenedSeconds: 5 })
      .expect(201);
    expectValid('ListeningEvent', event.body);
    expectValid(
      'FeedPage',
      (await http(app).get(`${API}/feed`).set(bearer(token)).expect(200)).body,
    );
    expectValid('Health', (await http(app).get(`${API}/health`).expect(200)).body);
  });

  it('every kind of error is a valid Problem', async () => {
    const responses = [
      await http(app).get(`${API}/users/me`).expect(401),
      await http(app).post(`${API}/auth/register`).send({}).expect(422),
      await http(app).get(`${API}/playlists/999999`).set(bearer(token)).expect(404),
      await http(app)
        .post(`${API}/auth/login`)
        .send({ email: 'alice@example.com', password: 'wrong' })
        .expect(401),
    ];
    for (const res of responses) {
      expect(res.headers['content-type']).toContain('application/problem+json');
      expectValid('Problem', res.body);
    }
  });
});
