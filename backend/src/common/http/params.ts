import { ValidationFailedError } from '../errors';
import { Limits } from '../constants';

/** Path parameter that must be a positive integer id; anything else is a 422, not a 500. */
export function parseId(name: string, raw: string): number {
  if (!/^[1-9]\d{0,15}$/.test(raw)) {
    throw new ValidationFailedError([{ field: name, message: 'Must be a positive whole number.' }]);
  }
  return Number(raw);
}

/** `?limit=` for list endpoints: 1..50, default 20. */
export function parseLimit(raw: string | undefined): number {
  if (raw === undefined || raw === '') return Limits.PAGE_DEFAULT_LIMIT;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > Limits.PAGE_MAX_LIMIT) {
    throw new ValidationFailedError([
      { field: 'limit', message: `Must be a whole number from 1 to ${Limits.PAGE_MAX_LIMIT}.` },
    ]);
  }
  return value;
}
