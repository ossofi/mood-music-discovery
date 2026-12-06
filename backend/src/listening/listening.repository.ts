export interface NewListeningEvent {
  userId: number;
  trackId: number;
  playlistId: number | null;
  listenedSeconds: number;
}

export interface ListeningEventRecord {
  eventId: number;
  trackId: number;
  playlistId: number | null;
  startedAt: Date;
  listenedSeconds: number;
}

export abstract class ListeningRepository {
  abstract playlistBelongsTo(playlistId: number, userId: number): Promise<boolean>;
  /** Throws HistoryConsentRequiredError if the database refuses the row (consent withdrawn meanwhile). */
  abstract create(event: NewListeningEvent): Promise<ListeningEventRecord>;
}
