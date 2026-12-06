import { ArtistInfo, ArtistSummary, RecordingDetails, TrackToSave } from './types';

/** ListenBrainz: the most listened-to recordings (MusicBrainz ids) that carry a genre tag. */
export abstract class PopularitySource {
  abstract topRecordings(genreTag: string, limit: number): Promise<string[]>;
}

/** MusicBrainz: a recording with its artist and the tags the community gave them. */
export abstract class MusicBrainzSource {
  abstract recording(mbid: string): Promise<RecordingDetails | null>;
  abstract artist(mbid: string): Promise<ArtistInfo | null>;
}

/** Wikipedia: a short, linkable description of an artist. */
export abstract class WikipediaSource {
  abstract artistSummary(name: string): Promise<ArtistSummary | null>;
}

/** Deezer: the id of a track, used to show Deezer's official player. */
export abstract class DeezerSource {
  abstract findTrackId(artist: string, title: string): Promise<number | null>;
}

/** Tracks already in the database that still need a player id. */
export abstract class PlayerStore {
  abstract tracksWithoutPlayer(): Promise<{ trackId: number; artist: string; title: string }[]>;
  abstract savePlayer(trackId: number, deezerId: number): Promise<void>;
}

export abstract class CatalogueStore {
  /** Inserts or updates the track and everything attached to it. Safe to repeat. */
  abstract saveTrack(input: TrackToSave): Promise<{ trackId: number; created: boolean }>;
}

export interface ImportLog {
  info(context: object, message: string): void;
  warn(context: object, message: string): void;
}

/** JSON over HTTP GET. `null` means "404 not found". */
export abstract class HttpJson {
  abstract get<T>(url: string): Promise<T | null>;
}
