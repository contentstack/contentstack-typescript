import { CacheOptions, Policy } from '../common/types';
import { ErrorMessages } from '../common/error-messages';

/** Request headers that change which content the API returns. Never add credentials here: keys can be persisted. */
const CONTENT_HEADERS = ['branch', 'x-cs-variant-uid', 'x-header-ea', 'release_id', 'preview_timestamp', 'live_preview'];

/**
 * Extracts entry UID from request URL if available
 * @param config - Request config object
 * @returns entry UID if found, null otherwise
 */
function extractEntryUidFromUrl(config: any): string | null {
  if (!config.url) return null;

  // Match patterns like: /content_types/{content_type_uid}/entries/{entry_uid}
  const match = config.url.match(/\/content_types\/[^\/]+\/entries\/([^\/\?]+)/);

  return match ? match[1] : null;
}

/** Serializes a value with sorted object keys, so equal requests always produce the same text. */
function stableStringify(value: any): string {
  return JSON.stringify(value, (_key, val) =>
    val && typeof val === 'object' && !Array.isArray(val)
      ? Object.fromEntries(Object.entries(val).sort(([a], [b]) => (a < b ? -1 : 1)))
      : val
  );
}

/**
 * Builds the cache key from everything that decides the response: URL, query parameters
 * (environment, locale, filters, paging) and content-selecting headers (branch, variants, preview).
 */
function generateCacheKey(apiKey: string, config: any): string {
  const entryUid = config.entryUid || extractEntryUidFromUrl(config);
  let cacheKey = apiKey;

  if (config.contentTypeUid) cacheKey = `${config.contentTypeUid}_${cacheKey}`;
  if (entryUid) cacheKey = `${cacheKey}_entry_${entryUid}`;

  const identity: Record<string, any> = {};
  if (config.url) identity.url = config.url;
  if (config.baseURL) identity.baseURL = config.baseURL;
  if (config.params && Object.keys(config.params).length > 0) identity.params = config.params;
  for (const name of CONTENT_HEADERS) {
    const value = config.headers?.[name];
    if (value) identity[name] = value;
  }

  return Object.keys(identity).length > 0 ? `${cacheKey}_${stableStringify(identity)}` : cacheKey;
}

/** The cached copy may stand in for outages and rate limits, but not for errors such as 401 or 404. */
function canFallBackToCache(error: any): boolean {
  const status = error?.response?.status;

  return !status || status === 429 || status >= 500;
}

/** Requests on their way, per store, so that stacks for different content never share one. */
const pendingRequests = new WeakMap<object, Map<string, Promise<any>>>();

function getPending(store: object): Map<string, Promise<any>> {
  let requests = pendingRequests.get(store);
  if (!requests) pendingRequests.set(store, (requests = new Map()));

  return requests;
}

/**
 * Handles cache requests based on the cache policy
 * @param {CacheOptions} cacheOptions - Cache configuration options
 * @param {string} apiKey - API key for cache key generation
 * @param {Function} defaultAdapter - Default axios adapter function
 * @param {Function} resolve - Promise resolve function
 * @param {Function} reject - Promise reject function
 * @param {object} config - Request configuration object
 * @returns {Promise} Resolves or rejects based on cache policy and API response
 */
export async function handleRequest(
  cacheOptions: CacheOptions,
  apiKey: string,
  defaultAdapter: any,
  resolve: any,
  reject: any,
  config: any
) {
  const cacheStore = cacheOptions.persistenceStore;
  if (!cacheStore) {
    throw new Error(ErrorMessages.MISSING_PERSISTENCE_STORE);
  }

  // Preview content changes without a new URL, and a sync token must always reach the API.
  const preview = config.headers?.live_preview;
  // Only preview requests have a URL with another host.
  if ((preview && preview !== 'init') || /^https?:|\/stacks\/sync/.test(config.url ?? '')) {
    try {
      return resolve(await defaultAdapter(config));
    } catch (error) {
      return reject(error);
    }
  }

  const cacheKey = generateCacheKey(apiKey, config);

  // A broken store (full, blocked or corrupt) must not fail a request that can still be served.
  const readCache = async () => {
    try {
      const data = await cacheStore.getItem(cacheKey, config.contentTypeUid);

      return data ? { data, status: 200, statusText: 'OK', headers: {}, config: {} } : undefined;
    } catch {
      return undefined;
    }
  };

  const loadAndStore = async () => {
    const apiResponse = await defaultAdapter(config);
    if (!apiResponse.data) return apiResponse;

    const data = JSON.parse(apiResponse.data);
    try {
      const args = [cacheKey, data, config.contentTypeUid, cacheOptions.maxAge] as const;
      await (cacheOptions.tags ? cacheStore.setItem(...args, cacheOptions.tags(config, data)) : cacheStore.setItem(...args));
    } catch {
      // The response is still valid without being cached.
    }

    return apiResponse;
  };

  // Equal requests at the same time share one request. A caller that can abort gets its own.
  const fetchAndStore = async () => {
    let pending = config.signal ? undefined : getPending(cacheStore).get(cacheKey);
    if (!pending) {
      pending = loadAndStore();
      if (!config.signal) {
        const requests = getPending(cacheStore);
        const done = () => requests.delete(cacheKey);
        requests.set(cacheKey, pending);
        pending.then(done, done);
      }
    }
    const apiResponse = await pending;

    // Every caller parses its own copy, so changes to a response reach neither the cache nor another caller.
    return { apiResponse, result: apiResponse.data ? { ...apiResponse, data: JSON.parse(apiResponse.data) } : undefined };
  };

  try {
    switch (cacheOptions.policy) {
      case Policy.NETWORK_ELSE_CACHE: {
        let failure: any;
        try {
          const { apiResponse, result } = await fetchAndStore();
          if (result) return resolve(result);
          failure = apiResponse;
        } catch (error) {
          if (!canFallBackToCache(error)) return reject(error);
          failure = error;
        }
        const cached = await readCache();

        return cached ? resolve(cached) : reject(failure);
      }
      case Policy.STALE_WHILE_REVALIDATE:
      case Policy.CACHE_THEN_NETWORK:
      case Policy.CACHE_ELSE_NETWORK: {
        const cached = await readCache();
        if (cached) {
          resolve(cached);
          // The caller has an answer already, so a failed refresh only means that the copy stays older.
          if (cacheOptions.policy === Policy.STALE_WHILE_REVALIDATE) await fetchAndStore().catch(() => undefined);

          return;
        }

        const { apiResponse, result } = await fetchAndStore();

        return result ? resolve(result) : reject(apiResponse);
      }
      default:
        return resolve(await defaultAdapter(config));
    }
  } catch (error) {
    return reject(error);
  }
}
