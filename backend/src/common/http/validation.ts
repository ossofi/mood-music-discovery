import { ValidationError } from 'class-validator';
import { FieldError, ValidationFailedError } from '../errors';

function collect(errors: ValidationError[], prefix: string, out: FieldError[]): void {
  for (const error of errors) {
    const field = prefix ? `${prefix}.${error.property}` : error.property;
    for (const message of Object.values(error.constraints ?? {})) out.push({ field, message });
    if (error.children?.length) collect(error.children, field, out);
  }
}

/** `exceptionFactory` of the global ValidationPipe: class-validator output -> 422 Problem. */
export function toValidationError(errors: ValidationError[]): ValidationFailedError {
  const fields: FieldError[] = [];
  collect(errors, '', fields);
  return new ValidationFailedError(fields);
}
