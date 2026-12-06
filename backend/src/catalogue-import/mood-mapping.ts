import { MoodWeight, TagCount } from './types';

/**
 * How community tags on MusicBrainz translate into the app's mood tags.
 * `[mood tag code, factor]`: factor 1 = the tag says exactly this mood, lower = it only hints at it.
 * The result is an approximation made by a person (like the weights in the demo data), not a measurement.
 */
export const MOOD_RULES: Readonly<Record<string, ReadonlyArray<readonly [string, number]>>> = {
  calm: [['calm', 1]],
  chill: [
    ['calm', 0.9],
    ['relaxed', 0.7],
  ],
  chillout: [
    ['calm', 0.9],
    ['relaxed', 0.7],
  ],
  mellow: [
    ['calm', 0.9],
    ['relaxed', 0.8],
  ],
  peaceful: [['calm', 1]],
  soft: [['calm', 0.7]],
  acoustic: [['calm', 0.5]],
  ballad: [
    ['melancholic', 0.5],
    ['calm', 0.4],
  ],
  relaxing: [
    ['relaxed', 1],
    ['calm', 0.7],
  ],
  relax: [['relaxed', 1]],
  'laid back': [['relaxed', 0.9]],
  smooth: [['relaxed', 0.7]],
  'easy listening': [['relaxed', 0.8]],
  energetic: [['energetic', 1]],
  energy: [['energetic', 0.9]],
  upbeat: [
    ['energetic', 0.8],
    ['uplifting', 0.6],
  ],
  party: [
    ['energetic', 0.8],
    ['uplifting', 0.5],
  ],
  driving: [['energetic', 0.8]],
  fast: [['energetic', 0.7]],
  powerful: [['energetic', 0.7]],
  'hard rock': [['energetic', 0.6]],
  'heavy metal': [
    ['energetic', 0.6],
    ['angry', 0.4],
  ],
  'thrash metal': [
    ['energetic', 0.8],
    ['angry', 0.6],
  ],
  focus: [['focused', 1]],
  concentration: [['focused', 1]],
  study: [['focused', 0.9]],
  instrumental: [['focused', 0.5]],
  melancholy: [['melancholic', 1]],
  melancholic: [['melancholic', 1]],
  sad: [['melancholic', 0.9]],
  sadness: [['melancholic', 0.9]],
  depressing: [
    ['melancholic', 0.8],
    ['dark', 0.4],
  ],
  lonely: [['melancholic', 0.8]],
  bittersweet: [
    ['melancholic', 0.7],
    ['nostalgic', 0.4],
  ],
  blues: [['melancholic', 0.4]],
  uplifting: [['uplifting', 1]],
  happy: [['uplifting', 0.9]],
  'feel good': [['uplifting', 0.9]],
  joyful: [['uplifting', 0.9]],
  fun: [['uplifting', 0.6]],
  positive: [['uplifting', 0.8]],
  hopeful: [['hopeful', 1]],
  hope: [['hopeful', 0.9]],
  inspiring: [
    ['hopeful', 0.7],
    ['uplifting', 0.5],
  ],
  inspirational: [
    ['hopeful', 0.7],
    ['uplifting', 0.5],
  ],
  optimistic: [['hopeful', 0.8]],
  nostalgic: [['nostalgic', 1]],
  nostalgia: [['nostalgic', 1]],
  oldies: [['nostalgic', 0.7]],
  retro: [['nostalgic', 0.6]],
  '50s': [['nostalgic', 0.5]],
  '60s': [['nostalgic', 0.5]],
  '70s': [['nostalgic', 0.4]],
  'classic rock': [['nostalgic', 0.4]],
  dark: [['dark', 1]],
  gloomy: [['dark', 0.9]],
  brooding: [['dark', 0.9]],
  evil: [['dark', 0.7]],
  doom: [['dark', 0.8]],
  'doom metal': [['dark', 0.8]],
  atmospheric: [
    ['dark', 0.3],
    ['calm', 0.3],
  ],
  angry: [['angry', 1]],
  aggressive: [['angry', 0.9]],
  anger: [['angry', 1]],
  rage: [['angry', 0.9]],
  brutal: [
    ['angry', 0.7],
    ['dark', 0.4],
  ],
  heavy: [
    ['angry', 0.4],
    ['energetic', 0.4],
  ],
  rebellious: [['rebellious', 1]],
  rebel: [['rebellious', 0.9]],
  protest: [['rebellious', 0.8]],
  punk: [
    ['rebellious', 0.6],
    ['energetic', 0.5],
  ],
  'punk rock': [
    ['rebellious', 0.6],
    ['energetic', 0.5],
  ],
  grunge: [
    ['rebellious', 0.5],
    ['angry', 0.4],
  ],
};

