import { httpClient } from '../http';
import { handleRequest } from '../cache';
import { Stack as StackClass } from './stack';
import { Policy, StackConfig, ContentstackPlugin, Region } from '../common/types';
import { ErrorMessages } from '../common/error-messages';
import { addInterceptors, createFetch, createHooks } from '../plugins';
import { redact } from '../common/redact';
import * as Utility from '../common/utils';

const version = '{{VERSION}}';

/** Axios options that native `fetch` cannot honor. Ignoring `proxy`, for example, would send traffic around it. */
const REMOVED_OPTIONS = ['httpAgent', 'httpsAgent', 'proxy', 'adapter', 'paramsSerializer'];

/**
 * @method stack
 * @memberof Contentstack
 * @description Creates a stack instance
 * @param {StackConfig} options - config object for stack with apiKey, deliveryToken and environment as required fields
 * @returns {StackClass} Stack instance
 * @example
 * import contentstack from '@contentstack/delivery-sdk'
 * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
 * @example
 * import contentstack from '@contentstack/delivery-sdk'
 * const stack = contentstack.stack({
 *   apiKey: "apiKey",
 *   deliveryToken: "deliveryToken",
 *   environment: "environment",
 *   region:"region",
 *   locale:"locale",
 *   cacheOptions: {
 *    policy: Policy.CACHE_THEN_NETWORK,
 *    persistenceStore: new PersistenceStore({ storeType: 'localStorage', maxAge: 86400000 })
 *   }
 * });
 * // Install @contentstack/persistence-plugin for PersistenceStore.
 */
// eslint-disable-next-line @typescript-eslint/naming-convention
export function stack(options: StackConfig): StackClass {
  const removed = REMOVED_OPTIONS.filter((name) => (options as any)[name]);
  if (removed.length > 0) {
    throw new Error(`Removed in version 6: ${removed.join(', ')}. Use the fetch option instead, see MIGRATION.md.`);
  }

  // The stack changes its settings later on, for example in livePreviewQuery(). Copies keep those changes
  // away from the caller's object, and from other stacks that are made with it.
  const config: StackConfig = { ...options };
  if (config.live_preview) config.live_preview = { ...config.live_preview };

  const DEFAULT_HOST = Utility.getHostforRegion(config.region || Region.US, config.host);

  const defaultConfig = {
    defaultHostname: DEFAULT_HOST,
    headers: {} as Record<string, any>,
    params: {} as any,
    live_preview: {} as any,
    ...config,
  };
  defaultConfig.headers = { ...defaultConfig.headers };
  defaultConfig.params = { ...defaultConfig.params };

  config.host = defaultConfig.defaultHostname;

  if (config.apiKey) {
    defaultConfig.headers.api_key = config.apiKey;
  } else {
    throw new Error('API key for Stack is required.');
  }
  if (config.deliveryToken) {
    defaultConfig.headers.access_token = config.deliveryToken;
  } else {
    throw new Error('Delivery token for Stack is required.');
  }
  if (config.environment) {
    defaultConfig.params.environment = config.environment;
  } else {
    throw new Error('Environment for Stack is required');
  }

  if (config.locale) {
    defaultConfig.params.locale = config.locale;
  }

  if (config.live_preview) {
    if (Utility.isBrowser()) {
      const params = new URL(document.location.toString()).searchParams;
      if (params.has('live_preview')) {
          config.live_preview.live_preview = params.get('live_preview') || config.live_preview.live_preview;
      }
      if (params.has('release_id')) {
          defaultConfig.headers['release_id'] = params.get('release_id');
      }
      if (params.has('preview_timestamp')) {
          defaultConfig.headers['preview_timestamp'] = params.get('preview_timestamp');
      }
    }
  }

  if (config.branch) {
    defaultConfig.headers.branch = config.branch;
  }

  if (config.early_access) {
    defaultConfig.headers['x-header-ea'] = config.early_access.join(',');
  }

  defaultConfig.headers['X-User-Agent'] = 'contentstack-delivery-typescript/' + version;


  // Filled by `use()`. The hooks read it on each call.
  const plugins: ContentstackPlugin[] = [];
  const client = httpClient({ ...defaultConfig, fetch: createFetch(plugins, config.fetch) }, createHooks(plugins));

  if (config.logHandler) client.defaults.logHandler = config.logHandler;

  if (config.cacheOptions && config.cacheOptions.policy !== Policy.IGNORE_CACHE) {
    if (!config.cacheOptions.persistenceStore) {
      throw new Error(ErrorMessages.MISSING_PERSISTENCE_STORE);
    }
    const defaultAdapter = client.defaults.adapter;
    const cacheOptions = config.cacheOptions;
    client.defaults.adapter = (adapterConfig: any) =>
      new Promise((resolve, reject) => {
        handleRequest(cacheOptions, config.apiKey, defaultAdapter, resolve, reject, adapterConfig).catch(reject);
      });
  }
  // LogHandler interceptors
  if (config.debug) {
    const log =
      config.logHandler ??
      ((level: string, data: any) => console[level === 'error' ? 'error' : 'log'](`[Contentstack SDK] ${level}`, data));

    // Request interceptor for logging
    client.interceptors.request.use((requestConfig: any) => {
      log('info', {
        type: 'request',
        method: requestConfig.method?.toUpperCase(),
        url: requestConfig.url,
        headers: redact({ ...requestConfig.headers }, true),
        params: requestConfig.params,
        timestamp: new Date().toISOString()
      });
      return requestConfig;
    });

    // Response interceptor for logging
    client.interceptors.response.use(
      (response: any) => {
        const level = getLogLevelFromStatus(response.status);
        log(level, {
          type: 'response',
          status: response.status,
          statusText: response.statusText,
          url: response.config?.url,
          method: response.config?.method?.toUpperCase(),
          headers: response.headers,
          data: response.data,
          timestamp: new Date().toISOString()
        });
        return response;
      },
      (error: any) => {
        const status = error.response?.status || 0;
        const level = getLogLevelFromStatus(status);
        log(level, {
          type: 'response_error',
          status: status,
          statusText: error.response?.statusText || error.message,
          url: error.config?.url,
          method: error.config?.method?.toUpperCase(),
          error: error.message,
          timestamp: new Date().toISOString()
        });
        throw error;
      }
    );
  }

  // Helper function to determine log level based on HTTP status code
  function getLogLevelFromStatus(status: number): string {
    if (status >= 200 && status < 300) {
      return 'info';
    } else if (status >= 300 && status < 400) {
      return 'warn';
    } else if (status >= 400) {
      return 'error';
    } else {
      return 'debug';
    }
  }

  addInterceptors(client, plugins);

  const stackInstance = new StackClass(client, config, plugins);
  for (const plugin of config.plugins ?? []) stackInstance.use(plugin);

  return stackInstance;
}
