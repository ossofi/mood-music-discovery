import { DataSource } from 'typeorm';
import { PlayerStore } from './ports';

export class TypeOrmPlayerStore extends PlayerStore {
  constructor(private readonly dataSource: DataSource) {
    super();
  }

  tracksWithoutPlayer(): Promise<{ trackId: number; artist: string; title: string }[]> {
    return this.dataSource
      .query<{ track_id: number; artist: string; title: string }[]>(
        `SELECT t.track_id, a.name AS artist, t.title
           FROM track t JOIN artist a USING (artist_id)
          WHERE t.deezer_track_id IS NULL ORDER BY t.track_id`,
      )
      .then((rows) => rows.map((r) => ({ trackId: r.track_id, artist: r.artist, title: r.title })));
  }

  async savePlayer(trackId: number, deezerId: number): Promise<void> {
    await this.dataSource.query(`UPDATE track SET deezer_track_id = $2 WHERE track_id = $1`, [
      trackId,
      deezerId,
    ]);
  }
}
