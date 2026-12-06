import { Candidate, RankedTrack } from './ranking';

export interface SessionRecord {
  sessionId: number;
  familiarWeight: number;
}

export interface NewPlaylist {
  sessionId: number;
  familiarWeight: number;
  requestedLimit: number;
  items: RankedTrack[];
}

export interface PlaylistItemRecord {
  position: number;
  trackId: number;
  title: string;
  artist: { artistId: number; name: string };
  releaseYear: number | null;
  score: number;
  isFamiliar: boolean;
  matchedTags: string[];
}

export interface PlaylistRecord {
  playlistId: number;
  sessionId: number;
  familiarWeight: number;
  generatedAt: Date;
  requestedLimit: number;
  moodFitRating: number | null;
  items: PlaylistItemRecord[];
}

export interface PlaylistSummaryRecord {
  playlistId: number;
  sessionId: number;
  familiarWeight: number;
  generatedAt: Date;
  trackCount: number;
  moodFitRating: number | null;
}

export interface RatingRecord {
  playlistId: number;
  moodFitRating: number;
  ratedAt: Date;
}

export abstract class PlaylistsRepository {
  /** A session of this user; `null` for unknown sessions and sessions of other users. */
  abstract findSession(sessionId: number, userId: number): Promise<SessionRecord | null>;
  abstract countActiveQuestions(): Promise<number>;
  abstract countAnsweredActiveQuestions(sessionId: number): Promise<number>;
  /** Tracks sharing at least one mood tag with the session, with their exact tag score. */
  abstract findCandidates(sessionId: number, userId: number): Promise<Candidate[]>;
  /** Stores the playlist with its items and marks the session completed, in one transaction. */
  abstract savePlaylist(playlist: NewPlaylist): Promise<number>;
  abstract findPlaylist(playlistId: number, userId: number): Promise<PlaylistRecord | null>;
  /** Newest first; `beforeId` is the keyset cursor (exclusive). Returns up to `limit` rows. */
  abstract listPlaylists(
    userId: number,
    limit: number,
    beforeId?: number,
  ): Promise<PlaylistSummaryRecord[]>;
  abstract rate(playlistId: number, userId: number, rating: number): Promise<RatingRecord | null>;
}
