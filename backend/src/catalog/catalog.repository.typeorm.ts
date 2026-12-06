import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { FactType } from '../common/constants';
import {
  ArtistRecord,
  CatalogRepository,
  FactRecord,
  RelatedGenreRecord,
  TrackRecord,
} from './catalog.repository';

interface FactRow {
  fact_id: string;
  fact_type: FactType;
  fact_text: string;
  source_name: string;
  source_url: string;
}

const toFact = (row: FactRow): FactRecord => ({
  factId: Number(row.fact_id),
  factType: row.fact_type,
  text: row.fact_text,
  source: { name: row.source_name, url: row.source_url },
});

const FACT_SELECT = `SELECT f.fact_id, f.fact_type, f.fact_text, s.name AS source_name, f.source_url
                       FROM track_fact f JOIN data_source s ON s.source_id = f.source_id`;

@Injectable()
export class TypeOrmCatalogRepository extends CatalogRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {
    super();
  }

  async trackExists(trackId: number): Promise<boolean> {
    const rows = await this.dataSource.query<unknown[]>('SELECT 1 FROM track WHERE track_id = $1', [
      trackId,
    ]);
    return rows.length > 0;
  }

  async findTrack(trackId: number): Promise<TrackRecord | null> {
    const [track] = await this.dataSource.query<
      {
        track_id: string;
        title: string;
        release_year: number | null;
        artist_id: string;
        artist_name: string;
        spotify_track_id: string | null;
        deezer_track_id: string | null;
      }[]
    >(
      `SELECT t.track_id, t.title, t.release_year, t.artist_id, a.name AS artist_name,
              t.spotify_track_id, t.deezer_track_id
         FROM track t JOIN artist a ON a.artist_id = t.artist_id
        WHERE t.track_id = $1`,
      [trackId],
    );
    if (!track) return null;
    const artistId = Number(track.artist_id);

    const [genres, tags, facts, related, lyrics] = await Promise.all([
      this.genresOf(artistId),
      this.dataSource.query<{ label: string }[]>(
        `SELECT mt.label FROM v_track_tag_best tb JOIN mood_tag mt ON mt.tag_id = tb.tag_id
          WHERE tb.track_id = $1 ORDER BY tb.weight DESC, mt.label`,
        [trackId],
      ),
      this.dataSource.query<FactRow[]>(
        `${FACT_SELECT} WHERE f.track_id = $1 OR f.artist_id = $2 ORDER BY f.fact_id`,
        [trackId, artistId],
      ),
      this.relatedGenresOf(artistId),
      this.dataSource.query<{ url: string; excerpt: string | null; source: string }[]>(
        `SELECT la.url, la.excerpt, ds.name AS source
           FROM lyric_access la JOIN data_source ds ON ds.source_id = la.source_id
          WHERE la.track_id = $1`,
        [trackId],
      ),
    ]);

    return {
      trackId: Number(track.track_id),
      title: track.title,
      releaseYear: track.release_year,
      artist: { artistId, name: track.artist_name },
      spotifyTrackId: track.spotify_track_id,
      deezerTrackId: track.deezer_track_id === null ? null : Number(track.deezer_track_id),
      genres,
      tags: tags.map((t) => t.label),
      facts: facts.map(toFact),
      relatedGenres: related,
      lyrics: lyrics[0] ?? null,
    };
  }

  async findArtist(artistId: number): Promise<ArtistRecord | null> {
    const [artist] = await this.dataSource.query<
      {
        artist_id: string;
        name: string;
        origin_country: string | null;
        formed_year: number | null;
      }[]
    >('SELECT artist_id, name, origin_country, formed_year FROM artist WHERE artist_id = $1', [
      artistId,
    ]);
    if (!artist) return null;

    const [genres, facts, tracks] = await Promise.all([
      this.genresOf(artistId),
      this.dataSource.query<FactRow[]>(`${FACT_SELECT} WHERE f.artist_id = $1 ORDER BY f.fact_id`, [
        artistId,
      ]),
      this.dataSource.query<{ track_id: string; title: string; release_year: number | null }[]>(
        'SELECT track_id, title, release_year FROM track WHERE artist_id = $1 ORDER BY release_year, track_id',
        [artistId],
      ),
    ]);

    return {
      artistId: Number(artist.artist_id),
      name: artist.name,
      originCountry: artist.origin_country,
      formedYear: artist.formed_year,
      genres,
      facts: facts.map(toFact),
      tracks: tracks.map((t) => ({
        trackId: Number(t.track_id),
        title: t.title,
        releaseYear: t.release_year,
      })),
    };
  }

  private async genresOf(artistId: number): Promise<string[]> {
    const rows = await this.dataSource.query<{ name: string }[]>(
      `SELECT g.name FROM artist_genre ag JOIN genre g ON g.genre_id = ag.genre_id
        WHERE ag.artist_id = $1 ORDER BY g.name`,
      [artistId],
    );
    return rows.map((r) => r.name);
  }

  private relatedGenresOf(artistId: number): Promise<RelatedGenreRecord[]> {
    return this.dataSource
      .query<
        {
          genre: string;
          relation_type: RelatedGenreRecord['relationType'];
          related_genre: string;
        }[]
      >(
        `SELECT genre, relation_type, related_genre FROM v_artist_related_genres
          WHERE artist_id = $1 ORDER BY genre, relation_type, related_genre`,
        [artistId],
      )
      .then((rows) =>
        rows.map((r) => ({
          genre: r.genre,
          relationType: r.relation_type,
          relatedGenre: r.related_genre,
        })),
      );
  }
}
