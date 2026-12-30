import { httpClient, retryRequestHandler, retryResponseErrorHandler, retryResponseHandler } from '@contentstack/core';
import { AxiosRequestHeaders } from 'axios';
import { handleRequest } from '../cache';
import { getSharedAgents } from '../common/agents';
import { Stack as StackClass } from './stack';
import { Policy, StackConfig, ContentstackPlugin, Region } from '../common/types';
import { ErrorMessages } from '../common/error-messages';
import { redact, restoreHeaders } from '../common/redact';
import { maskError, trackConfigChanges, unmaskError } from '../common/safe-error';
import * as Utility from '../common/utils';
import * as Utils from '@contentstack/utils';
export { Utils };

let version = '{{VERSION}}';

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
  // The stack changes its settings later on, for example in livePreviewQuery(). Copies keep those changes
  // away from the caller's object, and from other stacks that are made with it.
  const config: StackConfig = { ...options };
  if (config.live_preview) config.live_preview = { ...config.live_preview };

  const DEFAULT_HOST = Utility.getHostforRegion(config.region || Region.US, config.host);

  let defaultConfig = {
    defaultHostname: DEFAULT_HOST,
    headers: {} as AxiosRequestHeaders,
    params: {} as any,
    live_preview: {} as any,
    port: config.port as number,
    ...config,
  };
  defaultConfig.headers = { ...defaultConfig.headers } as AxiosRequestHeaders;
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


  const onError = (config as any).onError;
  if (onError) (defaultConfig as any).onError = (error: any) => trackConfigChanges(maskError(error), () => onError(error));

  const client = httpClient(defaultConfig as any);

  // Replace the default agents only; agents set by the user (including `false`) are kept.
  const agents = getSharedAgents();
  if (agents) {
    if (config.httpAgent === undefined) client.defaults.httpAgent = agents.httpAgent;
    if (config.httpsAgent === undefined) client.defaults.httpsAgent = agents.httpsAgent;
  }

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

  // Retry policy handlers.
  // Network-layer errors (DNS failures, connection resets, etc.) and 5xx responses are retried
  // by default, composed on top of any user-supplied retryCondition.
  // The user's retryCondition reference is never replaced — only wrapped.
  const combinedRetryCondition = (error: any) => {
    try {
      if (config.retryCondition && trackConfigChanges(error, () => config.retryCondition?.(error))) return true;
    } catch (e) {
      config.logHandler?.('warn', {
        type: 'retry_condition_error',
        message: `[Contentstack SDK] retryCondition callback threw: "${(e as Error)?.message ?? e}". Check your retryCondition implementation. Falling back to default network-error retry behavior.`,
        error: e,
      });
    }
    return Utility.isTransientNetworkError(error) || Utility.isTransientServerError(error);
  };
  const errorHandler = async (error: any) => {
    // Errors from outside the HTTP client, such as a throwing plugin, have no request to retry.
    if (!error?.config) throw error;
    // From here on, no other code can read credentials from the error.
    maskError(error);

    // The condition can count its calls, so ask once per error.
    let answer: boolean | undefined;
    const shouldRetry = () => (answer ??= combinedRetryCondition(error));

    // Without this, core also retries errors like 404 when the rate limit happens to be used up.
    const status = error.response?.status;
    if (status && status !== 401 && status !== 429 && !shouldRetry()) throw error;

    const retryConfig = { ...config, retryCondition: shouldRetry };
    if (Utility.isTransientServerError(error)) {
      // Fewer tries with growing delays, so that retries do not add load to a struggling server.
      retryConfig.retryLimit = config.retryLimit ?? 3;
      retryConfig.retryDelay = config.retryDelay ?? Utility.getBackoffDelay(error.config?.retryCount ?? 1);
    }

    const retryError = unmaskError(error);
    try {
      return await retryResponseErrorHandler(retryError, retryConfig, client);
    } catch (failure) {
      if (failure === retryError) throw error;
      // After the last 401 or 429 retry, core rejects with only the response body, which loses the status.
      throw failure !== undefined && failure === error.response?.data ? error : failure;
    }
  };
  client.interceptors.request.use((request: any) => {
    restoreHeaders(request.headers, client.defaults.headers);

    return retryRequestHandler(request);
  });
  client.interceptors.response.use(retryResponseHandler, errorHandler);

  if (config.plugins) {
    const plugins = config.plugins;
    // Each plugin gets the settled result of the previous one, whether it is sync or async.
    const runPlugins = (initial: any, step: (plugin: ContentstackPlugin, value: any) => any) =>
      plugins.reduce(
        (value: any, plugin) =>
          typeof value?.then === 'function' ? value.then((v: any) => step(plugin, v)) : step(plugin, value),
        initial
      );

    client.interceptors.request.use((reqConfig: any): any =>
      runPlugins(reqConfig, (pluginInstance, value) => pluginInstance.onRequest(value))
    );

    client.interceptors.response.use((response: any) =>
      runPlugins(response, (pluginInstance, value) => pluginInstance.onResponse(value.request, value, value.data))
    );
  }

  return new StackClass(client, config);
}
