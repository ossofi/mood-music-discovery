import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EmailAlreadyRegisteredError } from '../common/errors';
import { isUniqueViolation } from '../database/pg-errors';
import { AppUserEntity, ListeningEventEntity } from '../database/entities';
import {
  NewUser,
  UserChanges,
  UserRecord,
  UsersRepository,
  UserWithHash,
} from './users.repository';

function toRecord(entity: AppUserEntity): UserRecord {
  return {
    userId: entity.userId,
    email: entity.email,
    displayName: entity.displayName,
    historyConsent: entity.historyConsent,
    isActive: entity.isActive,
    createdAt: entity.createdAt,
  };
}

@Injectable()
export class TypeOrmUsersRepository extends UsersRepository {
  constructor(
    @InjectRepository(AppUserEntity) private readonly users: Repository<AppUserEntity>,
    @InjectRepository(ListeningEventEntity)
    private readonly events: Repository<ListeningEventEntity>,
  ) {
    super();
  }

  async create(user: NewUser): Promise<UserRecord> {
    try {
      const saved = await this.users.save(this.users.create(user));
      return toRecord(saved);
    } catch (error) {
      if (isUniqueViolation(error)) throw new EmailAlreadyRegisteredError();
      throw error;
    }
  }

  async findById(userId: number): Promise<UserRecord | null> {
    const entity = await this.users.findOneBy({ userId, isActive: true });
    return entity ? toRecord(entity) : null;
  }

  async findByEmailWithHash(email: string): Promise<UserWithHash | null> {
    const entity = await this.users
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.email = :email', { email })
      .getOne();
    return entity ? { ...toRecord(entity), passwordHash: entity.passwordHash } : null;
  }

  async update(userId: number, changes: UserChanges): Promise<UserRecord | null> {
    const result = await this.users.update({ userId, isActive: true }, changes);
    if (!result.affected) return null;
    return this.findById(userId);
  }

  async deleteHistory(userId: number): Promise<void> {
    await this.events.delete({ userId });
  }

  async delete(userId: number): Promise<void> {
    await this.users.delete({ userId }); // quiz sessions, playlists and events cascade in the database
  }
}
