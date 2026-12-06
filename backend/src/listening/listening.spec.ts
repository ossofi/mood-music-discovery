import { FakeClock } from '../testing';
import { HistoryConsentRequiredError, NotFoundError } from '../common/errors';
import { IDEMPOTENCY_TTL_MS } from '../common/constants';
import { IdempotencyStore } from './idempotency-store';
import { ListeningService } from './listening.service';

function setup(opts: { consent?: boolean; track?: boolean; ownsPlaylist?: boolean } = {}) {
  const { consent = true, track = true, ownsPlaylist = true } = opts;
  const clock = new FakeClock();
  let nextId = 100;
  const events = {
    playlistBelongsTo: jest.fn(async () => ownsPlaylist),
    create: jest.fn(
      async (e: { trackId: number; playlistId: number | null; listenedSeconds: number }) => ({
        eventId: nextId++,
        trackId: e.trackId,
        playlistId: e.playlistId,
        startedAt: new Date('2026-12-01T10:00:00Z'),
        listenedSeconds: e.listenedSeconds,
      }),
    ),
  };
  const users = { findById: jest.fn(async () => ({ userId: 1, historyConsent: consent })) };
  const catalog = { trackExists: jest.fn(async () => track) };
  const store = new IdempotencyStore(clock);
  return {
    clock,
    events,
    service: new ListeningService(events as never, users as never, catalog as never, store),
  };
}

describe('ListeningService', () => {
  it('stores an event for a user with consent', async () => {
    const { service, events } = setup();
    const result = await service.record(1, { trackId: 5, playlistId: 2, listenedSeconds: 30 });
    expect(result).toMatchObject({
      trackId: 5,
      playlistId: 2,
      listenedSeconds: 30,
      startedAt: '2026-12-01T10:00:00.000Z',
    });
    expect(events.create).toHaveBeenCalledWith({
      userId: 1,
      trackId: 5,
      playlistId: 2,
      listenedSeconds: 30,
    });
  });

  it('stores null when no playlist is given', async () => {
    const { service, events } = setup();
    await service.record(1, { trackId: 5, listenedSeconds: 0 });
    expect(events.create).toHaveBeenCalledWith(expect.objectContaining({ playlistId: null }));
  });

  it('refuses without consent, before anything else', async () => {
    const { service, events } = setup({ consent: false, track: false });
    await expect(service.record(1, { trackId: 5, listenedSeconds: 1 })).rejects.toBeInstanceOf(
      HistoryConsentRequiredError,
    );
    expect(events.create).not.toHaveBeenCalled();
  });

  it('404s for an unknown track or a playlist of someone else', async () => {
    await expect(
      setup({ track: false }).service.record(1, { trackId: 5, listenedSeconds: 1 }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      setup({ ownsPlaylist: false }).service.record(1, {
        trackId: 5,
        playlistId: 8,
        listenedSeconds: 1,
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('stores once per idempotency key', async () => {
    const { service, events } = setup();
    const a = await service.record(1, { trackId: 5, listenedSeconds: 1 }, 'key-1');
    const b = await service.record(1, { trackId: 5, listenedSeconds: 1 }, 'key-1');
    const c = await service.record(1, { trackId: 5, listenedSeconds: 1 }, 'key-2');
    expect(b).toEqual(a);
    expect(c.eventId).not.toBe(a.eventId);
    expect(events.create).toHaveBeenCalledTimes(2);
  });
});

describe('IdempotencyStore', () => {
  it('shares one execution between concurrent calls', async () => {
    const store = new IdempotencyStore(new FakeClock());
    const op = jest.fn(async () => 'done');
    const [a, b] = await Promise.all([store.run('u1', 'k', op), store.run('u1', 'k', op)]);
    expect([a, b]).toEqual(['done', 'done']);
    expect(op).toHaveBeenCalledTimes(1);
  });

  it('keeps keys apart per user', async () => {
    const store = new IdempotencyStore(new FakeClock());
    const op = jest.fn(async () => 'x');
    await store.run('u1', 'k', op);
    await store.run('u2', 'k', op);
    expect(op).toHaveBeenCalledTimes(2);
  });

  it('forgets a failed attempt so the client can retry', async () => {
    const store = new IdempotencyStore(new FakeClock());
    const op = jest.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce('ok');
    await expect(store.run('u', 'k', op)).rejects.toThrow('boom');
    await expect(store.run('u', 'k', op)).resolves.toBe('ok');
  });

  it('forgets results after 24 hours', async () => {
    const clock = new FakeClock();
    const store = new IdempotencyStore(clock);
    const op = jest.fn(async () => 'x');
    await store.run('u', 'k', op);
    clock.advance(IDEMPOTENCY_TTL_MS / 1000 - 1);
    await store.run('u', 'k', op);
    expect(op).toHaveBeenCalledTimes(1);
    clock.advance(2);
    await store.run('u', 'k', op);
    expect(op).toHaveBeenCalledTimes(2);
  });
});
