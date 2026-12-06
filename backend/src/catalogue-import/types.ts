/** A track name as listed by a source, before it is matched with the catalogue. */
export interface TopTrack {
  artist: string;
  title: string;
}

/** A tag with its popularity (number of votes). */
export interface TagCount {
  name: string;
  count: number;
}

export interface MoodWeight {
  /** `mood_tag.code`, e.g. `melancholic` */
  tag: string;
  /** 0 < weight <= 1, three decimals (`track_tag.weight`) */
  weight: number;
}

export interface RecordingDetails {
  mbid: string;
  title: string;
  artist: string;
  artistMbid: string;
  releaseYear: number | null;
  durationSec: number | null;
  tags: TagCount[];
}

export interface ArtistInfo {
  country: string | null;
  formedYear: number | null;
  tags: TagCount[];
}

export interface ArtistSummary {
  text: string;
  url: string;
}

export interface TrackToSave {
  artist: { name: string; mbid: string | null; country: string | null; formedYear: number | null };
  track: {
    title: string;
    releaseYear: number | null;
    durationSec: number | null;
    mbid: string | null;
    deezerId: number | null;
  };
  genres: string[];
  tags: MoodWeight[];
  fact: ArtistSummary | null;
}

export interface ImportOptions {
  genres: string[];
  perGenre: number;
  dryRun: boolean;
}

export interface ImportReport {
  considered: number;
  imported: number;
  skippedNoMood: number;
  /** pop artists and artists that already have the maximum number of tracks */
  skippedFiltered: number;
  skippedDuplicate: number;
  failed: number;
}
