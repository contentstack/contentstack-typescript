import { Region, params } from './types';

/** Delivery hosts by region. A test compares them with the region list of `@contentstack/utils`. */
const REGION_HOSTS: Record<string, string> = {
  us: 'cdn.contentstack.io',
  eu: 'eu-cdn.contentstack.com',
  au: 'au-cdn.contentstack.com',
  'azure-na': 'azure-na-cdn.contentstack.com',
  'azure-eu': 'azure-eu-cdn.contentstack.com',
  'gcp-na': 'gcp-na-cdn.contentstack.com',
  'gcp-eu': 'gcp-eu-cdn.contentstack.com',
};

/** Finds the host of a region. Also accepts the aliases `na` and `aws-na`, underscores and any case. */
export function getHostforRegion(region: Region | string, host?: string): string {
  if (host) return host;

  const id = region.trim().toLowerCase().replace(/_/g, '-').replace(/^aws-/, '');
  const regionHost = REGION_HOSTS[id === 'na' ? 'us' : id];
  if (!regionHost) throw new Error(`Invalid region: ${region}`);

  return regionHost;
}

/**
 * Checks if the code is running in a browser environment
 * @returns {boolean} True if running in browser, false otherwise
 */
export function isBrowser() {
  return (typeof window !== "undefined");
}

/**
 * Node.js/libuv error codes that represent transient, retryable network-layer
 * failures. All occur before an HTTP response is received (error.response is
 * undefined). Timeouts of the `timeout` option have the code TIMEOUT and are not retried.
 */
export const TRANSIENT_NETWORK_ERROR_CODES: ReadonlySet<string> = new Set([
  'ENOTFOUND',    // DNS resolution failed
  'ENETUNREACH',  // no route to host
  'ECONNRESET',   // connection reset mid-flight
  'ECONNREFUSED', // port closed / service not listening
  'EAI_AGAIN',    // DNS server returned SERVFAIL (transient)
  'ETIMEDOUT',    // OS-level connection timeout
  'EHOSTUNREACH', // no route to host at IP layer
  'ENETDOWN',     // local network interface down
  'EPIPE',        // connection closed while sending
  'UND_ERR_SOCKET', // connection closed by the server, reported by fetch in Node
  'UND_ERR_CONNECT_TIMEOUT', // no connection in time, reported by fetch in Node
]);

/** Server responses that usually clear up within seconds. */
const TRANSIENT_STATUS_CODES: ReadonlySet<number> = new Set([500, 502, 503, 504]);

export function isTransientServerError(error: any): boolean {
  return TRANSIENT_STATUS_CODES.has(error?.response?.status);
}

/** Exponential delay in milliseconds with jitter, so that many clients do not retry at the same moment. */
export function getBackoffDelay(attempt: number): number {
  return Math.min(300 * 2 ** (attempt - 1), 30000) + Math.floor(Math.random() * 100);
}

/**
 * Determines whether an error represents a transient, retryable network-layer
 * failure (e.g. DNS lookup failure, connection reset), used to build the SDK's
 * default retry behavior so a single blip doesn't crash the caller (e.g. a
 * Next.js static build) instead of being silently retried.
 * @param {any} error - The error thrown by the underlying HTTP client
 * @returns {boolean} True if `error.code` matches a known transient network error code and no HTTP response was received (`error.response` is absent)
 */
export function isTransientNetworkError(error: any): boolean {
  return !!error && typeof error.code === 'string' && !error.response && TRANSIENT_NETWORK_ERROR_CODES.has(error.code);
}

function encodeValue(value: any): any {
  if (typeof value === 'string') return encodeURIComponent(value);
  if (Array.isArray(value)) return value.map(encodeValue);
  if (typeof value === 'object' && value !== null) return encodeQueryParams(value as params);

  return value;
}

/**
 * Escapes a UID for use as one URL path segment, so it cannot add path segments or query parameters.
 */
export function encodePathSegment(uid: string): string {
  // URL parsers resolve dot segments even when they are percent-encoded, so escaping cannot make them safe.
  if (uid === '.' || uid === '..') throw new Error(`Invalid UID: ${uid}`);

  return encodeURIComponent(uid);
}

const SECRET_HEADERS = new Set(['access_token', 'preview_token', 'authorization', 'authtoken', 'management_token']);

/** Returns a copy of the headers with credentials masked, for logging. */
export function redactHeaders(headers: Record<string, any> = {}): Record<string, any> {
  return Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [name, SECRET_HEADERS.has(name.toLowerCase()) ? '[REDACTED]' : value])
  );
}

/**
 * Encodes query parameters recursively, handling nested objects
 * @param {params} params - Query parameters object to encode
 * @returns {params} Encoded query parameters object
 */
export function encodeQueryParams(params: params): params {
  const encodedParams: params = {};
  
  for (const [key, value] of Object.entries(params)) {
    encodedParams[key] = encodeValue(value);
  }
  
  return encodedParams;
}

/**
 * Builds request headers for entry variant requests.
 * @param variants - Comma-separated variant UID(s)
 * @param branch - Optional branch name to scope the variant request
 */
export function buildVariantRequestHeaders(
  variants: string,
  branch?: string
): Record<string, string> | undefined {
  const headers: Record<string, string> = {};

  if (variants) {
    headers['x-cs-variant-uid'] = variants;
  }
  if (branch) {
    headers.branch = branch;
  }

  return Object.keys(headers).length > 0 ? headers : undefined;
}
