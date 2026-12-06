import { HttpJson, PopularitySource } from './ports';

const BASE = 'https://api.listenbrainz.org/1/lb-radio/tags';
const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Only the more popular half of the recordings of a tag: unknown demos are not useful for a music app. */
const POPULARITY_FROM = 0.5;

interface RadioItem {
  recording_mbid?: string;
}

/** Reads the list from either `[...]` or `{ payload: [...] }` so a small change of envelope does not break the import. */
function items(body: unknown): RadioItem[] {
  if (Array.isArray(body)) return body as RadioItem[];
  const inner = (body as { payload?: unknown } | null)?.payload;
  return Array.isArray(inner) ? (inner as RadioItem[]) : [];
}

export class ListenBrainzClient extends PopularitySource {
  constructor(private readonly http: HttpJson) {
    super();
  }

  async topRecordings(genreTag: string, limit: number): Promise<string[]> {
    const query = new URLSearchParams({
      tag: genreTag,
      operator: 'OR',
      pop_begin: String(POPULARITY_FROM),
      pop_end: '1',
      count: String(limit),
    });
    const body = await this.http.get<unknown>(`${BASE}?${query.toString()}`);
    const seen = new Set<string>();
    for (const item of items(body)) {
      if (item.recording_mbid && MBID.test(item.recording_mbid))
        seen.add(item.recording_mbid.toLowerCase());
    }
    return [...seen];
  }
}
