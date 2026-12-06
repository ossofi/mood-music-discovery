import { ValidationFailedError } from '../common/errors';
import { encodeCursor } from '../common/cursor';
import { FeedRow } from './feed.repository';
import { FeedService } from './feed.service';

const row = (factId: number): FeedRow => ({
  factId,
  factType: 'trivia',
  text: 'A fact about music',
  source: { name: 'Manual curation', url: 'https://example.org' },
  lastListenedAt: new Date('2026-12-01T10:00:00Z'),
  cursorTime: `2026-12-01T10:00:00.00000${factId}Z`,
});

function setup(consent = true) {
  const feed = { findPage: jest.fn(async () => [row(3), row(2), row(1)]) };
  const users = { findById: jest.fn(async () => ({ historyConsent: consent })) };
  return { feed, service: new FeedService(feed as never, users as never) };
}

describe('FeedService', () => {
  it('is empty without consent and does not query the history', async () => {
    const { service, feed } = setup(false);
    expect(await service.getFeed(1, 10)).toEqual({ items: [], nextCursor: null });
    expect(feed.findPage).not.toHaveBeenCalled();
  });

  it('returns a page and a cursor pointing at its last item', async () => {
    const { service, feed } = setup();
    const page = await service.getFeed(1, 2);
    expect(page.items.map((i) => i.factId)).toEqual([3, 2]);
    expect(page.items[0]?.lastListenedAt).toBe('2026-12-01T10:00:00.000Z');
    expect(page.nextCursor).toBe(encodeCursor({ t: '2026-12-01T10:00:00.000002Z', f: 2 }));
    expect(feed.findPage).toHaveBeenCalledWith(1, 3, undefined);
  });

  it('continues after a cursor and ends with null', async () => {
    const { service, feed } = setup();
    const page = await service.getFeed(
      1,
      5,
      encodeCursor({ t: '2026-12-01T10:00:00.000002Z', f: 2 }),
    );
    expect(page.nextCursor).toBeNull();
    expect(feed.findPage).toHaveBeenCalledWith(1, 6, {
      time: '2026-12-01T10:00:00.000002Z',
      factId: 2,
    });
  });

  it('rejects invalid cursors', async () => {
    const { service } = setup();
    await expect(
      service.getFeed(1, 5, encodeCursor({ t: 'not a date', f: 1 })),
    ).rejects.toBeInstanceOf(ValidationFailedError);
    await expect(service.getFeed(1, 5, 'garbage')).rejects.toBeInstanceOf(ValidationFailedError);
  });
});
