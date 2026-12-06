import { DataSource, EntityManager } from 'typeorm';
import { CatalogueStore } from './ports';
import { TrackToSave } from './types';

const FACT_TYPE = 'history';
const TAG_SOURCE = 'MusicBrainz';
const FACT_SOURCE = 'Wikipedia';
const LYRICS_SOURCE = 'Genius';

/** Writes imported data with plain SQL (upserts). Everything for one track is one transaction. */
export class TypeOrmCatalogueStore extends CatalogueStore {
  constructor(private readonly dataSource: DataSource) {
    super();
  }

  saveTrack(input: TrackToSave): Promise<{ trackId: number; created: boolean }> {
    return this.dataSource.transaction(async (tx) => {
      const artistId = await this.upsertArtist(tx, input);
      await this.linkGenres(tx, artistId, input.genres);
      const { trackId, created } = await this.upsertTrack(tx, artistId, input);
      await this.replaceTags(tx, trackId, input);
      await this.addFact(tx, artistId, input);
      await this.addLyricsLink(tx, trackId, input);
      return { trackId, created };
    });
  }

  private async upsertArtist(tx: EntityManager, input: TrackToSave): Promise<number> {
    const { name, mbid, country, formedYear } = input.artist;
    const rows = await tx.query<{ artist_id: number }[]>(
      `SELECT artist_id FROM artist WHERE ($1::uuid IS NOT NULL AND mbid = $1) OR lower(name) = lower($2)
        ORDER BY (mbid = $1) DESC NULLS LAST, artist_id LIMIT 1`,
      [mbid, name],
    );
    const found = rows[0];
    if (found) {
      await tx.query(
        `UPDATE artist SET mbid = coalesce(mbid, $2), origin_country = coalesce(origin_country, $3),
                           formed_year = coalesce(formed_year, $4) WHERE artist_id = $1`,
        [found.artist_id, mbid, country, formedYear],
      );
      return found.artist_id;
    }
    const [created] = await tx.query<{ artist_id: number }[]>(
      `INSERT INTO artist(name, mbid, origin_country, formed_year) VALUES ($1, $2, $3, $4) RETURNING artist_id`,
      [name, mbid, country, formedYear],
    );
    return (created as { artist_id: number }).artist_id;
  }

  private async linkGenres(tx: EntityManager, artistId: number, genres: string[]): Promise<void> {
    await tx.query(
      `INSERT INTO artist_genre(artist_id, genre_id)
       SELECT $1, genre_id FROM genre WHERE code = ANY($2::text[]) ON CONFLICT DO NOTHING`,
      [artistId, genres],
    );
  }

  private async upsertTrack(
    tx: EntityManager,
    artistId: number,
    input: TrackToSave,
  ): Promise<{ trackId: number; created: boolean }> {
    const { title, releaseYear, durationSec, mbid, deezerId } = input.track;
    // a recording id may belong to only one track: if another row has it, leave the id out
    const taken = mbid
      ? await tx.query<unknown[]>(
          `SELECT 1 FROM track WHERE mbid = $1 AND NOT (artist_id = $2 AND title = $3 AND release_year IS NOT DISTINCT FROM $4)`,
          [mbid, artistId, title, releaseYear],
        )
      : [];
    const safeMbid = taken.length > 0 ? null : mbid;
    const [row] = await tx.query<{ track_id: number; created: boolean }[]>(
      `INSERT INTO track(artist_id, title, release_year, duration_sec, mbid, deezer_track_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT ON CONSTRAINT ux_track_artist_title_year DO UPDATE
         SET duration_sec = coalesce(track.duration_sec, EXCLUDED.duration_sec),
             mbid = coalesce(track.mbid, EXCLUDED.mbid),
             deezer_track_id = coalesce(track.deezer_track_id, EXCLUDED.deezer_track_id)
       RETURNING track_id, (xmax = 0) AS created`,
      [artistId, title, releaseYear, durationSec, safeMbid, deezerId],
    );
    const saved = row as { track_id: number; created: boolean };
    return { trackId: saved.track_id, created: saved.created };
  }

  private async replaceTags(tx: EntityManager, trackId: number, input: TrackToSave): Promise<void> {
    await tx.query(
      `DELETE FROM track_tag WHERE track_id = $1 AND source_id = (SELECT source_id FROM data_source WHERE name = $2)`,
      [trackId, TAG_SOURCE],
    );
    await tx.query(
      `INSERT INTO track_tag(track_id, tag_id, source_id, weight)
       SELECT $1, t.tag_id, (SELECT source_id FROM data_source WHERE name = $2), x.weight
         FROM unnest($3::text[], $4::numeric[]) AS x(code, weight) JOIN mood_tag t ON t.code = x.code`,
      [trackId, TAG_SOURCE, input.tags.map((t) => t.tag), input.tags.map((t) => t.weight)],
    );
  }

  /** Link to a licensed lyrics provider (search page). Full lyrics are never stored. */
  private async addLyricsLink(
    tx: EntityManager,
    trackId: number,
    input: TrackToSave,
  ): Promise<void> {
    const query = encodeURIComponent(`${input.artist.name} ${input.track.title}`);
    await tx.query(
      `INSERT INTO lyric_access(track_id, source_id, url)
       SELECT $1, s.source_id, $2 FROM data_source s WHERE s.name = $3
       ON CONFLICT (track_id) DO NOTHING`,
      [trackId, `https://genius.com/search?q=${query}`, LYRICS_SOURCE],
    );
  }

  private async addFact(tx: EntityManager, artistId: number, input: TrackToSave): Promise<void> {
    if (!input.fact) return;
    await tx.query(
      `INSERT INTO track_fact(artist_id, fact_type, fact_text, source_id, source_url)
       SELECT $1, $2, $3, s.source_id, $4 FROM data_source s
        WHERE s.name = $5
          AND NOT EXISTS (SELECT 1 FROM track_fact f WHERE f.artist_id = $1 AND f.source_id = s.source_id)`,
      [artistId, FACT_TYPE, input.fact.text, input.fact.url, FACT_SOURCE],
    );
  }
}
