import { HttpError } from './errors';
import { getRetryDelay, wait } from './retry';
import { buildUrl } from './serialize';
import type { FetchFunction, HttpAdapter, HttpClient, HttpClientParams, HttpRequestConfig, HttpResponse, InterceptorManager } from './types';

type Handler = { onFulfilled?: ((value: any) => any) | null; onRejected?: ((error: any) => any) | null };

class Interceptors<V> implements InterceptorManager<V> {
  private readonly handlers = new Map<number, Handler>();
  private nextId = 0;

  use(onFulfilled?: ((value: V) => any) | null, onRejected?: ((error: any) => any) | null): number {
    this.handlers.set(this.nextId, { onFulfilled, onRejected });

    return this.nextId++;
  }

  eject(id: number): void {
    this.handlers.delete(id);
  }

  clear(): void {
    this.handlers.clear();
  }

  list(): Handler[] {
    return [...this.handlers.values()];
  }
}

const isSuccess = (status: number) => status >= 200 && status < 300;

function parseBody(data: any): any {
  if (typeof data !== 'string' || !data) return data;
  try {
    return JSON.parse(data);
  } catch {
    return data;
  }
}

function toHeaders(headers: Record<string, any> = {}): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (value !== undefined && value !== null && value !== false) result[name] = String(value);
  }

  return result;
}

function createFetchAdapter(customFetch?: FetchFunction, fetchOptions?: Record<string, any>): HttpAdapter {
  return async (config) => {
    const { signal, timeout } = config;
    const controller = new AbortController();
    const onAbort = () => controller.abort(signal?.reason);
    let timedOut = false;
    const timer = timeout
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeout)
      : undefined;

    if (signal?.aborted) onAbort();
    else signal?.addEventListener('abort', onAbort, { once: true });

    try {
      // The global is read per request, so that tools which replace it later still see the calls.
      const response = await (customFetch ?? globalThis.fetch)(buildUrl(config.baseURL, config.url, config.params), {
        ...fetchOptions,
        ...config.fetchOptions,
        method: (config.method ?? 'get').toUpperCase(),
        headers: toHeaders(config.headers),
        signal: controller.signal,
      });
      const result: HttpResponse = {
        data: await response.text(),
        status: response.status,
        statusText: response.statusText,
        headers: Object.fromEntries(response.headers.entries()),
        config,
        request: config,
      };
      if (!isSuccess(result.status)) throw statusError(result);

      return result;
    } catch (error: any) {
      if (error instanceof HttpError) throw error;
      if (timedOut) {
        throw new HttpError(
          `Request timeout of ${timeout}ms exceeded. Please try again or increase the timeout value in your configuration.`,
          'TIMEOUT',
          config,
          undefined,
          error
        );
      }
      if (signal?.aborted) throw new HttpError('The request was aborted.', 'ABORTED', config, undefined, error);

      // Node puts the reason, such as ECONNREFUSED, in the cause of a general "fetch failed" error.
      const reason = error?.cause?.code ? error.cause : error;
      throw new HttpError(
        reason?.message || error?.message || 'Request failed before a response was received.',
        typeof reason?.code === 'string' ? reason.code : 'NETWORK_ERROR',
        config,
        undefined,
        error
      );
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  };
}

function statusError(response: HttpResponse): HttpError {
  return new HttpError(`Request failed with status code ${response.status}`, 'BAD_RESPONSE', response.config, {
    ...response,
    data: parseBody(response.data),
  });
}

/** A small HTTP client on native `fetch`, with the parts of the Axios interface that plugins rely on. */
export function httpClient(options: HttpClientParams & { defaultHostname?: string }): HttpClient {
  const { fetch: customFetch, fetchOptions, onError, ...rest } = options;
  const protocol = options.insecure ? 'http' : 'https';
  const baseURL =
    options.endpoint ||
    `${protocol}://${options.defaultHostname}:${options.port || 443}${options.basePath ?? ''}/${options.version || 'v3'}`;

  const defaults = {
    timeout: 30000,
    ...rest,
    baseURL,
    headers: { ...options.headers },
    params: { ...options.params },
    adapter: createFetchAdapter(customFetch, fetchOptions),
  };
  const requestInterceptors = new Interceptors<HttpRequestConfig>();
  const responseInterceptors = new Interceptors<HttpResponse>();

  const send = async (config: HttpRequestConfig): Promise<HttpResponse> => {
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await (config.adapter ?? client.defaults.adapter)(config);
        const result = { ...response, data: parseBody(response.data) };
        if (!isSuccess(result.status)) throw statusError(result);

        return result;
      } catch (error: any) {
        const delay = getRetryDelay(error, attempt, client.defaults, (failure) =>
          client.defaults.logHandler?.('warn', {
            type: 'retry_condition_error',
            message: `[Contentstack SDK] retryCondition callback threw: "${failure?.message ?? failure}". Check your retryCondition implementation. Falling back to default network-error retry behavior.`,
            error: failure,
          })
        );
        if (delay === undefined) throw error;
        await wait(delay, config.signal).catch(() => {
          throw new HttpError('The request was aborted.', 'ABORTED', config);
        });
      }
    }
  };

  const client: HttpClient = {
    defaults,
    interceptors: { request: requestInterceptors, response: responseInterceptors },
    stackConfig: undefined,
    request<T>(config: HttpRequestConfig): Promise<HttpResponse<T>> {
      const { adapter, ...base } = client.defaults;
      let chain: Promise<any> = Promise.resolve({
        method: 'get',
        ...base,
        ...config,
        headers: { ...base.headers, ...config.headers },
        params: { ...base.params, ...config.params },
      });
      // As in Axios, the request interceptor that was added last runs first.
      for (const { onFulfilled, onRejected } of requestInterceptors.list().reverse()) {
        chain = chain.then(onFulfilled, onRejected);
      }
      chain = chain.then(send);
      for (const { onFulfilled, onRejected } of responseInterceptors.list()) {
        chain = chain.then(onFulfilled, onRejected);
      }

      return chain;
    },
    get(url, config) {
      return client.request({ ...config, method: 'get', url });
    },
  };

  if (onError) responseInterceptors.use((response) => response, onError);

  return client;
}
