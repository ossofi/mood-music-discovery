import { Module } from '@nestjs/common';
import { PlaylistsController } from './playlists.controller';
import { PlaylistsRepository } from './playlists.repository';
import { TypeOrmPlaylistsRepository } from './playlists.repository.typeorm';
import { PlaylistsService } from './playlists.service';

@Module({
  controllers: [PlaylistsController],
  providers: [
    PlaylistsService,
    { provide: PlaylistsRepository, useClass: TypeOrmPlaylistsRepository },
  ],
})
export class PlaylistsModule {}
