import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { UsersModule } from '../users/users.module';
import { IdempotencyStore } from './idempotency-store';
import { ListeningController } from './listening.controller';
import { ListeningRepository } from './listening.repository';
import { TypeOrmListeningRepository } from './listening.repository.typeorm';
import { ListeningService } from './listening.service';

@Module({
  imports: [CatalogModule, UsersModule],
  controllers: [ListeningController],
  providers: [
    ListeningService,
    IdempotencyStore,
    { provide: ListeningRepository, useClass: TypeOrmListeningRepository },
  ],
})
export class ListeningModule {}
