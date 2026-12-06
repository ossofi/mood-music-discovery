import { ErrorCode, PROBLEM_TYPE_BASE_URL } from '../constants';
import { FieldError } from '../errors';

/** RFC 9457 problem details body, as described by the `Problem` schema in openapi.yaml. */
export interface Problem {
  type: string;
  title: string;
  status: number;
  code: ErrorCode;
  detail?: string;
  traceId?: string;
  errors?: FieldError[];
}

/** `QUIZ_INCOMPLETE` -> `quiz-incomplete` */
export function problemTypeUrl(code: ErrorCode): string {
  return `${PROBLEM_TYPE_BASE_URL}/${code.toLowerCase().replace(/_/g, '-')}`;
}

export function buildProblem(input: Omit<Problem, 'type'>): Problem {
  return { type: problemTypeUrl(input.code), ...input };
}
