import { IMPORT_TAGS, normaliseName } from './mood-mapping';

const DEFAULT_PER_GENRE = 15;
const MAX_PER_GENRE = 100;
const DEFAULT_CONTACT = 'https://github.com/ossofi/mood-music-discovery';

export interface ImportConfig {
  genres: string[];
  perGenre: number;
  dryRun: boolean;
  /** Sent in the User-Agent so MusicBrainz and Wikipedia can reach the owner of the script. */
  contact: string;
}

type Env = Record<string, string | undefined>;

export function loadImportConfig(env: Env): ImportConfig {
  const problems: string[] = [];
  const perGenre = Number(env.IMPORT_TRACKS_PER_GENRE ?? DEFAULT_PER_GENRE);
  if (!Number.isInteger(perGenre) || perGenre < 1 || perGenre > MAX_PER_GENRE)
    problems.push(`IMPORT_TRACKS_PER_GENRE must be a whole number from 1 to ${MAX_PER_GENRE}`);

  const genres = (env.IMPORT_GENRES ? env.IMPORT_GENRES.split(',') : [...IMPORT_TAGS])
    .map(normaliseName)
    .filter(Boolean);
  const unknown = genres.filter((g) => !IMPORT_TAGS.includes(g));
  if (genres.length === 0 || unknown.length > 0)
    problems.push(`IMPORT_GENRES must list tags from: ${IMPORT_TAGS.join(', ')}`);

  if (problems.length > 0)
    throw new Error(`Invalid import configuration:\n- ${problems.join('\n- ')}`);
  return {
    genres,
    perGenre,
    dryRun: ['1', 'true', 'yes'].includes((env.IMPORT_DRY_RUN ?? '').toLowerCase()),
    contact: env.IMPORT_CONTACT?.trim() || DEFAULT_CONTACT,
  };
}
