import { buildFactText, pageUrlFor, titleCandidates, toArtistSummary } from './facts';
import { FetchHttpClient, HttpRequestError, redactUrl } from './http.client';
import { loadImportConfig } from './import-config';
import { CatalogueImporter } from './importer.service';
import { ListenBrainzClient } from './listenbrainz.client';
import { deriveGenres, deriveMoodWeights } from './mood-mapping';
import { MusicBrainzClient } from './musicbrainz.client';
import {
  CatalogueStore,
  DeezerSource,
  HttpJson,
  PlayerStore,
  PopularitySource,
  MusicBrainzSource,
  WikipediaSource,
} from './ports';
import { TagCount, TrackToSave } from './types';
import { WikipediaClient } from './wikipedia.client';
import { DeezerClient, simplify } from './deezer.client';
import { PlayerBackfill } from './player-backfill.service';
import { isExcludedArtist, MAX_TRACKS_PER_ARTIST } from './artist-filter';

const tag = (name: string, count: number): TagCount => ({ name, count });

describe('mood mapping', () => {
  it('turns listener tags into weighted mood tags, strongest first', () => {
    const result = deriveMoodWeights(
      [tag('melancholy', 100), tag('Sad', 20), tag('seen live', 90)],
      [],
    );
    expect(result[0]).toEqual({ tag: 'melancholic', weight: 1 });
    expect(result.map((r) => r.tag)).toEqual(['melancholic']); // "seen live" says nothing about mood
  });

  it('even a rarely used tag counts (relative counts are small on Last.fm)', () => {
    const [only] = deriveMoodWeights([tag('dark', 3)], []);
    expect(only?.tag).toBe('dark');
    expect(only?.weight).toBeGreaterThan(0.4);
  });

  it('weights artist tags lower than track tags and keeps the maximum per mood', () => {
    expect(deriveMoodWeights([], [tag('angry', 100)])).toEqual([{ tag: 'angry', weight: 0.6 }]);
    expect(deriveMoodWeights([tag('angry', 100)], [tag('angry', 100)])).toEqual([
      { tag: 'angry', weight: 1 },
    ]);
  });

  it('understands spelling variants and combines several moods from one tag', () => {
    const tags = deriveMoodWeights([tag('Feel-Good', 50), tag('thrash  metal', 50)], []).map(
      (r) => r.tag,
    );
    expect(tags).toEqual(expect.arrayContaining(['uplifting', 'energetic', 'angry']));
  });

  it('drops weak evidence and limits the list', () => {
    expect(deriveMoodWeights([tag('atmospheric', 0)], [])).toEqual([]); // 0.4 x 0.3 < minimum
    const many = ['calm', 'angry', 'dark', 'happy', 'sad', 'nostalgic', 'focus', 'energetic'].map(
      (n) => tag(n, 100),
    );
    expect(deriveMoodWeights(many, [])).toHaveLength(6);
  });

  it('all weights are valid for the database (0 < w <= 1, three decimals)', () => {
    for (const { weight } of deriveMoodWeights(
      [tag('upbeat', 77), tag('chill', 33)],
      [tag('punk', 41)],
    )) {
      expect(weight).toBeGreaterThan(0);
      expect(weight).toBeLessThanOrEqual(1);
      expect(Math.round(weight * 1000)).toBe(weight * 1000);
    }
  });

  it('keeps a subgenre only when the tags confirm it, and always the main genre', () => {
    expect(deriveGenres('gothic rock', [tag('goth', 3)]).sort()).toEqual(['goth', 'rock']);
    expect(deriveGenres('post punk', [tag('post-punk', 2)]).sort()).toEqual(['post-punk', 'rock']);
    expect(deriveGenres('post punk', [tag('hard rock', 5)])).toEqual(['rock']); // search result was loose
    expect(deriveGenres('gothic rock', [])).toEqual(['rock']);
    expect(deriveGenres('metal', [tag('grunge', 4)]).sort()).toEqual(['grunge', 'metal', 'rock']);
  });

  it('maps artist tags to database genres', () => {
    expect(deriveGenres('rock', [tag('blues rock', 90), tag('seen live', 80)]).sort()).toEqual([
      'blues',
      'rock',
    ]);
    expect(deriveGenres('jazz', [])).toEqual(['jazz']);
  });
});

