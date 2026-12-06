import { ValidationFailedError } from './errors';

/** Opaque cursor for keyset pagination: base64url of a small JSON object. */
export function encodeCursor(payload: object): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeCursor<T extends object>(
  cursor: string | undefined,
  isValid: (value: unknown) => value is T,
): T | undefined {
  if (cursor === undefined || cursor === '') return undefined;
  try {
    const value: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (isValid(value)) return value;
  } catch {
    // fall through to the validation error below
  }
  throw new ValidationFailedError([{ field: 'cursor', message: 'The cursor is not valid.' }]);
}
