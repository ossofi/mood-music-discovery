import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../common/errors';
import { ArtistRecord, CatalogRepository, TrackRecord } from './catalog.repository';

export interface Embed {
  provider: 'spotify' | 'deezer';
  id: string;
}

export type TrackDetailDto = Omit<TrackRecord, 'spotifyTrackId' | 'deezerTrackId'> & {
  embeds: Embed[];
};

/** Identifiers of official embedded players. The API never serves audio. */
export function buildEmbeds(track: Pick<TrackRecord, 'spotifyTrackId' | 'deezerTrackId'>): Embed[] {
  const embeds: Embed[] = [];
  if (track.spotifyTrackId) embeds.push({ provider: 'spotify', id: track.spotifyTrackId });
  if (track.deezerTrackId !== null)
    embeds.push({ provider: 'deezer', id: String(track.deezerTrackId) });
  return embeds;
}

@Injectable()
export class CatalogService {
  constructor(private readonly catalog: CatalogRepository) {}

  async getTrack(trackId: number): Promise<TrackDetailDto> {
    const track = await this.catalog.findTrack(trackId);
    if (!track) throw new NotFoundError(`Track ${trackId}`);
    const { spotifyTrackId, deezerTrackId, ...rest } = track;
    return { ...rest, embeds: buildEmbeds({ spotifyTrackId, deezerTrackId }) };
  }

  async getArtist(artistId: number): Promise<ArtistRecord> {
    const artist = await this.catalog.findArtist(artistId);
    if (!artist) throw new NotFoundError(`Artist ${artistId}`);
    return artist;
  }
}
