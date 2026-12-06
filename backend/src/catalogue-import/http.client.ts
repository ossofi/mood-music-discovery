import { HttpJson } from './ports';

export class HttpRequestError extends Error {
  constructor(
    readonly status: number,
    readonly url: string,
  ) {
    super(`HTTP ${status} from ${url}`);
    this.name = 'HttpRequestError';
  }
}

/** Removes the API key from a URL before it reaches a log or an error message. */
export function redactUrl(url: string): string {
  return url.replace(/([?&](?:api_key|key|token)=)[^&]*/gi, '$1***');
}

export interface HttpClientOptions {
  userAgent: string;
  /** Minimum pause between two requests to the same host (MusicBrainz asks for 1 request per second). */
  minIntervalMs: Record<string, number>;
  maxAttempts?: number;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const DEFAULT_MIN_INTERVAL_MS = 250;

/** Polite JSON client: identifies itself, paces requests per host and retries temporary failures. */
export class FetchHttpClient extends HttpJson {
  private readonly lastRequest = new Map<string, number>();
  private readonly fetchFn: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;

  constructor(private readonly options: HttpClientOptions) {
    super();
    this.fetchFn = options.fetchFn ?? fetch;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.now = options.now ?? Date.now;
  }

  async get<T>(url: string): Promise<T | null> {
    const maxAttempts = this.options.maxAttempts ?? 3;
    for (let attempt = 1; ; attempt++) {
      await this.pace(new URL(url).host);
      try {
        const response = await this.fetchFn(url, {
          headers: { 'User-Agent': this.options.userAgent, Accept: 'application/json' },
          signal: AbortSignal.timeout(this.options.timeoutMs ?? 20_000),
        });
        if (response.status === 404) return null;
        if (response.ok) return await this.parseJson<T>(response, url);
        if (!RETRYABLE.has(response.status) || attempt >= maxAttempts) {
          throw new HttpRequestError(response.status, redactUrl(url));
        }
      } catch (error) {
        if (error instanceof HttpRequestError || attempt >= maxAttempts) throw error;
        // network errors and TransientBodyError fall through to another attempt
      }
      await this.sleep(1000 * 2 ** (attempt - 1)); // 1 s, 2 s, 4 s ...
    }
  }

  /** A 200 page with HTML (a rate-limit or maintenance page) is a transient failure, not data: retried like a 5xx. */
  private async parseJson<T>(response: Response, url: string): Promise<T> {
    try {
      return (await response.json()) as T;
    } catch {
      throw new TransientBodyError(redactUrl(url));
    }
  }

  private async pace(host: string): Promise<void> {
    const interval = this.options.minIntervalMs[host] ?? DEFAULT_MIN_INTERVAL_MS;
    const last = this.lastRequest.get(host);
    const wait = last === undefined ? 0 : last + interval - this.now();
    if (wait > 0) await this.sleep(wait);
    this.lastRequest.set(host, this.now());
  }
}

class TransientBodyError extends Error {
  constructor(url: string) {
    super(`Response from ${url} was not valid JSON`);
  }
}
