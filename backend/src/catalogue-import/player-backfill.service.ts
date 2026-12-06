import { DeezerSource, ImportLog, PlayerStore } from './ports';

export interface BackfillReport {
  checked: number;
  found: number;
  missing: number;
  failed: number;
}

/** Looks up a Deezer player id for every track that has none yet. Safe to repeat. */
export class PlayerBackfill {
  constructor(
    private readonly deezer: DeezerSource,
    private readonly store: PlayerStore,
    private readonly log: ImportLog,
  ) {}

  async run(dryRun: boolean): Promise<BackfillReport> {
    const report: BackfillReport = { checked: 0, found: 0, missing: 0, failed: 0 };
    for (const track of await this.store.tracksWithoutPlayer()) {
      report.checked++;
      try {
        const id = await this.deezer.findTrackId(track.artist, track.title);
        if (id === null) {
          report.missing++;
          this.log.info({ artist: track.artist, title: track.title }, 'no player found');
          continue;
        }
        if (!dryRun) await this.store.savePlayer(track.trackId, id);
        report.found++;
      } catch (error) {
        report.failed++;
        this.log.warn(
          { artist: track.artist, title: track.title, error: String(error) },
          'player lookup failed',
        );
      }
    }
    return report;
  }
}
