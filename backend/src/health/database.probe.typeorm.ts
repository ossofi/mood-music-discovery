import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { DatabaseProbe } from './health.service';

@Injectable()
export class TypeOrmDatabaseProbe extends DatabaseProbe {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {
    super();
  }

  async ping(): Promise<void> {
    await this.dataSource.query('SELECT 1');
  }
}
