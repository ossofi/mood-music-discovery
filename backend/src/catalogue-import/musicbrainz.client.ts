import { HttpJson, MusicBrainzSource } from './ports';
import { ArtistInfo, RecordingDetails, TagCount } from './types';

const BASE = 'https://musicbrainz.org/ws/2';
const MAX_DURATION_SEC = 7200;

interface RawTag {
  name?: string;
  count?: number;
}
interface RecordingLookup {
  id: string;
  title?: string;
  length?: number | null;
  'first-release-date'?: string;
  tags?: RawTag[];
  genres?: RawTag[];
  'artist-credit'?: { name?: string; artist?: { id?: string; name?: string } }[];
}
interface ArtistLookup {
  type?: string;
  country?: string;
  'life-span'?: { begin?: string };
  tags?: RawTag[];
  genres?: RawTag[];
}

const yearOf = (date: string | undefined, min: number, max: number): number | null => {
  const year = Number(date?.slice(0, 4));
  return Number.isInteger(year) && year >= min && year <= max ? year : null;
};

/** Genres are tags too, but the server may list them separately: merge both, keeping the larger vote count. */
function tagsOf(...lists: (RawTag[] | undefined)[]): TagCount[] {
  const best = new Map<string, number>();
  for (const list of lists)
    for (const { name, count } of list ?? [])
      if (name) best.set(name, Math.max(best.get(name) ?? 0, Number(count) || 0));
  return [...best].map(([name, count]) => ({ name, count }));
}

export class MusicBrainzClient extends MusicBrainzSource {
  constructor(private readonly http: HttpJson) {
    super();
  }

  async recording(mbid: string): Promise<RecordingDetails | null> {
    const body = await this.http.get<RecordingLookup>(
      `${BASE}/recording/${encodeURIComponent(mbid)}?inc=artist-credits+tags+genres&fmt=json`,
    );
    const credit = body?.['artist-credit']?.[0];
    const artistMbid = credit?.artist?.id;
    const artist = credit?.artist?.name ?? credit?.name;
    if (!body?.title || !artist || !artistMbid) return null;
    const seconds = body.length ? Math.round(body.length / 1000) : 0;
    return {
      mbid: body.id,
      title: body.title,
      artist,
      artistMbid,
      releaseYear: yearOf(body['first-release-date'], 1900, 2100),
      durationSec: seconds > 0 && seconds <= MAX_DURATION_SEC ? seconds : null,
      tags: tagsOf(body.tags, body.genres),
    };
  }

  async artist(mbid: string): Promise<ArtistInfo | null> {
    const body = await this.http.get<ArtistLookup>(
      `${BASE}/artist/${encodeURIComponent(mbid)}?inc=tags+genres&fmt=json`,
    );
    if (!body) return null;
    return {
      country: body.country && /^[A-Z]{2}$/.test(body.country) ? body.country : null,
      // for a person the life span starts at birth, so only groups have a "formed" year
      formedYear: body.type === 'Group' ? yearOf(body['life-span']?.begin, 1850, 2100) : null,
      tags: tagsOf(body.tags, body.genres),
    };
  }
}
