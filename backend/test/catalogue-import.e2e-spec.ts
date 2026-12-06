import { DataSource } from 'typeorm';
import { TypeOrmCatalogueStore } from '../src/catalogue-import/catalogue.store.typeorm';
import { CatalogueImporter } from '../src/catalogue-import/importer.service';
import {
  DeezerSource,
  MusicBrainzSource,
  PopularitySource,
  WikipediaSource,
} from '../src/catalogue-import/ports';

import { loadConfig } from '../src/config/load-config';
import { buildDataSourceOptions } from '../src/database/data-source.options';
import { useTestEnvironment } from './helpers';

const BAND = 'E2E Import Band';
const ARTIST_MBID = '11111111-1111-4111-8111-111111111111';
const REC_MBID = '22222222-2222-4222-8222-222222222222';

/** The importer's own code and SQL run against the real database; only the three web services are replaced. */
describe('catalogue importer on PostgreSQL', () => {
  let ds: DataSource;
  const popularity: PopularitySource = { topRecordings: async () => [REC_MBID] };
  const musicBrainz: MusicBrainzSource = {
    recording: async () => ({
      mbid: REC_MBID,
      title: 'Midnight Static',
      artist: BAND,
      artistMbid: ARTIST_MBID,
      releaseYear: 1999,
      durationSec: 215,
      tags: [
        { name: 'melancholy', count: 5 },
        { name: 'dark', count: 2 },
      ],
    }),
    artist: async () => ({
      country: 'GB',
      formedYear: 1991,
      tags: [{ name: 'blues rock', count: 4 }],
    }),
  };
  const wikipedia: WikipediaSource = {
    artistSummary: async () => ({
      text: 'E2E Import Band is a band used by the integration tests.',
      url: 'https://en.wikipedia.org/wiki/E2E_Import_Band',
    }),
  };
  const deezer: DeezerSource = { findTrackId: async () => 987654321 };
  const log = { info: () => undefined, warn: () => undefined };
  const run = () =>
    new CatalogueImporter(
      popularity,
      musicBrainz,
      wikipedia,
      deezer,
      new TypeOrmCatalogueStore(ds),
      log,
    ).run({
      genres: ['rock'],
      perGenre: 5,
      dryRun: false,
    });

  const clean = async () => {
    await ds.query(
      `DELETE FROM track WHERE artist_id IN (SELECT artist_id FROM artist WHERE name = $1)`,
      [BAND],
    );
    await ds.query(`DELETE FROM artist WHERE name = $1`, [BAND]);
  };

  beforeAll(async () => {
    useTestEnvironment();
    ds = await new DataSource(buildDataSourceOptions(loadConfig(process.env))).initialize();
    await clean();
  });
  afterAll(async () => {
    await clean();
    await ds.destroy();
  });

  it('creates the artist, track, tags, genres and fact', async () => {
    expect(await run()).toMatchObject({ imported: 1, failed: 0 });
    const [row] = await ds.query(
      `SELECT a.origin_country, a.formed_year, t.release_year, t.duration_sec, t.deezer_track_id::int AS deezer, t.mbid::text AS mbid
         FROM artist a JOIN track t USING (artist_id) WHERE a.name = $1`,
      [BAND],
    );
    expect(row).toMatchObject({
      origin_country: 'GB',
      formed_year: 1991,
      release_year: 1999,
      duration_sec: 215,
      deezer: 987654321,
      mbid: REC_MBID,
    });
    const tags = await ds.query(
      `SELECT m.code, tt.weight FROM track_tag tt JOIN mood_tag m USING (tag_id) JOIN track t USING (track_id)
         JOIN artist a USING (artist_id) WHERE a.name = $1 ORDER BY m.code`,
      [BAND],
    );
    expect(tags.map((t: { code: string }) => t.code)).toEqual(['dark', 'melancholic']);
    const genres = await ds.query(
      `SELECT g.code FROM artist_genre ag JOIN genre g USING (genre_id) JOIN artist a USING (artist_id) WHERE a.name = $1 ORDER BY 1`,
      [BAND],
    );
    expect(genres.map((g: { code: string }) => g.code)).toEqual(['blues', 'rock']);
    const facts = await ds.query(
      `SELECT f.source_url FROM track_fact f JOIN artist a USING (artist_id) WHERE a.name = $1`,
      [BAND],
    );
    expect(facts).toHaveLength(1);
    const lyrics = await ds.query(
      `SELECT l.url, s.name FROM lyric_access l JOIN data_source s USING (source_id)
         JOIN track t USING (track_id) JOIN artist a USING (artist_id) WHERE a.name = $1`,
      [BAND],
    );
    expect(lyrics).toHaveLength(1);
    expect(lyrics[0].name).toBe('Genius');
    expect(lyrics[0].url).toMatch(/^https:\/\/genius\.com\/search\?q=/);
  });

  it('running it again changes nothing (no duplicates)', async () => {
    await run();
    const count = (sql: string) => ds.query(sql, [BAND]).then((r) => Number(r[0].n));
    expect(await count(`SELECT count(*) AS n FROM artist WHERE name = $1`)).toBe(1);
    expect(
      await count(
        `SELECT count(*) AS n FROM track t JOIN artist a USING (artist_id) WHERE a.name = $1`,
      ),
    ).toBe(1);
    expect(
      await count(
        `SELECT count(*) AS n FROM track_tag tt JOIN track t USING (track_id) JOIN artist a USING (artist_id) WHERE a.name = $1`,
      ),
    ).toBe(2);
    expect(
      await count(
        `SELECT count(*) AS n FROM track_fact f JOIN artist a USING (artist_id) WHERE a.name = $1`,
      ),
    ).toBe(1);
  });

  it('imported tracks can be found by the playlist generator', async () => {
    const rows = await ds.query(
      `SELECT count(*)::int AS n FROM track t JOIN artist a USING (artist_id) JOIN track_tag tt USING (track_id)
         JOIN mood_tag m USING (tag_id) WHERE a.name = $1 AND m.code = 'melancholic' AND tt.weight > 0.5`,
      [BAND],
    );
    expect(rows[0].n).toBe(1);
  });
});