describe('facts', () => {
  const page = {
    type: 'standard',
    description: 'American rock band',
    extract:
      'Nirvana was an American rock band formed in Aberdeen, Washington, in 1987. It was founded by Kurt Cobain.',
    content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Nirvana_(band)' } },
  };

  it('accepts an article about a band', () => {
    expect(toArtistSummary(page)).toEqual({
      text: page.extract,
      url: page.content_urls.desktop.page,
    });
  });
  it('rejects disambiguation pages, non-music pages and pages without a link', () => {
    expect(toArtistSummary({ ...page, type: 'disambiguation' })).toBeNull();
    expect(toArtistSummary({ ...page, description: 'Buddhist state of liberation' })).toBeNull();
    expect(toArtistSummary({ ...page, content_urls: undefined })).toBeNull();
    expect(toArtistSummary({ ...page, extract: '' })).toBeNull();
    expect(toArtistSummary(null)).toBeNull();
  });
  it('keeps whole sentences and never exceeds the 500 characters of the database', () => {
    const sentence =
      'This is a sentence about a band that is quite long indeed and goes on a little. ';
    const text = buildFactText(sentence.repeat(20)) ?? '';
    expect(text.length).toBeLessThanOrEqual(500);
    expect(text.endsWith('.')).toBe(true);
    const long = buildFactText('A'.repeat(900)) ?? '';
    expect(long.length).toBeLessThanOrEqual(500);
    expect(long.endsWith('…')).toBe(true);
    expect(buildFactText('Too short')).toBeNull();
  });
  it('builds page urls and title candidates', () => {
    expect(pageUrlFor('AC/DC (band)')).toBe(
      'https://en.wikipedia.org/api/rest_v1/page/summary/AC%2FDC_(band)',
    );
    expect(titleCandidates('Nirvana')).toEqual([
      'Nirvana',
      'Nirvana (band)',
      'Nirvana (musician)',
      'Nirvana (singer)',
    ]);
  });
});

