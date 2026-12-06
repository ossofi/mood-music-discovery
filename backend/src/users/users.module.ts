import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppUserEntity, ListeningEventEntity } from '../database/entities';
import { UsersController } from './users.controller';
import { UsersRepository } from './users.repository';
import { TypeOrmUsersRepository } from './users.repository.typeorm';
import { UsersService } from './users.service';

@Module({
  imports: [TypeOrmModule.forFeature([AppUserEntity, ListeningEventEntity])],
  controllers: [UsersController],
  providers: [UsersService, { provide: UsersRepository, useClass: TypeOrmUsersRepository }],
  exports: [UsersRepository, UsersService],
})
export class UsersModule {}
