import { titleCandidates, pageUrlFor, toArtistSummary, WikipediaPage } from './facts';
import { HttpJson, WikipediaSource } from './ports';
import { ArtistSummary } from './types';

export class WikipediaClient extends WikipediaSource {
  constructor(private readonly http: HttpJson) {
    super();
  }

  async artistSummary(name: string): Promise<ArtistSummary | null> {
    for (const title of titleCandidates(name)) {
      const summary = toArtistSummary(await this.http.get<WikipediaPage>(pageUrlFor(title)));
      if (summary) return summary;
    }
    return null;
  }
}
