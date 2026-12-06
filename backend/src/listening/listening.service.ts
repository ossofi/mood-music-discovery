import { Injectable } from '@nestjs/common';
import { CatalogRepository } from '../catalog/catalog.repository';
import { HistoryConsentRequiredError, NotFoundError } from '../common/errors';
import { UsersRepository } from '../users/users.repository';
import { IdempotencyStore } from './idempotency-store';
import { ListeningRepository } from './listening.repository';

export interface ListeningEventInput {
  trackId: number;
  playlistId?: number;
  listenedSeconds: number;
}

export interface ListeningEventDto {
  eventId: number;
  trackId: number;
  playlistId: number | null;
  startedAt: string;
  listenedSeconds: number;
}

@Injectable()
export class ListeningService {
  constructor(
    private readonly events: ListeningRepository,
    private readonly users: UsersRepository,
    private readonly catalog: CatalogRepository,
    private readonly idempotency: IdempotencyStore,
  ) {}

  record(
    userId: number,
    input: ListeningEventInput,
    idempotencyKey?: string,
  ): Promise<ListeningEventDto> {
    const store = () => this.store(userId, input);
    return idempotencyKey ? this.idempotency.run(String(userId), idempotencyKey, store) : store();
  }

  private async store(userId: number, input: ListeningEventInput): Promise<ListeningEventDto> {
    const user = await this.users.findById(userId);
    if (!user?.historyConsent) throw new HistoryConsentRequiredError();

    if (!(await this.catalog.trackExists(input.trackId)))
      throw new NotFoundError(`Track ${input.trackId}`);
    if (
      input.playlistId !== undefined &&
      !(await this.events.playlistBelongsTo(input.playlistId, userId))
    ) {
      throw new NotFoundError(`Playlist ${input.playlistId}`);
    }

    const event = await this.events.create({
      userId,
      trackId: input.trackId,
      playlistId: input.playlistId ?? null,
      listenedSeconds: input.listenedSeconds,
    });
    return { ...event, startedAt: event.startedAt.toISOString() };
  }
}
