import { Injectable } from '@nestjs/common';
import { TokenService } from '../auth/token.service';
import { AuthenticatedUser } from '../auth/auth.types';
import { Clock } from '../common/clock';
import { UnauthenticatedError, ValidationFailedError } from '../common/errors';
import { toUserDto, UserDto } from './user.mapper';
import { UserChanges, UsersRepository } from './users.repository';

export interface ProfileUpdate {
  displayName?: string;
  historyConsent?: boolean;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly users: UsersRepository,
    private readonly tokens: TokenService,
    private readonly clock: Clock,
  ) {}

  async getMe(userId: number): Promise<UserDto> {
    const user = await this.users.findById(userId);
    if (!user) throw new UnauthenticatedError('The account no longer exists.');
    return toUserDto(user);
  }

  async updateMe(userId: number, update: ProfileUpdate): Promise<UserDto> {
    if (update.displayName === undefined && update.historyConsent === undefined) {
      throw new ValidationFailedError([
        { field: 'body', message: 'Send displayName or historyConsent.' },
      ]);
    }
    const current = await this.users.findById(userId);
    if (!current) throw new UnauthenticatedError('The account no longer exists.');

    const changes: UserChanges = {};
    if (update.displayName !== undefined) changes.displayName = update.displayName;
    if (update.historyConsent !== undefined && update.historyConsent !== current.historyConsent) {
      changes.historyConsent = update.historyConsent;
      changes.historyConsentAt = update.historyConsent ? this.clock.now() : null;
    }
    if (Object.keys(changes).length === 0) return toUserDto(current);

    const updated = await this.users.update(userId, changes);
    if (!updated) throw new UnauthenticatedError('The account no longer exists.');
    return toUserDto(updated);
  }

  async deleteHistory(userId: number): Promise<void> {
    await this.users.deleteHistory(userId);
  }

  /** Right to erasure: removes the account; related rows cascade in the database. */
  async deleteMe(user: AuthenticatedUser): Promise<void> {
    await this.users.delete(user.userId);
    this.tokens.revoke(user);
  }
}