describe('FetchHttpClient', () => {
  const response = (status: number, body: unknown = {}) =>
    ({ status, ok: status >= 200 && status < 300, json: async () => body }) as Response;

  function setup(fetchFn: jest.Mock, interval = 1000) {
    let time = 0;
    const sleeps: number[] = [];
    const client = new FetchHttpClient({
      userAgent: 'test-agent',
      minIntervalMs: { 'a.test': interval },
      fetchFn: fetchFn as unknown as typeof fetch,
      sleep: async (ms) => {
        sleeps.push(ms);
        time += ms;
      },
      now: () => time,
    });
    return { client, sleeps };
  }

  it('returns JSON, identifies itself and paces requests per host', async () => {
    const fetchFn = jest.fn(async () => response(200, { ok: 1 }));
    const { client, sleeps } = setup(fetchFn);
    expect(await client.get('https://a.test/x')).toEqual({ ok: 1 });
    await client.get('https://a.test/y');
    await client.get('https://other.test/z');
    expect(sleeps).toEqual([1000]); // only the second call to a.test waited
    expect((fetchFn.mock.calls[0] as unknown[])[1]).toMatchObject({
      headers: { 'User-Agent': 'test-agent' },
    });
  });

  it('treats 404 as "not found"', async () => {
    expect(
      await setup(jest.fn(async () => response(404))).client.get('https://a.test/x'),
    ).toBeNull();
  });

  it('retries temporary failures with growing pauses', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(response(503))
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(response(200, { a: 1 }));
    const { client, sleeps } = setup(fetchFn, 0);
    expect(await client.get('https://a.test/x')).toEqual({ a: 1 });
    expect(sleeps.filter((ms) => ms > 0)).toEqual([1000, 2000]);
  });

  it('retries a 200 answer that is not JSON (an HTML error page)', async () => {
    const html = {
      status: 200,
      ok: true,
      json: async () => {
        throw new SyntaxError('Unexpected token <');
      },
    } as unknown as Response;
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(html)
      .mockResolvedValueOnce(response(200, { a: 2 }));
    const { client } = setup(fetchFn, 0);
    expect(await client.get('https://a.test/x')).toEqual({ a: 2 });
    const always = jest.fn().mockResolvedValue(html);
    await expect(setup(always, 0).client.get('https://a.test/x')).rejects.toThrow('not valid JSON');
  });

  it('gives up after the last attempt and on errors that retrying cannot fix', async () => {
    await expect(
      setup(
        jest.fn(async () => response(503)),
        0,
      ).client.get('https://a.test/x?api_key=SECRET'),
    ).rejects.toThrow(/HTTP 503.*api_key=\*\*\*/);
    const fetchFn = jest.fn(async () => response(403));
    await expect(setup(fetchFn, 0).client.get('https://a.test/x')).rejects.toBeInstanceOf(
      HttpRequestError,
    );
    expect(fetchFn).toHaveBeenCalledTimes(1);
    await expect(
      setup(jest.fn().mockRejectedValue(new Error('down')), 0).client.get('https://a.test/x'),
    ).rejects.toThrow('down');
  });

  it('never prints API keys', () => {
    expect(redactUrl('https://x.test/?a=1&api_key=abc123&b=2')).toBe(
      'https://x.test/?a=1&api_key=***&b=2',
    );
  });
});

describe('source clients', () => {
  const http = (map: Record<string, unknown>): HttpJson => ({
    get: jest.fn(async (url: string) => {
      const key = Object.keys(map).find((k) => url.includes(k));
      return key ? map[key] : null;
    }) as never,
  });
  const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  it('ListenBrainz: returns valid, distinct recording ids and accepts both envelopes', async () => {
    const list = [
      { recording_mbid: A },
      { recording_mbid: A.toUpperCase() },
      { recording_mbid: 'nope' },
      {},
      { recording_mbid: B },
    ];
    expect(
      await new ListenBrainzClient(http({ 'lb-radio/tags': list })).topRecordings('rock', 10),
    ).toEqual([A, B]);
    expect(
      await new ListenBrainzClient(http({ 'lb-radio/tags': { payload: list } })).topRecordings(
        'rock',
        10,
      ),
    ).toEqual([A, B]);
    expect(await new ListenBrainzClient(http({})).topRecordings('rock', 10)).toEqual([]);
    expect(
      await new ListenBrainzClient(http({ 'lb-radio/tags': { error: 'x' } })).topRecordings(
        'rock',
        10,
      ),
    ).toEqual([]);
  });

  it('MusicBrainz: reads a recording with artist and merges tags and genres', async () => {
    const body = {
      id: A,
      title: 'Paranoid',
      length: 168_000,
      'first-release-date': '1970-09-18',
      tags: [{ name: 'dark', count: 2 }, { name: 'metal', count: 1 }, { count: 4 }],
      genres: [{ name: 'metal', count: 3 }],
      'artist-credit': [{ name: 'Sabbath', artist: { id: B, name: 'Black Sabbath' } }],
    };
    const client = new MusicBrainzClient(http({ '/recording/': body }));
    expect(await client.recording(A)).toEqual({
      mbid: A,
      title: 'Paranoid',
      artist: 'Black Sabbath',
      artistMbid: B,
      releaseYear: 1970,
      durationSec: 168,
      tags: [
        { name: 'dark', count: 2 },
        { name: 'metal', count: 3 },
      ],
    });
  });

  it('MusicBrainz: rejects incomplete recordings and clamps odd values', async () => {
    const rec = (over: object) =>
      new MusicBrainzClient(
        http({
          '/recording/': {
            id: A,
            title: 'T',
            'artist-credit': [{ artist: { id: B, name: 'X' } }],
            ...over,
          },
        }),
      ).recording(A);
    expect(await new MusicBrainzClient(http({})).recording(A)).toBeNull();
    expect(await rec({ title: undefined })).toBeNull();
    expect(await rec({ 'artist-credit': [] })).toBeNull();
    expect(await rec({ length: 99_999_999, 'first-release-date': '1850' })).toMatchObject({
      durationSec: null,
      releaseYear: null,
      tags: [],
    });
  });

  it('MusicBrainz: country, formed year (groups only) and tags of an artist', async () => {
    const lookup = (body: object) => new MusicBrainzClient(http({ '/artist/': body })).artist('x');
    expect(
      await lookup({
        type: 'Group',
        country: 'GB',
        'life-span': { begin: '1968-08' },
        tags: [{ name: 'doom', count: 3 }],
      }),
    ).toEqual({
      country: 'GB',
      formedYear: 1968,
      tags: [{ name: 'doom', count: 3 }],
    });
    expect(
      await lookup({ type: 'Person', country: 'US', 'life-span': { begin: '1926-05-26' } }),
    ).toEqual({ country: 'US', formedYear: null, tags: [] });
    expect(await lookup({ country: 'XXX' })).toEqual({ country: null, formedYear: null, tags: [] });
    expect(await new MusicBrainzClient(http({})).artist('missing')).toBeNull();
  });

  it('Wikipedia: tries the title variants until one is a musical act', async () => {
    const good = {
      type: 'standard',
      description: 'English rock band',
      extract: 'Led Zeppelin were an English rock band formed in London in 1968.',
      content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Led_Zeppelin' } },
    };
    const client = new WikipediaClient(
      http({ 'Led_Zeppelin_(band)': good, 'summary/Led_Zeppelin': { type: 'disambiguation' } }),
    );
    expect((await client.artistSummary('Led Zeppelin'))?.url).toContain('Led_Zeppelin');
    expect(await new WikipediaClient(http({})).artistSummary('Unknown')).toBeNull();
  });
});

