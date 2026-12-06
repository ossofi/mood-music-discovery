/** SQLSTATE codes the application reacts to. */
export const PgCode = {
  UNIQUE_VIOLATION: '23505',
  FOREIGN_KEY_VIOLATION: '23503',
  CHECK_VIOLATION: '23514',
} as const;

function sqlState(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const direct = (error as { code?: unknown }).code;
  if (typeof direct === 'string') return direct;
  const driver = (error as { driverError?: { code?: unknown } }).driverError?.code;
  return typeof driver === 'string' ? driver : undefined;
}

export const isUniqueViolation = (error: unknown): boolean =>
  sqlState(error) === PgCode.UNIQUE_VIOLATION;
export const isForeignKeyViolation = (error: unknown): boolean =>
  sqlState(error) === PgCode.FOREIGN_KEY_VIOLATION;
export const isCheckViolation = (error: unknown): boolean =>
  sqlState(error) === PgCode.CHECK_VIOLATION;
