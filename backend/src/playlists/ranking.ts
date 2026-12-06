/**
 * Playlist ranking. Pure functions: no database, no clock, easy to test.
 *
 *   score = sum(mood weight x track tag weight) x balance
 *   balance = 0.5 + familiarWeight   for tracks the user already heard
 *           = 1.5 - familiarWeight   for new tracks
 *   order: score descending, then lower track id (so the same input always gives the same list)
 *
 * All arithmetic is done on integers (weights are stored with 2 and 3 decimals), so the result is
 * exact and identical to the SQL function `generate_playlist` - no floating point drift.
 */

/** mood weight is numeric(3,2), track tag weight numeric(4,3), balance multiplier has 2 decimals. */
export const MOOD_WEIGHT_SCALE = 100;
export const TAG_WEIGHT_SCALE = 1000;
export const BALANCE_SCALE = 100;
const SCORE_DECIMALS_SCALE = 10_000; // scores are stored with 4 decimals

export interface Candidate {
  trackId: number;
  /** sum(mood weight x track tag weight), scaled by MOOD_WEIGHT_SCALE x TAG_WEIGHT_SCALE. */
  tagUnits: number;
  heard: boolean;
}

export interface RankedTrack {
  trackId: number;
  position: number;
  score: number;
  isFamiliar: boolean;
}

/** Balance multiplier in hundredths: 50..150. */
export function balanceUnits(familiarWeight: number, heard: boolean): number {
  const weight = Math.round(familiarWeight * BALANCE_SCALE);
  return heard ? 50 + weight : 150 - weight;
}

/** Final score in units of 1e-7 (exact integer). */
function exactUnits(candidate: Candidate, familiarWeight: number): number {
  return candidate.tagUnits * balanceUnits(familiarWeight, candidate.heard);
}

const EXACT_PER_STORED =
  (MOOD_WEIGHT_SCALE * TAG_WEIGHT_SCALE * BALANCE_SCALE) / SCORE_DECIMALS_SCALE;

/** Rounds half up to 4 decimals, like PostgreSQL `round(numeric, 4)`. */
export function toStoredScore(exact: number): number {
  return Math.floor((exact + EXACT_PER_STORED / 2) / EXACT_PER_STORED) / SCORE_DECIMALS_SCALE;
}

export function rankTracks(
  candidates: readonly Candidate[],
  familiarWeight: number,
  limit: number,
): RankedTrack[] {
  return candidates
    .map((candidate) => ({ candidate, exact: exactUnits(candidate, familiarWeight) }))
    .sort((a, b) => b.exact - a.exact || a.candidate.trackId - b.candidate.trackId)
    .slice(0, limit)
    .map(({ candidate, exact }, index) => ({
      trackId: candidate.trackId,
      position: index + 1,
      score: toStoredScore(exact),
      isFamiliar: candidate.heard,
    }));
}

/** Text shown when fewer tracks than requested matched; `null` when the list is full. */
export function limitationNotice(found: number, requested: number): string | null {
  if (found === 0) return 'No tracks matched your mood.';
  if (found < requested) return `Only ${found} tracks matched your mood; showing all of them.`;
  return null;
}
