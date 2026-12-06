import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { PlaylistEntity, PlaylistItemEntity, QuizSessionEntity } from '../database/entities';
import {
  NewPlaylist,
  PlaylistItemRecord,
  PlaylistRecord,
  PlaylistsRepository,
  PlaylistSummaryRecord,
  RatingRecord,
  SessionRecord,
} from './playlists.repository';
import { Candidate } from './ranking';

interface ItemRow {
  position: number;
  track_id: string;
  title: string;
  artist_id: string;
  artist_name: string;
  release_year: number | null;
  score: string;
  is_familiar: boolean;
  matched_tags: string[];
}

@Injectable()
export class TypeOrmPlaylistsRepository extends PlaylistsRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {
    super();
  }

  async findSession(sessionId: number, userId: number): Promise<SessionRecord | null> {
    const session = await this.dataSource
      .getRepository(QuizSessionEntity)
      .findOneBy({ sessionId, userId });
    return session
      ? { sessionId: session.sessionId, familiarWeight: session.familiarWeight }
      : null;
  }

  async countActiveQuestions(): Promise<number> {
    const [row] = await this.dataSource.query<{ n: string }[]>(
      'SELECT count(*) AS n FROM quiz_question WHERE is_active',
    );
    return Number(row?.n ?? 0);
  }

  async countAnsweredActiveQuestions(sessionId: number): Promise<number> {
    const [row] = await this.dataSource.query<{ n: string }[]>(
      `SELECT count(*) AS n
         FROM quiz_answer a JOIN quiz_question q USING (question_id)
        WHERE a.session_id = $1 AND q.is_active`,
      [sessionId],
    );
    return Number(row?.n ?? 0);
  }

  async findCandidates(sessionId: number, userId: number): Promise<Candidate[]> {
    // Weights are scaled to integers (x100 and x1000) so the ranking is exact.
    const rows = await this.dataSource.query<
      { track_id: string; tag_units: string; heard: boolean }[]
    >(
      `SELECT tb.track_id,
              sum(round(sm.weight * 100)::bigint * round(tb.weight * 1000)::bigint) AS tag_units,
              EXISTS (SELECT 1 FROM listening_event le
                       WHERE le.user_id = $2 AND le.track_id = tb.track_id) AS heard
         FROM v_session_mood sm
         JOIN v_track_tag_best tb ON tb.tag_id = sm.tag_id
        WHERE sm.session_id = $1
        GROUP BY tb.track_id`,
      [sessionId, userId],
    );
    return rows.map((r) => ({
      trackId: Number(r.track_id),
      tagUnits: Number(r.tag_units),
      heard: r.heard,
    }));
  }

  savePlaylist(input: NewPlaylist): Promise<number> {
    return this.dataSource.transaction(async (manager) => {
      const playlist = await manager.save(
        manager.create(PlaylistEntity, {
          sessionId: input.sessionId,
          familiarWeight: input.familiarWeight,
          requestedLimit: input.requestedLimit,
        }),
      );
      if (input.items.length > 0) {
        await manager.insert(
          PlaylistItemEntity,
          input.items.map((item) => ({
            playlistId: playlist.playlistId,
            position: item.position,
            trackId: item.trackId,
            score: item.score,
            isFamiliar: item.isFamiliar,
          })),
        );
      }
      await manager
        .createQueryBuilder()
        .update(QuizSessionEntity)
        .set({ completedAt: () => 'coalesce(completed_at, now())' })
        .where('session_id = :id', { id: input.sessionId })
        .execute();
      return playlist.playlistId;
    });
  }

  async findPlaylist(playlistId: number, userId: number): Promise<PlaylistRecord | null> {
    const [head] = await this.dataSource.query<
      {
        playlist_id: string;
        session_id: string;
        familiar_weight: string;
        generated_at: Date;
        requested_limit: number;
        mood_fit_rating: number | null;
      }[]
    >(
      `SELECT p.playlist_id, p.session_id, p.familiar_weight, p.generated_at,
              p.requested_limit, p.mood_fit_rating
         FROM playlist p JOIN quiz_session s ON s.session_id = p.session_id
        WHERE p.playlist_id = $1 AND s.user_id = $2`,
      [playlistId, userId],
    );
    if (!head) return null;

    const rows = await this.dataSource.query<ItemRow[]>(
      `SELECT pi.position, t.track_id, t.title, ar.artist_id, ar.name AS artist_name, t.release_year,
              pi.score, pi.is_familiar,
              coalesce(array(
                SELECT mt.label
                  FROM v_session_mood sm
                  JOIN v_track_tag_best tb ON tb.tag_id = sm.tag_id AND tb.track_id = pi.track_id
                  JOIN mood_tag mt ON mt.tag_id = sm.tag_id
                 WHERE sm.session_id = p.session_id
                 ORDER BY mt.label), '{}') AS matched_tags
         FROM playlist p
         JOIN playlist_item pi ON pi.playlist_id = p.playlist_id
         JOIN track t ON t.track_id = pi.track_id
         JOIN artist ar ON ar.artist_id = t.artist_id
        WHERE p.playlist_id = $1
        ORDER BY pi.position`,
      [playlistId],
    );

    return {
      playlistId: Number(head.playlist_id),
      sessionId: Number(head.session_id),
      familiarWeight: Number(head.familiar_weight),
      generatedAt: head.generated_at,
      requestedLimit: head.requested_limit,
      moodFitRating: head.mood_fit_rating,
      items: rows.map(toItem),
    };
  }

  async listPlaylists(
    userId: number,
    limit: number,
    beforeId?: number,
  ): Promise<PlaylistSummaryRecord[]> {
    const rows = await this.dataSource.query<
      {
        playlist_id: string;
        session_id: string;
        familiar_weight: string;
        generated_at: Date;
        track_count: string;
        mood_fit_rating: number | null;
      }[]
    >(
      `SELECT p.playlist_id, p.session_id, p.familiar_weight, p.generated_at, p.mood_fit_rating,
              (SELECT count(*) FROM playlist_item pi WHERE pi.playlist_id = p.playlist_id) AS track_count
         FROM playlist p JOIN quiz_session s ON s.session_id = p.session_id
        WHERE s.user_id = $1 AND ($2::bigint IS NULL OR p.playlist_id < $2)
        ORDER BY p.playlist_id DESC
        LIMIT $3`,
      [userId, beforeId ?? null, limit],
    );
    return rows.map((r) => ({
      playlistId: Number(r.playlist_id),
      sessionId: Number(r.session_id),
      familiarWeight: Number(r.familiar_weight),
      generatedAt: r.generated_at,
      trackCount: Number(r.track_count),
      moodFitRating: r.mood_fit_rating,
    }));
  }

  async rate(playlistId: number, userId: number, rating: number): Promise<RatingRecord | null> {
    const rows = await this.dataSource.query<[{ rated_at: Date }[], number]>(
      `UPDATE playlist p SET mood_fit_rating = $3, rated_at = now()
         FROM quiz_session s
        WHERE p.playlist_id = $1 AND s.session_id = p.session_id AND s.user_id = $2
        RETURNING p.rated_at`,
      [playlistId, userId, rating],
    );
    const updated = rows[0]?.[0];
    return updated ? { playlistId, moodFitRating: rating, ratedAt: updated.rated_at } : null;
  }
}

function toItem(row: ItemRow): PlaylistItemRecord {
  return {
    position: row.position,
    trackId: Number(row.track_id),
    title: row.title,
    artist: { artistId: Number(row.artist_id), name: row.artist_name },
    releaseYear: row.release_year,
    score: Number(row.score),
    isFamiliar: row.is_familiar,
    matchedTags: row.matched_tags,
  };
}
