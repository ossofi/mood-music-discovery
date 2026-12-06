import { Injectable } from '@nestjs/common';
import { Clock } from '../common/clock';

/**
 * Tokens revoked by sign-out or account deletion, kept until they would expire anyway.
 * In memory (documented limit: per instance, cleared on restart).
 */
@Injectable()
export class TokenDenylist {
  private readonly revoked = new Map<string, number>(); // jti -> expiry (epoch seconds)

  constructor(private readonly clock: Clock) {}

  revoke(jti: string, expiresAt: number): void {
    this.sweep();
    this.revoked.set(jti, expiresAt);
  }

  isRevoked(jti: string): boolean {
    return this.revoked.has(jti);
  }

  private sweep(): void {
    const nowSeconds = this.clock.now().getTime() / 1000;
    for (const [jti, expiresAt] of this.revoked)
      if (expiresAt <= nowSeconds) this.revoked.delete(jti);
  }
}
