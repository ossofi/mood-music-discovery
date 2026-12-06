import { Injectable } from '@nestjs/common';
import { decodeCursor, encodeCursor } from '../common/cursor';
import { Limits } from '../common/constants';
import { NotFoundError, QuizIncompleteError } from '../common/errors';
import { PlaylistRecord, PlaylistsRepository, PlaylistSummaryRecord } from './playlists.repository';
import { limitationNotice, rankTracks } from './ranking';

export interface PlaylistDto {
  playlistId: number;
  sessionId: number;
  familiarWeight: number;
  generatedAt: string;
  requestedLimit: number;
  moodFitRating: number | null;
  limitationNotice: string | null;
  items: PlaylistRecord['items'];
}

export interface PlaylistSummaryDto extends Omit<PlaylistSummaryRecord, 'generatedAt'> {
  generatedAt: string;
}

export interface PlaylistPageDto {
  items: PlaylistSummaryDto[];
  nextCursor: string | null;
}

export interface RatingDto {
  playlistId: number;
  moodFitRating: number;
  ratedAt: string;
}

const isPlaylistCursor = (value: unknown): value is { id: number } =>
  typeof value === 'object' &&
  value !== null &&
  Number.isSafeInteger((value as { id?: unknown }).id) &&
  (value as { id: number }).id > 0;

export function toPlaylistDto(playlist: PlaylistRecord): PlaylistDto {
  return {
    playlistId: playlist.playlistId,
    sessionId: playlist.sessionId,
    familiarWeight: playlist.familiarWeight,
    generatedAt: playlist.generatedAt.toISOString(),
    requestedLimit: playlist.requestedLimit,
    moodFitRating: playlist.moodFitRating,
    limitationNotice: limitationNotice(playlist.items.length, playlist.requestedLimit),
    items: playlist.items,
  };
}

@Injectable()
export class PlaylistsService {
  constructor(private readonly playlists: PlaylistsRepository) {}

  async generate(
    userId: number,
    sessionId: number,
    options: { limit?: number; familiarWeight?: number },
  ): Promise<PlaylistDto> {
    const session = await this.playlists.findSession(sessionId, userId);
    if (!session) throw new NotFoundError(`Quiz session ${sessionId}`);

    const required = await this.playlists.countActiveQuestions();
    const answered = await this.playlists.countAnsweredActiveQuestions(sessionId);
    if (answered < required) throw new QuizIncompleteError(answered, required);

    const limit = options.limit ?? Limits.PLAYLIST_DEFAULT_LIMIT;
    const familiarWeight = options.familiarWeight ?? session.familiarWeight;

    const candidates = await this.playlists.findCandidates(sessionId, userId);
    const items = rankTracks(candidates, familiarWeight, limit);

    const playlistId = await this.playlists.savePlaylist({
      sessionId,
      familiarWeight,
      requestedLimit: limit,
      items,
    });
    return this.get(userId, playlistId);
  }

  async get(userId: number, playlistId: number): Promise<PlaylistDto> {
    const playlist = await this.playlists.findPlaylist(playlistId, userId);
    if (!playlist) throw new NotFoundError(`Playlist ${playlistId}`);
    return toPlaylistDto(playlist);
  }

  async list(userId: number, limit: number, cursor?: string): Promise<PlaylistPageDto> {
    const before = decodeCursor(cursor, isPlaylistCursor)?.id;
    const rows = await this.playlists.listPlaylists(userId, limit + 1, before);
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: page.map((row) => ({ ...row, generatedAt: row.generatedAt.toISOString() })),
      nextCursor: rows.length > limit && last ? encodeCursor({ id: last.playlistId }) : null,
    };
  }

  async rate(userId: number, playlistId: number, rating: number): Promise<RatingDto> {
    const result = await this.playlists.rate(playlistId, userId, rating);
    if (!result) throw new NotFoundError(`Playlist ${playlistId}`);
    return { ...result, ratedAt: result.ratedAt.toISOString() };
  }
}
