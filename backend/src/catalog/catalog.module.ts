import { Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller';
import { CatalogRepository } from './catalog.repository';
import { TypeOrmCatalogRepository } from './catalog.repository.typeorm';
import { CatalogService } from './catalog.service';

@Module({
  controllers: [CatalogController],
  providers: [CatalogService, { provide: CatalogRepository, useClass: TypeOrmCatalogRepository }],
  exports: [CatalogRepository],
})
export class CatalogModule {}
