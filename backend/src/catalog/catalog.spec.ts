import { NotFoundError } from '../common/errors';
import { ArtistRecord, CatalogRepository, TrackRecord } from './catalog.repository';
import { buildEmbeds, CatalogService } from './catalog.service';

const track: TrackRecord = {
  trackId: 1,
  title: 'T',
  releaseYear: 1970,
  artist: { artistId: 2, name: 'A' },
  spotifyTrackId: 'sp1',
  deezerTrackId: 77,
  genres: ['Rock'],
  tags: ['Calm'],
  facts: [],
  relatedGenres: [],
  lyrics: null,
};

describe('CatalogService', () => {
  const repo = {
    findTrack: jest.fn(),
    findArtist: jest.fn(),
    trackExists: jest.fn(),
  } as unknown as jest.Mocked<CatalogRepository>;
  const service = new CatalogService(repo);

  it('returns a track with official embeds and without internal ids', async () => {
    repo.findTrack.mockResolvedValueOnce(track);
    const detail = await service.getTrack(1);
    expect(detail.embeds).toEqual([
      { provider: 'spotify', id: 'sp1' },
      { provider: 'deezer', id: '77' },
    ]);
    expect(detail).not.toHaveProperty('spotifyTrackId');
    expect(detail.lyrics).toBeNull();
  });

  it('builds embeds only for the providers that are known', () => {
    expect(buildEmbeds({ spotifyTrackId: null, deezerTrackId: null })).toEqual([]);
    expect(buildEmbeds({ spotifyTrackId: null, deezerTrackId: 5 })).toEqual([
      { provider: 'deezer', id: '5' },
    ]);
  });

  it('404s for unknown track and artist', async () => {
    repo.findTrack.mockResolvedValueOnce(null);
    repo.findArtist.mockResolvedValueOnce(null);
    await expect(service.getTrack(9)).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.getArtist(9)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('returns an artist', async () => {
    const artist = { artistId: 2, name: 'A', tracks: [] } as unknown as ArtistRecord;
    repo.findArtist.mockResolvedValueOnce(artist);
    expect(await service.getArtist(2)).toBe(artist);
  });
});
