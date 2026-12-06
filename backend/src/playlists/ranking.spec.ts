import { balanceUnits, Candidate, limitationNotice, rankTracks, toStoredScore } from './ranking';

const c = (trackId: number, tagUnits: number, heard = false): Candidate => ({
  trackId,
  tagUnits,
  heard,
});

describe('ranking', () => {
  it('uses 0.5 + w for heard tracks and 1.5 - w for new ones', () => {
    expect(balanceUnits(0.2, true)).toBe(70);
    expect(balanceUnits(0.2, false)).toBe(130);
    expect(balanceUnits(0, true)).toBe(50);
    expect(balanceUnits(1, true)).toBe(150);
    expect(balanceUnits(1, false)).toBe(50);
  });

  it('computes the score exactly (sum of weights x balance, 4 decimals)', () => {
    // mood 0.80 x tag 0.700 = 0.56 -> tagUnits 56000; new track, w=0.5 -> x1.0
    const [first] = rankTracks([c(1, 56_000)], 0.5, 10);
    expect(first).toEqual({ trackId: 1, position: 1, score: 0.56, isFamiliar: false });
    // heard track at w=0.85 -> x1.35 -> 0.756
    expect(rankTracks([c(1, 56_000, true)], 0.85, 10)[0]?.score).toBe(0.756);
  });

  it('rounds half up to 4 decimals like PostgreSQL numeric', () => {
    expect(toStoredScore(12_345_000)).toBe(1.2345); // exact
    expect(toStoredScore(12_345_500)).toBe(1.2346); // .5 rounds up
    expect(toStoredScore(12_345_499)).toBe(1.2345);
  });

  it('prefers familiar tracks when w is high and new tracks when it is low', () => {
    const candidates = [c(1, 50_000, true), c(2, 50_000, false)];
    expect(rankTracks(candidates, 1, 2).map((r) => r.trackId)).toEqual([1, 2]);
    expect(rankTracks(candidates, 0, 2).map((r) => r.trackId)).toEqual([2, 1]);
  });

  it('breaks ties by the lower track id and numbers positions from 1', () => {
    const ranked = rankTracks([c(9, 40_000), c(3, 40_000), c(5, 90_000)], 0.5, 10);
    expect(ranked.map((r) => [r.position, r.trackId])).toEqual([
      [1, 5],
      [2, 3],
      [3, 9],
    ]);
  });

  it('cuts the list at the limit and does not change its input', () => {
    const input = [c(1, 3), c(2, 2), c(3, 1)];
    const copy = structuredClone(input);
    expect(rankTracks(input, 0.5, 2)).toHaveLength(2);
    expect(input).toEqual(copy);
    expect(rankTracks([], 0.5, 5)).toEqual([]);
  });

  it('explains short playlists', () => {
    expect(limitationNotice(0, 10)).toBe('No tracks matched your mood.');
    expect(limitationNotice(4, 10)).toBe('Only 4 tracks matched your mood; showing all of them.');
    expect(limitationNotice(10, 10)).toBeNull();
  });
});
