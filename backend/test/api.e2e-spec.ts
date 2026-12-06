import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { API, bearer, createApp, dataSourceOf, http, login } from './helpers';

const unique = () => `u${Date.now()}${Math.floor(Math.random() * 1e6)}@example.com`;
const ANSWERS = [
  { questionId: 1, optionId: 1 },
  { questionId: 2, optionId: 5 },
  { questionId: 3, optionId: 9 },
  { questionId: 4, optionId: 13 },
];

describe('REST API (real PostgreSQL)', () => {
  let app: INestApplication;
  let db: DataSource;
  let alice: string;
  let bob: string;

  beforeAll(async () => {
    app = await createApp();
    db = dataSourceOf(app);
    alice = await login(app, 'alice@example.com');
    bob = await login(app, 'bob@example.com');
  });
  afterAll(async () => {
    await app.close();
  });

  describe('auth', () => {
    it('registers, signs in and stores a bcrypt hash (cost >= 12)', async () => {
      const email = unique();
      const reg = await http(app)
        .post(`${API}/auth/register`)
        .send({
          email: `  ${email.toUpperCase()} `,
          password: 'correct-horse-battery',
          displayName: 'Neo',
        })
        .expect(201);
      expect(reg.body).toMatchObject({
        tokenType: 'Bearer',
        expiresIn: 86400,
        user: { email, displayName: 'Neo', historyConsent: false },
      });
      const [row] = await db.query<{ password_hash: string }[]>(
        'SELECT password_hash FROM app_user WHERE email=$1',
        [email],
      );
      expect(row?.password_hash).toMatch(/^\$2[aby]\$1[2-9]\$/);

      await http(app)
        .post(`${API}/auth/login`)
        .send({ email, password: 'correct-horse-battery' })
        .expect(200);
    });

    it('rejects a duplicate e-mail with 409', async () => {
      const res = await http(app)
        .post(`${API}/auth/register`)
        .send({ email: 'ALICE@example.com', password: 'correct-horse-battery' })
        .expect(409);
      expect(res.body.code).toBe('EMAIL_ALREADY_REGISTERED');
    });

    it('validates input with field errors (422)', async () => {
      const res = await http(app)
        .post(`${API}/auth/register`)
        .send({ email: 'nope', password: 'short', extra: 1 })
        .expect(422);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      const fields = (res.body.errors as { field: string }[]).map((e) => e.field);
      expect(fields).toEqual(expect.arrayContaining(['email', 'password', 'extra']));
    });

    it('returns the same 401 for a wrong password and an unknown e-mail', async () => {
      const a = await http(app)
        .post(`${API}/auth/login`)
        .send({ email: 'alice@example.com', password: 'wrong-password' })
        .expect(401);
      const b = await http(app)
        .post(`${API}/auth/login`)
        .send({ email: 'ghost@example.com', password: 'wrong-password' })
        .expect(401);
      expect(a.body.code).toBe('INVALID_CREDENTIALS');
      expect(b.body.detail).toBe(a.body.detail);
    });

    it('locks the login after 5 failures (429 + Retry-After)', async () => {
      const email = unique();
      await http(app)
        .post(`${API}/auth/register`)
        .send({ email, password: 'correct-horse-battery' })
        .expect(201);
      for (let i = 0; i < 5; i++) {
        await http(app)
          .post(`${API}/auth/login`)
          .send({ email, password: 'bad-password-x' })
          .expect(401);
      }
      const res = await http(app)
        .post(`${API}/auth/login`)
        .send({ email, password: 'correct-horse-battery' })
        .expect(429);
      expect(res.body.code).toBe('RATE_LIMITED');
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    });

    it('logout revokes the token', async () => {
      const token = await login(app, 'carol@example.com');
      await http(app).get(`${API}/users/me`).set(bearer(token)).expect(200);
      await http(app).post(`${API}/auth/logout`).set(bearer(token)).expect(204);
      await http(app).get(`${API}/users/me`).set(bearer(token)).expect(401);
    });

    it('rejects a tampered token', async () => {
      const res = await http(app)
        .get(`${API}/users/me`)
        .set(bearer(`${alice}x`))
        .expect(401);
      expect(res.body.code).toBe('UNAUTHENTICATED');
    });
  });

  describe('profile', () => {
    it('updates the name and consent, then deletes history and the account', async () => {
      const email = unique();
      const reg = await http(app)
        .post(`${API}/auth/register`)
        .send({ email, password: 'correct-horse-battery' })
        .expect(201);
      const token = reg.body.accessToken as string;

      const patched = await http(app)
        .patch(`${API}/users/me`)
        .set(bearer(token))
        .send({ displayName: 'Trinity', historyConsent: true })
        .expect(200);
      expect(patched.body).toMatchObject({ displayName: 'Trinity', historyConsent: true });

      await http(app).patch(`${API}/users/me`).set(bearer(token)).send({}).expect(422);
      await http(app).delete(`${API}/users/me/history`).set(bearer(token)).expect(204);
      await http(app).delete(`${API}/users/me`).set(bearer(token)).expect(204);
      await http(app).get(`${API}/users/me`).set(bearer(token)).expect(401);
      const rows = await db.query<unknown[]>('SELECT 1 FROM app_user WHERE email=$1', [email]);
      expect(rows).toHaveLength(0);
    });
  });

  describe('quiz -> playlist -> rating', () => {
    it('runs the whole flow and keeps data private', async () => {
      const quiz = await http(app).get(`${API}/quiz`).set(bearer(alice)).expect(200);
      expect(quiz.body.questions[0]).toMatchObject({ questionId: 1, position: 1 });
      expect(quiz.body.questions[0].options[0]).toEqual({ optionId: 1, label: expect.any(String) });

      const session = await http(app)
        .post(`${API}/quiz-sessions`)
        .set(bearer(alice))
        .send({ answers: ANSWERS })
        .expect(201);
      expect(session.body).toMatchObject({ familiarWeight: 0.5, answerCount: 4 });
      const sessionId = session.body.sessionId as number;

      const created = await http(app)
        .post(`${API}/quiz-sessions/${sessionId}/playlists`)
        .set(bearer(alice))
        .send({ limit: 5 })
        .expect(201);
      const playlist = created.body;
      expect(playlist.items).toHaveLength(5);
      expect(playlist.items[0].position).toBe(1);
      expect(playlist.items[0].matchedTags.length).toBeGreaterThan(0);
      expect(playlist.limitationNotice).toBeNull();
      const scores = (playlist.items as { score: number }[]).map((i) => i.score);
      expect([...scores].sort((a, b) => b - a)).toEqual(scores);

      const fetched = await http(app)
        .get(`${API}/playlists/${playlist.playlistId}`)
        .set(bearer(alice))
        .expect(200);
      expect(fetched.body).toEqual(playlist);

      const list = await http(app).get(`${API}/playlists?limit=1`).set(bearer(alice)).expect(200);
      expect(list.body.items).toHaveLength(1);
      expect(list.body.items[0]).toMatchObject({ playlistId: playlist.playlistId, trackCount: 5 });

      const rated = await http(app)
        .put(`${API}/playlists/${playlist.playlistId}/rating`)
        .set(bearer(alice))
        .send({ moodFitRating: 4 })
        .expect(200);
      expect(rated.body).toMatchObject({ playlistId: playlist.playlistId, moodFitRating: 4 });
      await http(app)
        .put(`${API}/playlists/${playlist.playlistId}/rating`)
        .set(bearer(alice))
        .send({ moodFitRating: 6 })
        .expect(422);

      // another user sees neither the session nor the playlist
      await http(app).get(`${API}/playlists/${playlist.playlistId}`).set(bearer(bob)).expect(404);
      await http(app)
        .post(`${API}/quiz-sessions/${sessionId}/playlists`)
        .set(bearer(bob))
        .send({})
        .expect(404);
      await http(app)
        .put(`${API}/playlists/${playlist.playlistId}/rating`)
        .set(bearer(bob))
        .send({ moodFitRating: 1 })
        .expect(404);

      const [done] = await db.query<{ completed_at: Date | null }[]>(
        'SELECT completed_at FROM quiz_session WHERE session_id=$1',
        [sessionId],
      );
      expect(done?.completed_at).not.toBeNull();
    });

    it('pages through playlists with the cursor', async () => {
      const first = await http(app).get(`${API}/playlists?limit=1`).set(bearer(alice)).expect(200);
      expect(first.body.nextCursor).toEqual(expect.any(String));
      const second = await http(app)
        .get(`${API}/playlists?limit=1&cursor=${first.body.nextCursor as string}`)
        .set(bearer(alice))
        .expect(200);
      expect(second.body.items[0].playlistId).toBeLessThan(first.body.items[0].playlistId);
      await http(app).get(`${API}/playlists?cursor=garbage`).set(bearer(alice)).expect(422);
      await http(app).get(`${API}/playlists?limit=0`).set(bearer(alice)).expect(422);
    });

    it('rejects an incomplete quiz and a foreign option', async () => {
      const incomplete = await http(app)
        .post(`${API}/quiz-sessions`)
        .set(bearer(alice))
        .send({ answers: ANSWERS.slice(0, 2) })
        .expect(422);
      expect(incomplete.body.code).toBe('QUIZ_INCOMPLETE');
      const wrong = await http(app)
        .post(`${API}/quiz-sessions`)
        .set(bearer(alice))
        .send({ answers: [{ questionId: 1, optionId: 5 }, ...ANSWERS.slice(1)] })
        .expect(422);
      expect(wrong.body.code).toBe('VALIDATION_ERROR');
      await http(app)
        .post(`${API}/quiz-sessions`)
        .set(bearer(alice))
        .send({ familiarWeight: 2, answers: ANSWERS })
        .expect(422);
    });

    it('validates path ids and playlist limits', async () => {
      await http(app).get(`${API}/playlists/abc`).set(bearer(alice)).expect(422);
      await http(app).get(`${API}/playlists/999999`).set(bearer(alice)).expect(404);
      const session = await http(app)
        .post(`${API}/quiz-sessions`)
        .set(bearer(alice))
        .send({ answers: ANSWERS })
        .expect(201);
      await http(app)
        .post(`${API}/quiz-sessions/${session.body.sessionId}/playlists`)
        .set(bearer(alice))
        .send({ limit: 51 })
        .expect(422);
    });

    it('explains when fewer tracks than requested match', async () => {
      const session = await http(app)
        .post(`${API}/quiz-sessions`)
        .set(bearer(alice))
        .send({ answers: ANSWERS })
        .expect(201);
      const res = await http(app)
        .post(`${API}/quiz-sessions/${session.body.sessionId}/playlists`)
        .set(bearer(alice))
        .send({ limit: 50 })
        .expect(201);
      expect(res.body.items.length).toBeLessThan(50);
      expect(res.body.limitationNotice).toContain('matched your mood');
    });
  });

  describe('catalogue', () => {
    it('returns track and artist details', async () => {
      const track = await http(app).get(`${API}/tracks/1`).set(bearer(alice)).expect(200);
      expect(track.body).toMatchObject({
        trackId: 1,
        artist: { artistId: expect.any(Number), name: expect.any(String) },
      });
      expect(Array.isArray(track.body.genres)).toBe(true);
      expect(Array.isArray(track.body.embeds)).toBe(true);
      expect(track.body).toHaveProperty('lyrics');
      const artist = await http(app)
        .get(`${API}/artists/${track.body.artist.artistId}`)
        .set(bearer(alice))
        .expect(200);
      expect(artist.body.tracks.length).toBeGreaterThan(0);
      await http(app).get(`${API}/tracks/9999`).set(bearer(alice)).expect(404);
      await http(app).get(`${API}/artists/9999`).set(bearer(alice)).expect(404);
    });
  });

  describe('listening events and feed', () => {
    it('refuses events without consent (403) and an empty feed', async () => {
      const res = await http(app)
        .post(`${API}/listening-events`)
        .set(bearer(bob))
        .send({ trackId: 1, listenedSeconds: 10 })
        .expect(403);
      expect(res.body.code).toBe('HISTORY_CONSENT_REQUIRED');
      const feed = await http(app).get(`${API}/feed`).set(bearer(bob)).expect(200);
      expect(feed.body).toEqual({ items: [], nextCursor: null });
    });

    it('stores an event once per Idempotency-Key and shows facts in the feed', async () => {
      const key = `key-${Date.now()}-abcdef`;
      const send = () =>
        http(app)
          .post(`${API}/listening-events`)
          .set(bearer(alice))
          .set('Idempotency-Key', key)
          .send({ trackId: 9, listenedSeconds: 42 });
      const first = await send().expect(201);
      const second = await send().expect(201);
      expect(second.body).toEqual(first.body);
      const [{ n }] = await db.query<{ n: number }[]>(
        'SELECT count(*) AS n FROM listening_event WHERE event_id=$1',
        [first.body.eventId],
      );
      expect(n).toBe(1);

      const feed = await http(app).get(`${API}/feed?limit=1`).set(bearer(alice)).expect(200);
      expect(feed.body.items.length).toBeGreaterThan(0);
      expect(feed.body.items[0]).toMatchObject({
        factId: expect.any(Number),
        source: { name: expect.any(String), url: expect.stringMatching(/^https?:/) },
      });
      if (feed.body.nextCursor) {
        const next = await http(app)
          .get(`${API}/feed?limit=1&cursor=${feed.body.nextCursor as string}`)
          .set(bearer(alice))
          .expect(200);
        expect(next.body.items[0].factId).not.toBe(feed.body.items[0].factId);
      }
    });

    it('validates events and ownership', async () => {
      await http(app)
        .post(`${API}/listening-events`)
        .set(bearer(alice))
        .send({ trackId: 1 })
        .expect(422);
      await http(app)
        .post(`${API}/listening-events`)
        .set(bearer(alice))
        .send({ trackId: 9999, listenedSeconds: 1 })
        .expect(404);
      await http(app)
        .post(`${API}/listening-events`)
        .set(bearer(alice))
        .send({ trackId: 1, playlistId: 999999, listenedSeconds: 1 })
        .expect(404);
    });
  });

  describe('errors', () => {
    it('answers unknown routes with a problem body and echoes the request id', async () => {
      const res = await http(app)
        .get(`${API}/nope`)
        .set(bearer(alice))
        .set('X-Request-Id', 'trace-1234-abcd')
        .expect(404);
      expect(res.headers['x-request-id']).toBe('trace-1234-abcd');
      expect(res.body).toMatchObject({ code: 'NOT_FOUND', traceId: 'trace-1234-abcd' });
    });

    it('does not leak internals on malformed JSON', async () => {
      const res = await http(app)
        .post(`${API}/auth/login`)
        .set('Content-Type', 'application/json')
        .send('{bad')
        .expect(422);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(JSON.stringify(res.body)).not.toMatch(/SyntaxError|at /);
    });
  });
});
