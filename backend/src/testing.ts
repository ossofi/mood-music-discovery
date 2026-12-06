import { Clock } from './common/clock';

/** Clock that only moves when a test says so. */
export class FakeClock extends Clock {
  constructor(private current = new Date('2026-12-01T10:00:00.000Z')) {
    super();
  }
  now(): Date {
    return new Date(this.current);
  }
  advance(seconds: number): void {
    this.current = new Date(this.current.getTime() + seconds * 1000);
  }
}
