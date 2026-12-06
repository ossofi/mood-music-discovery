import { DeezerSource, HttpJson } from './ports';

const BASE = 'https://api.deezer.com/search/track';

interface DeezerSearch {
  data?: { id?: number; title?: string; artist?: { name?: string } }[];
}

/** "Road Trippin’ (Remastered)" and "Road Trippin' - Remastered 2020" are the same song. */
export function simplify(text: string | undefined): string {
  return (text ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[([].*?[)\]]/g, ' ')
    .replace(/\s-\s.*$/, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

export class DeezerClient extends DeezerSource {
  constructor(private readonly http: HttpJson) {
    super();
  }

  async findTrackId(artist: string, title: string): Promise<number | null> {
    const clean = (text: string): string => text.replace(/"/g, '');
    // first the precise fielded search, then a loose one: Deezer's fielded search misses titles with punctuation
    for (const query of [
      `artist:"${clean(artist)}" track:"${clean(title)}"`,
      `${clean(artist)} ${clean(title)}`,
    ]) {
      const body = await this.http.get<DeezerSearch>(
        `${BASE}?q=${encodeURIComponent(query)}&limit=10`,
      );
      // Deezer answers errors with HTTP 200 and no `data`; a wrong match would play a wrong song, so both names must match
      const match = (body?.data ?? []).find(
        (t) =>
          Number.isInteger(t.id) &&
          (t.id as number) > 0 &&
          simplify(t.title) === simplify(title) &&
          simplify(t.artist?.name) === simplify(artist),
      );
      if (match) return match.id as number;
    }
    return null;
  }
}
