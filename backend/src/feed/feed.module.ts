import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { FeedController } from './feed.controller';
import { FeedRepository } from './feed.repository';
import { TypeOrmFeedRepository } from './feed.repository.typeorm';
import { FeedService } from './feed.service';

@Module({
  imports: [UsersModule],
  controllers: [FeedController],
  providers: [FeedService, { provide: FeedRepository, useClass: TypeOrmFeedRepository }],
})
export class FeedModule {}