describe('import config', () => {
  it('needs no key and applies defaults', () => {
    expect(loadImportConfig({})).toMatchObject({
      perGenre: 15,
      dryRun: false,
      genres: expect.arrayContaining([
        'rock',
        'punk',
        'post punk',
        'gothic rock',
        'metal',
        'jazz',
        'country',
      ]),
    });
    expect(
      loadImportConfig({
        IMPORT_GENRES: 'Jazz, Post-Punk',
        IMPORT_TRACKS_PER_GENRE: '5',
        IMPORT_DRY_RUN: 'true',
        IMPORT_CONTACT: 'me@example.com',
      }),
    ).toMatchObject({
      genres: ['jazz', 'post punk'],
      perGenre: 5,
      dryRun: true,
      contact: 'me@example.com',
    });
  });
  it('explains every problem', () => {
    expect(() => loadImportConfig({ IMPORT_GENRES: 'pop' })).toThrow(/IMPORT_GENRES/);
    expect(() => loadImportConfig({ IMPORT_TRACKS_PER_GENRE: '0' })).toThrow(/IMPORT_TRACKS/);
  });
});

describe('CatalogueImporter', () => {
  const R1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const R2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const details = (mbid: string, title: string, artist = 'Black Sabbath') => ({
    mbid,
    title,
    artist,
    artistMbid: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    releaseYear: 1970,
    durationSec: 168,
    tags: [tag('angry', 3)] as TagCount[],
  });

  function setup(
    over: { ids?: string[]; recordingTags?: TagCount[]; artistTags?: TagCount[] } = {},
  ) {
    const saved: TrackToSave[] = [];
    const popularity = {
      topRecordings: jest.fn(async () => over.ids ?? [R1, R2]),
    } as unknown as PopularitySource;
    const musicBrainz = {
      recording: jest.fn(async (mbid: string) => ({
        ...details(mbid, mbid === R1 ? 'Paranoid' : 'Iron Man'),
        tags: over.recordingTags ?? [tag('angry', 3)],
      })),
      artist: jest.fn(async () => ({
        country: 'GB',
        formedYear: 1968,
        tags: over.artistTags ?? [tag('heavy metal', 4)],
      })),
    } as unknown as MusicBrainzSource;
    const wikipedia = {
      artistSummary: jest.fn(async () => ({
        text: 'A band from Birmingham.',
        url: 'https://en.wikipedia.org/wiki/X',
      })),
    } as unknown as WikipediaSource;
    const deezer = { findTrackId: jest.fn(async () => 4242) } as unknown as DeezerSource;
    const store = {
      saveTrack: jest.fn(
        async (t: TrackToSave) => (saved.push(t), { trackId: saved.length, created: true }),
      ),
    } as unknown as CatalogueStore;
    const log = { info: jest.fn(), warn: jest.fn() };
    return {
      importer: new CatalogueImporter(popularity, musicBrainz, wikipedia, deezer, store, log),
      saved,
      popularity,
      musicBrainz,
      wikipedia,
      deezer,
      store,
      log,
    };
  }
  const run = (i: CatalogueImporter, genres = ['metal'], perGenre = 5, dryRun = false) =>
    i.run({ genres, perGenre, dryRun });

  it('skips a genre whose candidate list cannot be loaded and goes on with the next', async () => {
    const { importer, popularity, saved } = setup();
    (popularity.topRecordings as jest.Mock).mockRejectedValueOnce(new Error('boom'));
    const report = await run(importer, ['metal', 'rock']);
    expect(report.failed).toBe(1);
    expect(report.imported).toBe(2);
    expect(saved).toHaveLength(2);
  });

  it('imports tracks with tags, identifiers, genres and an artist fact', async () => {
    const { importer, saved } = setup();
    expect(await run(importer)).toEqual({
      considered: 2,
      imported: 2,
      skippedNoMood: 0,
      skippedFiltered: 0,
      skippedDuplicate: 0,
      failed: 0,
    });
    expect(saved[0]).toMatchObject({
      artist: {
        name: 'Black Sabbath',
        mbid: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        country: 'GB',
        formedYear: 1968,
      },
      track: { title: 'Paranoid', releaseYear: 1970, durationSec: 168, mbid: R1, deezerId: 4242 },
      genres: ['metal'],
      tags: expect.arrayContaining([expect.objectContaining({ tag: 'angry' })]),
      fact: { url: 'https://en.wikipedia.org/wiki/X' },
    });
  });

  it('stops at the requested number of tracks per genre', async () => {
    const { importer, saved } = setup();
    expect((await run(importer, ['metal'], 1)).imported).toBe(1);
    expect(saved).toHaveLength(1);
  });

  it('skips tracks without any mood information', async () => {
    const { importer, store } = setup({
      recordingTags: [tag('seen live', 5)],
      artistTags: [tag('british', 3)],
    });
    expect(await run(importer, ['rock'])).toMatchObject({ imported: 0, skippedNoMood: 2 });
    expect(store.saveTrack).not.toHaveBeenCalled();
  });

  it('counts a recording listed under two genres once', async () => {
    const { importer } = setup({ ids: [R1] });
    expect(await run(importer, ['metal', 'rock'])).toMatchObject({
      imported: 1,
      skippedDuplicate: 1,
    });
  });

  it('asks each source once per artist', async () => {
    const { importer, musicBrainz, wikipedia } = setup();
    await run(importer);
    expect(musicBrainz.artist).toHaveBeenCalledTimes(1);
    expect(wikipedia.artistSummary).toHaveBeenCalledTimes(1);
  });

  it('a failing track is reported and does not stop the run; failures are not cached', async () => {
    const { importer, musicBrainz, log } = setup();
    (musicBrainz.artist as jest.Mock).mockRejectedValueOnce(new Error('timeout'));
    expect(await run(importer)).toMatchObject({ failed: 1, imported: 1 });
    expect(log.warn).toHaveBeenCalledWith(
      expect.objectContaining({ recording: R1 }),
      'track skipped',
    );
  });

  it('a dry run reads everything and writes nothing', async () => {
    const { importer, store } = setup();
    expect((await run(importer, ['metal'], 5, true)).imported).toBe(2);
    expect(store.saveTrack).not.toHaveBeenCalled();
  });

  it('works when the artist or Wikipedia have nothing to add', async () => {
    const { importer, musicBrainz, wikipedia, saved } = setup({ ids: [R1] });
    (musicBrainz.artist as jest.Mock).mockResolvedValue(null);
    (wikipedia.artistSummary as jest.Mock).mockResolvedValue(null);
    await run(importer);
    expect(saved[0]).toMatchObject({ artist: { country: null, formedYear: null }, fact: null });
  });

  it('skips a recording MusicBrainz does not know', async () => {
    const { importer, musicBrainz } = setup({ ids: [R1] });
    (musicBrainz.recording as jest.Mock).mockResolvedValue(null);
    expect(await run(importer)).toMatchObject({ imported: 0, skippedNoMood: 1 });
  });
});

