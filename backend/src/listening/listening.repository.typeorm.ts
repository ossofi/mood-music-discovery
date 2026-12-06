import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { HistoryConsentRequiredError } from '../common/errors';
import { ListeningEventEntity } from '../database/entities';
import { isCheckViolation } from '../database/pg-errors';
import {
  ListeningEventRecord,
  ListeningRepository,
  NewListeningEvent,
} from './listening.repository';

@Injectable()
export class TypeOrmListeningRepository extends ListeningRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {
    super();
  }

  async playlistBelongsTo(playlistId: number, userId: number): Promise<boolean> {
    const rows = await this.dataSource.query<unknown[]>(
      `SELECT 1 FROM playlist p JOIN quiz_session s ON s.session_id = p.session_id
        WHERE p.playlist_id = $1 AND s.user_id = $2`,
      [playlistId, userId],
    );
    return rows.length > 0;
  }

  async create(event: NewListeningEvent): Promise<ListeningEventRecord> {
    const repository = this.dataSource.getRepository(ListeningEventEntity);
    try {
      const saved = await repository.save(repository.create(event));
      const stored = await repository.findOneByOrFail({ eventId: saved.eventId });
      return {
        eventId: stored.eventId,
        trackId: stored.trackId,
        playlistId: stored.playlistId,
        startedAt: stored.startedAt,
        listenedSeconds: stored.listenedSeconds,
      };
    } catch (error) {
      // trigger enforce_history_consent: the consent was withdrawn between the check and the insert
      if (isCheckViolation(error)) throw new HistoryConsentRequiredError();
      throw error;
    }
  }
}
