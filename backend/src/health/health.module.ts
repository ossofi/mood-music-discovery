import { Module } from '@nestjs/common';
import { TypeOrmDatabaseProbe } from './database.probe.typeorm';
import { HealthController } from './health.controller';
import { DatabaseProbe, HealthService } from './health.service';

@Module({
  controllers: [HealthController],
  providers: [HealthService, { provide: DatabaseProbe, useClass: TypeOrmDatabaseProbe }],
})
export class HealthModule {}