describe('Deezer and artist rules', () => {
  const search = (data: unknown) =>
    new DeezerClient({ get: async () => data } as unknown as HttpJson);
  const hit = (over: object = {}) => ({
    id: 3135556,
    title: 'Smoke on the Water',
    artist: { name: 'Deep Purple' },
    ...over,
  });

  it('ignores remaster labels, punctuation and accents when comparing names', () => {
    expect(simplify('Road Trippin’ (Remastered)')).toBe(simplify("Road Trippin'"));
    expect(simplify('Take Five - Remastered 2020')).toBe('takefive');
    expect(simplify('Beyoncé')).toBe('beyonce');
    expect(simplify(undefined)).toBe('');
  });
  it('returns a Deezer id only for an exact artist and title match', async () => {
    const find = (data: unknown) => search(data).findTrackId('Deep Purple', 'Smoke on the Water');
    expect(await find({ data: [hit({ id: 1, title: 'Other' }), hit()] })).toBe(3135556);
    expect(await find({ data: [hit({ title: 'Smoke on the Water (Live)' })] })).toBe(3135556);
    expect(await find({ data: [hit({ title: 'Smoke on the Water Cover Version' })] })).toBeNull();
    expect(await find({ data: [hit({ artist: { name: 'Cover Band' } })] })).toBeNull();
    expect(await find({ data: [hit({ id: -5 })] })).toBeNull();
  });
  it('handles errors, empty answers and quotes in names', async () => {
    expect(await search({ error: { type: 'Exception' } }).findTrackId('A', 'B')).toBeNull();
    expect(await search(null).findTrackId('A', 'B')).toBeNull();
    expect(await search({ data: [] }).findTrackId('A "B"', 'C "D"')).toBeNull();
  });

  it('pop acts are excluded, pop rock and weakly voted tags are not', () => {
    expect(isExcludedArtist([tag('pop', 5), tag('country', 3)])).toBe(true);
    expect(isExcludedArtist([tag('Country-Pop', 2)])).toBe(true);
    expect(isExcludedArtist([tag('pop rock', 9), tag('rock', 7)])).toBe(false);
    expect(isExcludedArtist([tag('pop', 1)])).toBe(false);
    expect(isExcludedArtist([])).toBe(false);
  });
});

