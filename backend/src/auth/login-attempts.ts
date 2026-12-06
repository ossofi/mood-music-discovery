import { Injectable } from '@nestjs/common';
import { Clock } from '../common/clock';
import { LoginThrottle } from '../common/constants';
import { RateLimitedError } from '../common/errors';

interface Window {
  failures: number;
  startedAt: number;
}

/**
 * Limits password guessing: 5 failed sign-ins per e-mail within 15 minutes lock the account's login
 * for the rest of that window. Kept in memory (documented limit: per instance, reset on restart).
 */
@Injectable()
export class LoginAttempts {
  private readonly windows = new Map<string, Window>();

  constructor(private readonly clock: Clock) {}

  /** Throws RateLimitedError (429 + Retry-After) while the e-mail is locked. */
  assertAllowed(email: string): void {
    const window = this.current(email);
    if (window && window.failures >= LoginThrottle.MAX_FAILURES) {
      const elapsed = (this.clock.now().getTime() - window.startedAt) / 1000;
      throw new RateLimitedError(Math.max(1, Math.ceil(LoginThrottle.WINDOW_SECONDS - elapsed)));
    }
  }

  recordFailure(email: string): void {
    this.sweep();
    const window = this.current(email);
    if (window) window.failures += 1;
    else this.windows.set(email, { failures: 1, startedAt: this.clock.now().getTime() });
  }

  recordSuccess(email: string): void {
    this.windows.delete(email);
  }

  private current(email: string): Window | undefined {
    const window = this.windows.get(email);
    if (!window) return undefined;
    if (this.expired(window)) {
      this.windows.delete(email);
      return undefined;
    }
    return window;
  }

  private expired(window: Window): boolean {
    return this.clock.now().getTime() - window.startedAt >= LoginThrottle.WINDOW_SECONDS * 1000;
  }

  /** Drops expired windows so the map cannot grow without bound. */
  private sweep(): void {
    for (const [email, window] of this.windows)
      if (this.expired(window)) this.windows.delete(email);
  }
}
