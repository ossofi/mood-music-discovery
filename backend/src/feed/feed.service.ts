import { Injectable } from '@nestjs/common';
import { decodeCursor, encodeCursor } from '../common/cursor';
import { FactType } from '../common/constants';
import { UsersRepository } from '../users/users.repository';
import { FeedPosition, FeedRepository } from './feed.repository';

export interface FeedItemDto {
  factId: number;
  factType: FactType;
  text: string;
  source: { name: string; url: string };
  lastListenedAt: string;
}

export interface FeedPageDto {
  items: FeedItemDto[];
  nextCursor: string | null;
}

const isFeedCursor = (value: unknown): value is { t: string; f: number } =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { t?: unknown }).t === 'string' &&
  !Number.isNaN(Date.parse((value as { t: string }).t)) &&
  Number.isSafeInteger((value as { f?: unknown }).f);

@Injectable()
export class FeedService {
  constructor(
    private readonly feed: FeedRepository,
    private readonly users: UsersRepository,
  ) {}

  async getFeed(userId: number, limit: number, cursor?: string): Promise<FeedPageDto> {
    const decoded = decodeCursor(cursor, isFeedCursor);
    const user = await this.users.findById(userId);
    if (!user?.historyConsent) return { items: [], nextCursor: null }; // no consent -> no history -> empty feed

    const after: FeedPosition | undefined = decoded
      ? { time: decoded.t, factId: decoded.f }
      : undefined;
    const rows = await this.feed.findPage(userId, limit + 1, after);
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: page.map((row) => ({
        factId: row.factId,
        factType: row.factType,
        text: row.text,
        source: row.source,
        lastListenedAt: row.lastListenedAt.toISOString(),
      })),
      nextCursor:
        rows.length > limit && last ? encodeCursor({ t: last.cursorTime, f: last.factId }) : null,
    };
  }
}
