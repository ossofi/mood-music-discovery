import { randomUUID } from 'node:crypto';
import { IncomingMessage, ServerResponse } from 'node:http';
import { REQUEST_ID_HEADER } from '../constants';

const SAFE_ID = /^[A-Za-z0-9._-]{8,64}$/;

/**
 * Correlation id of a request: a well-formed `X-Request-Id` sent by the caller (so a trace can span
 * the front end and the API) or a fresh UUID. Malformed values are ignored to prevent log injection.
 */
export function resolveRequestId(incoming: string | string[] | undefined): string {
  const candidate = Array.isArray(incoming) ? incoming[0] : incoming;
  return candidate !== undefined && SAFE_ID.test(candidate) ? candidate : randomUUID();
}

/** pino-http `genReqId`: also echoes the id in the response header. */
export function generateRequestId(req: IncomingMessage, res: ServerResponse): string {
  const id = resolveRequestId(req.headers[REQUEST_ID_HEADER]);
  res.setHeader('X-Request-Id', id);
  return id;
}