describe('importer: pop filter and per-artist limit', () => {
  const ids = Array.from({ length: 7 }, (_, i) => `aaaaaaaa-aaaa-4aaa-8aaa-00000000000${i}`);
  function setup(artistTags: TagCount[]) {
    const popularity = { topRecordings: async () => ids } as unknown as PopularitySource;
    const musicBrainz = {
      recording: async (mbid: string) => ({
        mbid,
        title: `Song ${mbid.slice(-1)}`,
        artist: 'Same Band',
        artistMbid: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        releaseYear: 1990,
        durationSec: 200,
        tags: [tag('angry', 3)],
      }),
      artist: async () => ({ country: 'US', formedYear: 1980, tags: artistTags }),
    } as unknown as MusicBrainzSource;
    const saved: TrackToSave[] = [];
    const store = {
      saveTrack: async (t: TrackToSave) => (saved.push(t), { trackId: 1, created: true }),
    } as unknown as CatalogueStore;
    const importer = new CatalogueImporter(
      popularity,
      musicBrainz,
      { artistSummary: async () => null } as unknown as WikipediaSource,
      { findTrackId: async () => null } as unknown as DeezerSource,
      store,
      { info: () => undefined, warn: () => undefined },
    );
    return { importer, saved };
  }

  it(`takes at most ${MAX_TRACKS_PER_ARTIST} tracks of one artist`, async () => {
    const { importer, saved } = setup([tag('rock', 5)]);
    const report = await importer.run({ genres: ['rock'], perGenre: 10, dryRun: false });
    expect(saved).toHaveLength(MAX_TRACKS_PER_ARTIST);
    expect(report).toMatchObject({ imported: MAX_TRACKS_PER_ARTIST, skippedFiltered: 3 });
  });
  it('skips pop artists completely', async () => {
    const { importer, saved } = setup([tag('pop', 8)]);
    const report = await importer.run({ genres: ['rock'], perGenre: 10, dryRun: false });
    expect(saved).toHaveLength(0);
    expect(report).toMatchObject({ imported: 0, skippedFiltered: 7 });
  });
});

