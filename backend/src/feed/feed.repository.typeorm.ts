import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { FactType } from '../common/constants';
import { FeedPosition, FeedRepository, FeedRow } from './feed.repository';

@Injectable()
export class TypeOrmFeedRepository extends FeedRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {
    super();
  }

  async findPage(userId: number, limit: number, after?: FeedPosition): Promise<FeedRow[]> {
    const rows = await this.dataSource.query<
      {
        fact_id: string;
        fact_type: FactType;
        fact_text: string;
        source_name: string;
        source_url: string;
        last_listened_at: Date;
        cursor_time: string;
      }[]
    >(
      `SELECT fact_id, fact_type, fact_text, source_name, source_url, last_listened_at,
              to_char(last_listened_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_time
         FROM v_user_feed
        WHERE user_id = $1
          AND ($2::timestamptz IS NULL OR (last_listened_at, fact_id) < ($2::timestamptz, $3::bigint))
        ORDER BY last_listened_at DESC, fact_id DESC
        LIMIT $4`,
      [userId, after?.time ?? null, after?.factId ?? null, limit],
    );
    return rows.map((r) => ({
      factId: Number(r.fact_id),
      factType: r.fact_type,
      text: r.fact_text,
      source: { name: r.source_name, url: r.source_url },
      lastListenedAt: r.last_listened_at,
      cursorTime: r.cursor_time,
    }));
  }
}
