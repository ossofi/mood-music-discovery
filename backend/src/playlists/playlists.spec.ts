import { NotFoundError, QuizIncompleteError, ValidationFailedError } from '../common/errors';
import { encodeCursor } from '../common/cursor';
import { PlaylistRecord, PlaylistsRepository } from './playlists.repository';
import { PlaylistsService, toPlaylistDto } from './playlists.service';

const record = (overrides: Partial<PlaylistRecord> = {}): PlaylistRecord => ({
  playlistId: 3,
  sessionId: 1,
  familiarWeight: 0.5,
  generatedAt: new Date('2026-12-01T10:00:00Z'),
  requestedLimit: 2,
  moodFitRating: null,
  items: [
    {
      position: 1,
      trackId: 9,
      title: 'A',
      artist: { artistId: 1, name: 'X' },
      releaseYear: 1970,
      score: 1.2,
      isFamiliar: false,
      matchedTags: ['Calm'],
    },
    {
      position: 2,
      trackId: 4,
      title: 'B',
      artist: { artistId: 1, name: 'X' },
      releaseYear: null,
      score: 0.8,
      isFamiliar: true,
      matchedTags: [],
    },
  ],
  ...overrides,
});

function setup(opts: { session?: boolean; answered?: number; required?: number } = {}) {
  const { session = true, answered = 4, required = 4 } = opts;
  const repo = {
    findSession: jest.fn(async () => (session ? { sessionId: 1, familiarWeight: 0.3 } : null)),
    countActiveQuestions: jest.fn(async () => required),
    countAnsweredActiveQuestions: jest.fn(async () => answered),
    findCandidates: jest.fn(async () => [
      { trackId: 4, tagUnits: 50_000, heard: true },
      { trackId: 9, tagUnits: 60_000, heard: false },
      { trackId: 2, tagUnits: 10_000, heard: false },
    ]),
    savePlaylist: jest.fn(async () => 3),
    findPlaylist: jest.fn(async () => record()),
    listPlaylists: jest.fn(),
    rate: jest.fn(),
  } as unknown as jest.Mocked<PlaylistsRepository>;
  return { repo, service: new PlaylistsService(repo) };
}

describe('PlaylistsService.generate', () => {
  it('ranks the candidates, stores the playlist and returns it', async () => {
    const { service, repo } = setup();
    const result = await service.generate(1, 1, { limit: 2 });
    const saved = repo.savePlaylist.mock.calls[0]![0];
    expect(saved).toMatchObject({ sessionId: 1, familiarWeight: 0.3, requestedLimit: 2 });
    expect(saved.items.map((i) => i.trackId)).toEqual([9, 4]); // new 0.6*1.2=0.72 vs heard 0.5*0.8=0.4
    expect(result.playlistId).toBe(3);
    expect(result.limitationNotice).toBeNull();
  });

  it('uses the weight and limit from the request when given', async () => {
    const { service, repo } = setup();
    await service.generate(1, 1, { familiarWeight: 1 });
    const saved = repo.savePlaylist.mock.calls[0]![0];
    expect(saved).toMatchObject({ familiarWeight: 1, requestedLimit: 10 });
    expect(saved.items[0]?.trackId).toBe(4); // heard track wins at w=1
  });

  it('hides sessions of other users', async () => {
    await expect(setup({ session: false }).service.generate(1, 99, {})).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('refuses an incomplete quiz', async () => {
    await expect(setup({ answered: 2 }).service.generate(1, 1, {})).rejects.toBeInstanceOf(
      QuizIncompleteError,
    );
  });
});

describe('PlaylistsService reads', () => {
  it('gets one playlist or 404', async () => {
    const { service, repo } = setup();
    expect((await service.get(1, 3)).generatedAt).toBe('2026-12-01T10:00:00.000Z');
    repo.findPlaylist.mockResolvedValueOnce(null);
    await expect(service.get(1, 3)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('adds a limitation notice when fewer tracks than requested exist', () => {
    expect(toPlaylistDto(record({ requestedLimit: 10 })).limitationNotice).toBe(
      'Only 2 tracks matched your mood; showing all of them.',
    );
    expect(toPlaylistDto(record({ items: [] })).limitationNotice).toBe(
      'No tracks matched your mood.',
    );
  });

  it('pages with a keyset cursor', async () => {
    const { service, repo } = setup();
    const row = (id: number) => ({
      playlistId: id,
      sessionId: 1,
      familiarWeight: 0.5,
      generatedAt: new Date('2026-12-01T00:00:00Z'),
      trackCount: 5,
      moodFitRating: null,
    });
    repo.listPlaylists.mockResolvedValueOnce([row(9), row(8), row(7)]);
    const page = await service.list(1, 2);
    expect(page.items.map((i) => i.playlistId)).toEqual([9, 8]);
    expect(page.nextCursor).toBe(encodeCursor({ id: 8 }));
    expect(repo.listPlaylists).toHaveBeenCalledWith(1, 3, undefined);

    repo.listPlaylists.mockResolvedValueOnce([row(7)]);
    const last = await service.list(1, 2, page.nextCursor!);
    expect(last.nextCursor).toBeNull();
    expect(repo.listPlaylists).toHaveBeenLastCalledWith(1, 3, 8);
  });

  it('returns an empty page', async () => {
    const { service, repo } = setup();
    repo.listPlaylists.mockResolvedValueOnce([]);
    expect(await service.list(1, 5)).toEqual({ items: [], nextCursor: null });
  });

  it('rejects a malformed cursor', async () => {
    await expect(setup().service.list(1, 5, encodeCursor({ id: 'x' }))).rejects.toBeInstanceOf(
      ValidationFailedError,
    );
  });

  it('rates a playlist or 404s', async () => {
    const { service, repo } = setup();
    repo.rate.mockResolvedValueOnce({
      playlistId: 3,
      moodFitRating: 5,
      ratedAt: new Date('2026-12-02T00:00:00Z'),
    });
    expect(await service.rate(1, 3, 5)).toEqual({
      playlistId: 3,
      moodFitRating: 5,
      ratedAt: '2026-12-02T00:00:00.000Z',
    });
    repo.rate.mockResolvedValueOnce(null);
    await expect(service.rate(1, 3, 5)).rejects.toBeInstanceOf(NotFoundError);
  });
});