describe('Deezer loose search and player backfill', () => {
  it('falls back to a loose search when the fielded search finds nothing', async () => {
    const urls: string[] = [];
    const client = new DeezerClient({
      get: async (url: string) => {
        urls.push(url);
        return urls.length === 1
          ? { data: [] }
          : {
              data: [
                {
                  id: 77,
                  title: 'Sgt. Pepper’s Lonely Hearts Club Band',
                  artist: { name: 'The Beatles' },
                },
              ],
            };
      },
    } as unknown as HttpJson);
    expect(await client.findTrackId('The Beatles', "Sgt. Pepper's Lonely Hearts Club Band")).toBe(
      77,
    );
    expect(urls).toHaveLength(2);
    expect(decodeURIComponent(urls[1] ?? '')).toContain('The Beatles Sgt. Pepper');
  });

  function backfill(find: jest.Mock, dryRun = false) {
    const saved: [number, number][] = [];
    const store = {
      tracksWithoutPlayer: async () => [
        { trackId: 1, artist: 'A', title: 'One' },
        { trackId: 2, artist: 'B', title: 'Two' },
        { trackId: 3, artist: 'C', title: 'Three' },
      ],
      savePlayer: async (t: number, d: number) => void saved.push([t, d]),
    } as unknown as PlayerStore;
    const log = { info: jest.fn(), warn: jest.fn() };
    return {
      run: () => new PlayerBackfill({ findTrackId: find } as DeezerSource, store, log).run(dryRun),
      saved,
      log,
    };
  }

  it('stores the ids it finds and reports the rest', async () => {
    const find = jest
      .fn()
      .mockResolvedValueOnce(11)
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new Error('down'));
    const { run, saved, log } = backfill(find);
    expect(await run()).toEqual({ checked: 3, found: 1, missing: 1, failed: 1 });
    expect(saved).toEqual([[1, 11]]);
    expect(log.info).toHaveBeenCalledWith({ artist: 'B', title: 'Two' }, 'no player found');
    expect(log.warn).toHaveBeenCalled();
  });

  it('writes nothing in a dry run', async () => {
    const { run, saved } = backfill(jest.fn().mockResolvedValue(5), true);
    expect(await run()).toMatchObject({ found: 3 });
    expect(saved).toEqual([]);
  });
});
