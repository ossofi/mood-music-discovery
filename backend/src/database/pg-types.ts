import { types } from 'pg';

const PG_INT8 = 20;
const PG_NUMERIC = 1700;

/**
 * Ids (bigint) and weights (numeric) are small enough for JS numbers, so the driver returns numbers
 * instead of strings. Imported once by the data-source options.
 */
export function registerNumberParsers(): void {
  types.setTypeParser(PG_INT8, (value: string) => Number(value));
  types.setTypeParser(PG_NUMERIC, (value: string) => Number(value));
}
