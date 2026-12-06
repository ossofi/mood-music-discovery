import { FactType } from '../common/constants';

export interface FactRecord {
  factId: number;
  factType: FactType;
  text: string;
  source: { name: string; url: string };
}

export interface RelatedGenreRecord {
  genre: string;
  relationType: 'root_of' | 'subgenre_of' | 'related_to';
  relatedGenre: string;
}

export interface TrackRecord {
  trackId: number;
  title: string;
  releaseYear: number | null;
  artist: { artistId: number; name: string };
  spotifyTrackId: string | null;
  deezerTrackId: number | null;
  genres: string[];
  tags: string[];
  facts: FactRecord[];
  relatedGenres: RelatedGenreRecord[];
  lyrics: { url: string; excerpt: string | null; source: string } | null;
}

export interface ArtistRecord {
  artistId: number;
  name: string;
  originCountry: string | null;
  formedYear: number | null;
  genres: string[];
  facts: FactRecord[];
  tracks: { trackId: number; title: string; releaseYear: number | null }[];
}

export abstract class CatalogRepository {
  abstract findTrack(trackId: number): Promise<TrackRecord | null>;
  abstract findArtist(artistId: number): Promise<ArtistRecord | null>;
  abstract trackExists(trackId: number): Promise<boolean>;
}
