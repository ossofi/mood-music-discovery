import { normaliseName } from './mood-mapping';
import { TagCount } from './types';

/**
 * The catalogue is about rock and its relatives, so acts that listeners tag as plain pop, dance,
 * hip hop or modern country-pop are left out. "pop rock" and "pop punk" stay: they are rock.
 */
export const EXCLUDED_TAGS: ReadonlySet<string> = new Set([
  'pop',
  'teen pop',
  'dance pop',
  'dance',
  'electropop',
  'country pop',
  'contemporary country',
  'bubblegum pop',
  'hip hop',
  'rap',
  'r&b',
  'contemporary r&b',
  'eurodance',
  'electronic',
  'house',
]);

/** How many tracks of one artist an import run may add: more would fill a playlist with one name. */
export const MAX_TRACKS_PER_ARTIST = 4;

/** True if one of the artist's own tags marks it as mainstream pop (voted by at least two people). */
export function isExcludedArtist(artistTags: TagCount[]): boolean {
  return artistTags.some((t) => t.count >= 2 && EXCLUDED_TAGS.has(normaliseName(t.name)));
}