/**
 * Genre tags (as used by MusicBrainz and ListenBrainz) and the genres of the database (`genre.code`)
 * they stand for. Subgenres of rock also get `rock`: the schema models them as its children.
 */
export const GENRE_RULES: Readonly<Record<string, ReadonlyArray<string>>> = {
  rock: ['rock'],
  'classic rock': ['rock'],
  'hard rock': ['rock'],
  'blues rock': ['blues', 'rock'],
  'country rock': ['country', 'rock'],
  'alternative rock': ['alternative', 'rock'],
  'indie rock': ['alternative', 'rock'],
  'psychedelic rock': ['psychedelic', 'rock'],
  'progressive rock': ['rock'],
  punk: ['punk', 'rock'],
  'punk rock': ['punk', 'rock'],
  'pop punk': ['punk', 'rock'],
  'post punk': ['post-punk', 'rock'],
  'new wave': ['new-wave', 'rock'],
  'gothic rock': ['goth', 'rock'],
  goth: ['goth', 'rock'],
  grunge: ['grunge', 'rock'],
  metal: ['metal'],
  'heavy metal': ['metal'],
  'thrash metal': ['metal'],
  'doom metal': ['metal'],
  'gothic metal': ['goth', 'metal'],
  blues: ['blues'],
  jazz: ['jazz'],
  country: ['country'],
};

/** Tags the importer asks ListenBrainz about, in this order: one popularity list per tag. */
export const IMPORT_TAGS: ReadonlyArray<string> = [
  'rock',
  'classic rock',
  'hard rock',
  'alternative rock',
  'indie rock',
  'psychedelic rock',
  'punk',
  'post punk',
  'new wave',
  'gothic rock',
  'grunge',
  'metal',
  'heavy metal',
  'thrash metal',
  'doom metal',
  'gothic metal',
  'blues',
  'jazz',
  'country',
];

/** A tag that is only listed far down the popularity list still counts, but less. */
const MIN_STRENGTH = 0.4;
/** Tags of the artist are weaker evidence than tags of the track itself. */
const ARTIST_TAG_SCALE = 0.6;
export const MIN_WEIGHT = 0.15;
export const MAX_TAGS_PER_TRACK = 6;

const normalise = (name: string): string =>
  name.toLowerCase().trim().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ');
const round3 = (value: number): number => Math.round(value * 1000) / 1000;

/** MusicBrainz tags are votes by a few people: five votes already mean "well agreed". */
const VOTES_FOR_FULL_STRENGTH = 5;

function strength(count: number): number {
  const share = Math.min(Math.max(count, 0), VOTES_FOR_FULL_STRENGTH) / VOTES_FOR_FULL_STRENGTH;
  return MIN_STRENGTH + (1 - MIN_STRENGTH) * share;
}

/** Mood tags with weights for one track; empty when listeners' tags say nothing about mood. */
export function deriveMoodWeights(trackTags: TagCount[], artistTags: TagCount[]): MoodWeight[] {
  const best = new Map<string, number>();
  const collect = (tags: TagCount[], scale: number): void => {
    for (const { name, count } of tags) {
      for (const [tag, factor] of MOOD_RULES[normalise(name)] ?? []) {
        const weight = Math.min(1, strength(count) * factor * scale);
        best.set(tag, Math.max(best.get(tag) ?? 0, weight));
      }
    }
  };
  collect(trackTags, 1);
  collect(artistTags, ARTIST_TAG_SCALE);

  return [...best]
    .map(([tag, weight]) => ({ tag, weight: round3(weight) }))
    .filter(({ weight }) => weight >= MIN_WEIGHT)
    .sort((a, b) => b.weight - a.weight || a.tag.localeCompare(b.tag))
    .slice(0, MAX_TAGS_PER_TRACK);
}

const BASE_GENRES: ReadonlySet<string> = new Set(['rock', 'metal', 'blues', 'jazz', 'country']);

/**
 * Database genres of a track. The tag it was found under is only a search result (ListenBrainz also
 * returns loosely related music), so a subgenre such as `goth` or `punk` is kept only when the
 * recording's or the artist's own tags confirm it; the main genre (rock, metal ...) is always kept.
 */
export function deriveGenres(foundUnder: string, tags: TagCount[]): string[] {
  const confirmed = new Set<string>();
  for (const { name } of tags)
    for (const genre of GENRE_RULES[normalise(name)] ?? []) confirmed.add(genre);
  const genres = new Set<string>();
  for (const genre of GENRE_RULES[normalise(foundUnder)] ?? [foundUnder]) {
    if (BASE_GENRES.has(genre) || confirmed.has(genre)) genres.add(genre);
  }
  for (const genre of confirmed) genres.add(genre);
  return [...genres];
}

export const normaliseName = normalise;
