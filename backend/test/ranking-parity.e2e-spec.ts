import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { API, bearer, createApp, dataSourceOf, http, login } from './helpers';

interface Row {
  position: number;
  track_id: number;
  score: number;
  is_familiar: boolean;
}

/**
 * The TypeScript ranking (used by the API) must give exactly the same playlist as the SQL function
 * generate_playlist (kept in the database as the reference implementation).
 */
describe('ranking parity: TypeScript service vs SQL generate_playlist', () => {
  let app: INestApplication;
  let db: DataSource;

  beforeAll(async () => {
    app = await createApp();
    db = dataSourceOf(app);
  });
  afterAll(async () => {
    await app.close();
  });

  const combos = [
    { name: 'calm evening', answers: [1, 5, 9, 13] },
    { name: 'angry and fast', answers: [4, 8, 12, 16] },
    { name: 'focused mid', answers: [2, 6, 10, 14] },
    { name: 'uplifted', answers: [3, 7, 11, 15] },
  ];
  const weights = [0, 0.2, 0.5, 0.85, 1];

  it.each(combos.flatMap((c) => weights.map((w) => ({ ...c, w }))))(
    '$name, familiarWeight=$w',
    async ({ answers, w }) => {
      const email = 'alice@example.com'; // alice has listening history, so heard/new tracks are mixed
      const token = await login(app, email);
      const body = {
        familiarWeight: w,
        answers: answers.map((optionId, i) => ({ questionId: i + 1, optionId })),
      };
      const session = await http(app)
        .post(`${API}/quiz-sessions`)
        .set(bearer(token))
        .send(body)
        .expect(201);
      const api = await http(app)
        .post(`${API}/quiz-sessions/${session.body.sessionId}/playlists`)
        .set(bearer(token))
        .send({ limit: 12 })
        .expect(201);

      // reference: the SQL function on the same session
      const [{ id }] = await db.query<{ id: number }[]>('SELECT generate_playlist($1, 12) AS id', [
        session.body.sessionId,
      ]);
      const reference = await db.query<Row[]>(
        'SELECT position, track_id, score, is_familiar FROM playlist_item WHERE playlist_id=$1 ORDER BY position',
        [id],
      );

      const fromApi = (
        api.body.items as {
          position: number;
          trackId: number;
          score: number;
          isFamiliar: boolean;
        }[]
      ).map((i) => ({
        position: i.position,
        track_id: i.trackId,
        score: i.score,
        is_familiar: i.isFamiliar,
      }));
      expect(fromApi).toEqual(reference);
      expect(fromApi.length).toBeGreaterThan(0);
    },
  );
});
