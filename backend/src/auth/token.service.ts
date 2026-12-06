import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AUTH_SCHEME } from '../common/constants';
import { TokenExpiredError, UnauthenticatedError } from '../common/errors';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { AccessToken, AuthenticatedUser } from './auth.types';
import { TokenDenylist } from './token-denylist';

interface JwtPayload {
  sub?: string;
  jti?: string;
  exp?: number;
}

/** Issues and checks access tokens. Signing is delegated to @nestjs/jwt (no custom crypto). */
@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly denylist: TokenDenylist,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async issue(userId: number): Promise<AccessToken> {
    const accessToken = await this.jwt.signAsync(
      {},
      { subject: String(userId), jwtid: randomUUID(), expiresIn: this.config.jwt.expiresInSeconds },
    );
    return { accessToken, tokenType: AUTH_SCHEME, expiresIn: this.config.jwt.expiresInSeconds };
  }

  async authenticate(token: string): Promise<AuthenticatedUser> {
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch (error) {
      if ((error as Error).name === 'TokenExpiredError') throw new TokenExpiredError();
      throw new UnauthenticatedError('The access token is not valid.');
    }
    const userId = Number(payload.sub);
    if (!Number.isSafeInteger(userId) || !payload.jti || !payload.exp)
      throw new UnauthenticatedError('The access token is not valid.');
    if (this.denylist.isRevoked(payload.jti))
      throw new UnauthenticatedError('The access token has been revoked. Sign in again.');
    return { userId, jti: payload.jti, exp: payload.exp };
  }

  revoke(user: AuthenticatedUser): void {
    this.denylist.revoke(user.jti, user.exp);
  }
}
