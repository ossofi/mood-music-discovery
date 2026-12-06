import { Injectable } from '@nestjs/common';
import { Clock } from '../common/clock';
import { IDEMPOTENCY_TTL_MS } from '../common/constants';

interface Entry<T> {
  result: Promise<T>;
  expiresAt: number;
}

/**
 * Remembers the first result for an Idempotency-Key for 24 hours, so a retried request does not repeat
 * its side effect. Concurrent requests with the same key share one execution. A failed first attempt
 * is forgotten so the client can retry. In memory (documented limit: per instance).
 */
@Injectable()
export class IdempotencyStore {
  private readonly entries = new Map<string, Entry<unknown>>();

  constructor(private readonly clock: Clock) {}

  async run<T>(scope: string, key: string, operation: () => Promise<T>): Promise<T> {
    this.sweep();
    const id = `${scope}:${key}`;
    const existing = this.entries.get(id) as Entry<T> | undefined;
    if (existing) return existing.result;

    const result = operation();
    this.entries.set(id, { result, expiresAt: this.clock.now().getTime() + IDEMPOTENCY_TTL_MS });
    try {
      return await result;
    } catch (error) {
      this.entries.delete(id);
      throw error;
    }
  }

  private sweep(): void {
    const now = this.clock.now().getTime();
    for (const [id, entry] of this.entries) if (entry.expiresAt <= now) this.entries.delete(id);
  }
}
