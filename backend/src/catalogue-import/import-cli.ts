import pino from 'pino';
import { DataSource } from 'typeorm';
import { loadConfig } from '../config/load-config';
import { buildDataSourceOptions } from '../database/data-source.options';
import { TypeOrmCatalogueStore } from './catalogue.store.typeorm';
import { DeezerClient } from './deezer.client';
import { FetchHttpClient } from './http.client';
import { loadImportConfig } from './import-config';
import { CatalogueImporter } from './importer.service';
import { ListenBrainzClient } from './listenbrainz.client';
import { PlayerBackfill } from './player-backfill.service';
import { TypeOrmPlayerStore } from './player.store.typeorm';
import { MusicBrainzClient } from './musicbrainz.client';
import { WikipediaClient } from './wikipedia.client';

const MUSICBRAINZ_INTERVAL_MS = 1100; // the service allows one request per second

/** `npm run import:catalogue` - fills the database with real tracks, tags and artist facts. */
async function main(): Promise<void> {
  const log = pino({ level: 'info' });
  const importConfig = loadImportConfig(process.env);
  const dbConfig = loadConfig({
    ...process.env,
    JWT_SECRET: process.env.JWT_SECRET ?? 'x'.repeat(32),
  });
  const dataSource = await new DataSource(buildDataSourceOptions(dbConfig)).initialize();
  try {
    const http = new FetchHttpClient({
      userAgent: `MoodSwing/1.0 (${importConfig.contact})`,
      minIntervalMs: {
        'musicbrainz.org': MUSICBRAINZ_INTERVAL_MS,
        'api.listenbrainz.org': 250,
        'en.wikipedia.org': 100,
        'api.deezer.com': 250,
      },
    });
    if (['1', 'true', 'yes'].includes((process.env.IMPORT_PLAYERS_ONLY ?? '').toLowerCase())) {
      // only look up Deezer players for tracks that are already in the database
      const backfill = new PlayerBackfill(
        new DeezerClient(http),
        new TypeOrmPlayerStore(dataSource),
        log,
      );
      log.info(await backfill.run(importConfig.dryRun), 'player lookup finished');
      return;
    }
    const importer = new CatalogueImporter(
      new ListenBrainzClient(http),
      new MusicBrainzClient(http),
      new WikipediaClient(http),
      new DeezerClient(http),
      new TypeOrmCatalogueStore(dataSource),
      log,
    );
    const report = await importer.run(importConfig);
    await dataSource.query('REFRESH MATERIALIZED VIEW mv_tag_coverage').catch(() => undefined); // needs table owner: optional
    log.info(report, 'import finished');
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${JSON.stringify({ msg: 'import failed', error: String(error) })}\n`);
  process.exit(1);
});
