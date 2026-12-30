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
  // `config.live_preview` holds the hash as text, or the settings of the stack as an object.
  const preview = config.headers?.live_preview || (typeof config.live_preview === 'string' && config.live_preview);
  if ((preview && preview !== 'init') || config.url?.includes('/stacks/sync')) {
    try {
      return resolve(await defaultAdapter(config));
    } catch (error) {
      return reject(error);
    }
  }

  const cacheKey = generateCacheKey(apiKey, config);

  // A broken store (full, blocked or corrupt) must not fail a request that can still be served.
  const readCache = () => {
    try {
      const data = cacheStore.getItem(cacheKey, config.contentTypeUid);

      return data ? { data, status: 200, statusText: 'OK', headers: {}, config: {} } : undefined;
    } catch {
      return undefined;
    }
  };

  const fetchAndStore = async () => {
    const apiResponse = await defaultAdapter(config);
    if (!apiResponse.data) return { apiResponse };

    const data = JSON.parse(apiResponse.data);
    try {
      // The store gets its own copy, so callers can change the response without changing the cache.
      cacheStore.setItem(cacheKey, JSON.parse(apiResponse.data), config.contentTypeUid, cacheOptions.maxAge);
    } catch {
      // The response is still valid without being cached.
    }

    return { apiResponse, result: { ...apiResponse, data } };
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
        const cached = readCache();

        return cached ? resolve(cached) : reject(failure);
      }
      case Policy.CACHE_THEN_NETWORK:
      case Policy.CACHE_ELSE_NETWORK: {
        const cached = readCache();
        if (cached) return resolve(cached);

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
