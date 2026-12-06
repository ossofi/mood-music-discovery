import { Column, Entity, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'playlist' })
export class PlaylistEntity {
  @PrimaryGeneratedColumn('identity', {
    name: 'playlist_id',
    type: 'bigint',
    generatedIdentity: 'ALWAYS',
  })
  playlistId!: number;

  @Column({ name: 'session_id', type: 'bigint' })
  sessionId!: number;

  @Column({ name: 'familiar_weight', type: 'numeric', precision: 3, scale: 2 })
  familiarWeight!: number;

  @Column({ name: 'requested_limit', type: 'smallint' })
  requestedLimit!: number;

  @Column({ name: 'generated_at', type: 'timestamptz', insert: false, update: false })
  generatedAt!: Date;

  @Column({ name: 'mood_fit_rating', type: 'smallint', nullable: true })
  moodFitRating!: number | null;

  @Column({ name: 'rated_at', type: 'timestamptz', nullable: true })
  ratedAt!: Date | null;
}

@Entity({ name: 'playlist_item' })
export class PlaylistItemEntity {
  @PrimaryColumn({ name: 'playlist_id', type: 'bigint' })
  playlistId!: number;

  @PrimaryColumn({ type: 'smallint' })
  position!: number;

  @Column({ name: 'track_id', type: 'bigint' })
  trackId!: number;

  @Column({ type: 'numeric', precision: 8, scale: 4 })
  score!: number;

  @Column({ name: 'is_familiar', type: 'boolean' })
  isFamiliar!: boolean;
}

@Entity({ name: 'listening_event' })
export class ListeningEventEntity {
  @PrimaryGeneratedColumn('identity', {
    name: 'event_id',
    type: 'bigint',
    generatedIdentity: 'ALWAYS',
  })
  eventId!: number;

  @Column({ name: 'user_id', type: 'bigint' })
  userId!: number;

  @Column({ name: 'track_id', type: 'bigint' })
  trackId!: number;

  @Column({ name: 'playlist_id', type: 'bigint', nullable: true })
  playlistId!: number | null;

  @Column({ name: 'started_at', type: 'timestamptz', insert: false, update: false })
  startedAt!: Date;

  @Column({ name: 'listened_seconds', type: 'integer' })
  listenedSeconds!: number;
}
