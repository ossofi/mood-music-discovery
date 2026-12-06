import { FactType } from '../common/constants';

export interface FeedRow {
  factId: number;
  factType: FactType;
  text: string;
  source: { name: string; url: string };
  lastListenedAt: Date;
  /** Microsecond-exact timestamp text used for the keyset cursor. */
  cursorTime: string;
}

export interface FeedPosition {
  time: string;
  factId: number;
}

export abstract class FeedRepository {
  /** Up to `limit` rows after `after` (exclusive), most recently listened first. */
  abstract findPage(userId: number, limit: number, after?: FeedPosition): Promise<FeedRow[]>;
}
