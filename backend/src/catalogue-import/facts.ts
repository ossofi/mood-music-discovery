import { ArtistSummary } from './types';

const FACT_MIN = 10;
const FACT_MAX = 500;
const FACT_TARGET = 420;

/** Words in a Wikipedia short description that tell us the page is about a musical act. */
const MUSIC_WORDS =
  /\b(band|singer|musician|guitarist|songwriter|vocalist|group|duo|trio|composer|pianist|drummer|bassist|saxophonist|trumpeter|bandleader|instrumentalist|rapper|rock|metal|blues|jazz|country)\b/i;

export interface WikipediaPage {
  type?: string;
  title?: string;
  description?: string;
  extract?: string;
  content_urls?: { desktop?: { page?: string } };
}

/** Page titles to try for an artist, most likely first (Wikipedia disambiguates with a suffix). */
export function titleCandidates(name: string): string[] {
  return [name, `${name} (band)`, `${name} (musician)`, `${name} (singer)`];
}

export function pageUrlFor(title: string): string {
  return `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`;
}

/** Whole sentences, at most ~420 characters, never above the 500 characters the database allows. */
export function buildFactText(extract: string): string | null {
  const text = extract.replace(/\s+/g, ' ').trim();
  if (text.length < FACT_MIN) return null;
  const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z"'(])/);
  let result = '';
  for (const sentence of sentences) {
    const next = result ? `${result} ${sentence}` : sentence;
    if (next.length > FACT_TARGET && result) break;
    result = next;
  }
  if (result.length > FACT_MAX) {
    const cut = result.slice(0, FACT_MAX - 1);
    result = `${cut.slice(0, cut.lastIndexOf(' '))}…`;
  }
  return result.length >= FACT_MIN ? result : null;
}

/** Accepts only a normal article about a musical act (not a disambiguation page or a namesake). */
export function toArtistSummary(page: WikipediaPage | null): ArtistSummary | null {
  if (!page || page.type !== 'standard' || !page.extract) return null;
  if (!MUSIC_WORDS.test(`${page.description ?? ''}`)) return null;
  const url = page.content_urls?.desktop?.page;
  const text = buildFactText(page.extract);
  return url && /^https?:\/\//.test(url) && text ? { text, url } : null;
}
