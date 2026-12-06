import { Injectable } from '@nestjs/common';
import { Limits } from '../common/constants';
import { InvalidCredentialsError, ValidationFailedError } from '../common/errors';
import { toUserDto, UserDto } from '../users/user.mapper';
import { UsersRepository } from '../users/users.repository';
import { AccessToken, AuthenticatedUser } from './auth.types';
import { LoginAttempts } from './login-attempts';
import { PasswordHasher } from './password-hasher';
import { TokenService } from './token.service';

export interface AuthResult extends AccessToken {
  user: UserDto;
}

export interface Credentials {
  email: string;
  password: string;
  displayName?: string;
}

/** E-mail is case-insensitive: it is stored and compared trimmed and lower-cased. */
export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
    private readonly attempts: LoginAttempts,
  ) {}

  async register(input: Credentials): Promise<AuthResult> {
    // bcrypt only reads the first 72 bytes; refuse longer input instead of silently truncating it
    if (Buffer.byteLength(input.password, 'utf8') > Limits.PASSWORD_MAX_BYTES) {
      throw new ValidationFailedError([
        { field: 'password', message: `Must be at most ${Limits.PASSWORD_MAX_BYTES} bytes.` },
      ]);
    }
    const passwordHash = await this.hasher.hash(input.password);
    const user = await this.users.create({
      email: normalizeEmail(input.email),
      passwordHash,
      displayName: input.displayName ?? null,
      historyConsent: false,
      historyConsentAt: null,
    });
    return { ...(await this.tokens.issue(user.userId)), user: toUserDto(user) };
  }

  async login(input: Credentials): Promise<AuthResult> {
    const email = normalizeEmail(input.email);
    this.attempts.assertAllowed(email);

    const found = await this.users.findByEmailWithHash(email);
    const valid = found?.isActive
      ? await this.hasher.verify(input.password, found.passwordHash)
      : await this.hasher.verifyDummy(input.password).then(() => false);

    if (!found || !valid) {
      this.attempts.recordFailure(email);
      throw new InvalidCredentialsError(); // same answer for "no such user" and "wrong password"
    }
    this.attempts.recordSuccess(email);
    return { ...(await this.tokens.issue(found.userId)), user: toUserDto(found) };
  }

  logout(user: AuthenticatedUser): void {
    this.tokens.revoke(user);
  }
}
