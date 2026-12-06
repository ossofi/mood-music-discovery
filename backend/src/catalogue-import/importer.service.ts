import {
  CatalogueStore,
  DeezerSource,
  ImportLog,
  MusicBrainzSource,
  PopularitySource,
  WikipediaSource,
} from './ports';
import { isExcludedArtist, MAX_TRACKS_PER_ARTIST } from './artist-filter';
import { deriveGenres, deriveMoodWeights } from './mood-mapping';
import { ArtistInfo, ArtistSummary, ImportOptions, ImportReport } from './types';

/** Some recordings are duplicates, have no mood tags or are not found: ask for more than we keep. */
const CANDIDATE_FACTOR = 3;
const MAX_CANDIDATES = 300;

type Outcome = 'imported' | 'no-mood' | 'not-found' | 'excluded' | 'artist-full';

/**
 * Builds the catalogue: popular recordings per genre (ListenBrainz) -> title, artist, ids and community
 * tags (MusicBrainz) -> artist facts (Wikipedia) -> database. A failure on one track is logged and does
 * not stop the run; running again updates what exists instead of duplicating it.
 */
export class CatalogueImporter {
  private readonly artistInfo = new Map<string, Promise<ArtistInfo | null>>();
  private readonly perArtist = new Map<string, number>();
  private readonly artistFacts = new Map<string, Promise<ArtistSummary | null>>();

  constructor(
    private readonly popularity: PopularitySource,
    private readonly musicBrainz: MusicBrainzSource,
    private readonly wikipedia: WikipediaSource,
    private readonly deezer: DeezerSource,
    private readonly store: CatalogueStore,
    private readonly log: ImportLog,
  ) {}

  async run(options: ImportOptions): Promise<ImportReport> {
    const report: ImportReport = {
      considered: 0,
      imported: 0,
      skippedNoMood: 0,
      skippedFiltered: 0,
      skippedDuplicate: 0,
      failed: 0,
    };
    const seen = new Set<string>();

    for (const genre of options.genres) {
      let candidates: string[];
      try {
        candidates = await this.popularity.topRecordings(
          genre,
          Math.min(options.perGenre * CANDIDATE_FACTOR, MAX_CANDIDATES),
        );
      } catch (error) {
        report.failed++; // one unreachable genre must not stop the whole import
        this.log.warn({ genre, error: String(error) }, 'genre skipped');
        continue;
      }
      let importedInGenre = 0;
      for (const mbid of candidates) {
        if (importedInGenre >= options.perGenre) break;
        if (seen.has(mbid)) {
          report.skippedDuplicate++;
          continue;
        }
        seen.add(mbid);
        report.considered++;
        try {
          const outcome = await this.importRecording(mbid, genre, options.dryRun);
          if (outcome === 'imported') {
            report.imported++;
            importedInGenre++;
          } else if (outcome === 'excluded' || outcome === 'artist-full') report.skippedFiltered++;
          else report.skippedNoMood++;
        } catch (error) {
          report.failed++;
          this.log.warn({ recording: mbid, error: String(error) }, 'track skipped');
        }
      }
      this.log.info({ genre, imported: importedInGenre }, 'genre done');
    }
    return report;
  }

  private async importRecording(mbid: string, genre: string, dryRun: boolean): Promise<Outcome> {
    const recording = await this.musicBrainz.recording(mbid);
    if (!recording) return 'not-found';
    const info = await this.cached(this.artistInfo, recording.artistMbid, () =>
      this.musicBrainz.artist(recording.artistMbid),
    );
    const artistTags = info?.tags ?? [];
    if (isExcludedArtist(artistTags)) return 'excluded';
    if ((this.perArtist.get(recording.artistMbid) ?? 0) >= MAX_TRACKS_PER_ARTIST)
      return 'artist-full';
    const tags = deriveMoodWeights(recording.tags, artistTags);
    if (tags.length === 0) return 'no-mood'; // a track without a mood can never be recommended

    const fact = await this.cached(this.artistFacts, recording.artist, () =>
      this.wikipedia.artistSummary(recording.artist),
    );

    const deezerId = await this.playerId(recording.artist, recording.title);

    if (!dryRun) {
      await this.store.saveTrack({
        artist: {
          name: recording.artist,
          mbid: recording.artistMbid,
          country: info?.country ?? null,
          formedYear: info?.formedYear ?? null,
        },
        track: {
          title: recording.title,
          releaseYear: recording.releaseYear,
          durationSec: recording.durationSec,
          mbid: recording.mbid,
          deezerId,
        },
        genres: deriveGenres(genre, [...recording.tags, ...artistTags]),
        tags,
        fact,
      });
    }
    this.perArtist.set(recording.artistMbid, (this.perArtist.get(recording.artistMbid) ?? 0) + 1);
    this.log.info(
      { artist: recording.artist, title: recording.title, tags: tags.length, dryRun },
      'track imported',
    );
    return 'imported';
  }

  /** The player is a bonus: if Deezer is unreachable the track is still imported, just without a player. */
  private async playerId(artist: string, title: string): Promise<number | null> {
    try {
      return await this.deezer.findTrackId(artist, title);
    } catch (error) {
      this.log.warn({ artist, title, error: String(error) }, 'no player id');
      return null;
    }
  }

  /** One request per artist, however many of its tracks are imported. */
  private cached<T>(
    cache: Map<string, Promise<T>>,
    key: string,
    load: () => Promise<T>,
  ): Promise<T> {
    const existing = cache.get(key);
    if (existing) return existing;
    const created = load().catch((error: unknown) => {
      cache.delete(key); // do not remember a failure
      throw error;
    });
    cache.set(key, created);
    return created;
  }
}
