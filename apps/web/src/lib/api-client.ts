/** Server-side transport. Diagnostics contain templates, never origins or values. */
export class ApiRequestError extends Error {
  readonly reason: 'configuration' | 'timeout' | 'transport' | 'http' | 'contract';
  readonly status?: number;
  constructor(reason: ApiRequestError['reason'], status?: number) {
    super('Historical data is temporarily unavailable.');
    this.name = 'ApiRequestError';
    this.reason = reason;
    this.status = status;
  }
}

type Options = { base?: string; production?: boolean; timeoutMs?: number; keepSeconds?: number; request?: typeof fetch;
  log?: (diagnostic: Record<string, unknown>) => void };

export function apiOrigin(value: string | undefined, production: boolean): string {
  if (value === undefined && !production) return 'http://127.0.0.1:3001';
  try {
    if (!value || value !== value.trim()) throw new Error();
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) throw new Error();
    return url.origin;
  } catch { throw new ApiRequestError('configuration'); }
}

export function apiEndpoint(path: string): string {
  // Do not echo arbitrary URL/query input into server logs.
  return path.split('?')[0].split('/').map(segment =>
    /^\d+$/.test(segment) ? ':id' : /^[a-z-]+$/.test(segment) ? segment : segment === '' ? '' : ':value').join('/');
}

/**
 * The archive changes only when a release is imported, so an answer may be reused for ARCHIVE_CACHE_SECONDS (off by default).
 * Not kept: texts that a person can withdraw at any moment, free searches, very large answers and failures.
 * The text is kept, not the object, because a caller may sort what it got.
 */
const kept = new Map<string, { until: number; text: string }>();
const KEEP = 400, HEAVY = 200_000;
export const cacheSeconds = (value: string | undefined) => /^\d{1,4}$/.test(value ?? '') ? Number(value) : 0;
export const cacheable = (path: string) => !/\/(?:article|lineage|health)(?:[/?]|$)|[?&]q=/.test(path);
function remembered(path: string): string | undefined {
  const found = kept.get(path);
  if (found && found.until > Date.now()) return found.text;
  kept.delete(path);
}
function remember(path: string, text: string, seconds: number) {
  if (!seconds || !cacheable(path) || text.length > HEAVY) return;
  kept.set(path, { until: Date.now() + seconds * 1000, text });
  if (kept.size > KEEP) kept.delete(kept.keys().next().value!);
}

export async function requestApi(path: string, options: Options = {}): Promise<unknown> {
  const started = performance.now();
  const signal = AbortSignal.timeout(options.timeoutMs ?? 8000);
  try {
    if (!path.startsWith('/api/') || [...path].some(char => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127 || char === '\\' || char === '#')) throw new ApiRequestError('configuration');
    const base = apiOrigin(options.base ?? process.env.API_BASE_URL, options.production ?? process.env.NODE_ENV === 'production');
    const seconds = options.keepSeconds ?? cacheSeconds(process.env.ARCHIVE_CACHE_SECONDS), known = seconds ? remembered(path) : undefined;
    if (known !== undefined) return JSON.parse(known);
    const response = await (options.request ?? fetch)(new URL(path, base), { cache: 'no-store', redirect: 'error', signal });
    if (!response.ok) throw new ApiRequestError('http', response.status);
    let text: string, body: unknown;
    try { text = await response.text(); body = JSON.parse(text); }
    catch { throw new ApiRequestError(signal.aborted ? 'timeout' : 'contract'); }
    // An answer the API itself marks as private is never kept, whatever its address.
    if (!/\b(?:no-store|private)\b/i.test(response.headers.get('cache-control') ?? '')) remember(path, text, seconds);
    return body;
  } catch (error) {
    const safe = error instanceof ApiRequestError ? error : new ApiRequestError(signal.aborted ? 'timeout' : 'transport');
    // Expected missing identities/articles are handled explicitly by their caller.
    if (safe.status !== 404) (options.log ?? console.error)({ event: 'archive_api_failed', endpoint: apiEndpoint(path),
      reason: safe.reason, status: safe.status, duration_ms: Math.round(performance.now() - started) });
    throw safe;
  }
}

export function arrayData<T>(payload: unknown): T[] {
  if (!payload || typeof payload !== 'object' || !('data' in payload) || !Array.isArray(payload.data)) throw new ApiRequestError('contract');
  return payload.data as T[];
}

/** Validate envelopes before optional/essential callers decide how to recover. */
export async function requestArray<T>(path: string, options: Options = {}): Promise<T[]> {
  const payload = await requestApi(path, options);
  try { return arrayData<T>(payload); }
  catch {
    (options.log ?? console.error)({ event: 'archive_api_failed', endpoint: apiEndpoint(path), reason: 'contract' });
    throw new ApiRequestError('contract');
  }
}

export type Enrichment<T> = { status: 'available'; value: T } | { status: 'unavailable'; value: null };
export async function optionalEnrichment<T>(load: () => Promise<T>): Promise<Enrichment<T>> {
  try { return { status: 'available', value: await load() }; }
  catch (error) {
    if (!(error instanceof ApiRequestError)) throw error;
    return { status: 'unavailable', value: null };
  }
}
