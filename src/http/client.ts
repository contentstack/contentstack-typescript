import { restoreHeaders } from '../common/redact';
import { HttpError } from './errors';
import { getRetryDelay, wait } from './retry';
import { buildUrl } from './serialize';
import type { FetchFunction, HttpAdapter, HttpHooks, HttpClient, HttpClientParams, HttpRequestConfig, HttpResponse, InterceptorManager } from './types';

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

/** Header names ignore case, so a name that comes later replaces the same name in another case, as in Axios. */
function toHeaders(headers: Record<string, any> = {}): Record<string, string> {
  const result = new Map<string, [string, string]>();
  for (const [name, value] of Object.entries(headers)) {
    if (value === undefined || value === null || value === false) continue;
    // `fetch` rejects a value with characters that a header can't hold. Axios left them out.
    result.set(name.toLowerCase(), [name, String(value).replace(/[^\t\x20-\x7e\x80-\xff]/g, '')]);
  }

  return Object.fromEntries(result.values());
}

/** `fetch` refuses a URL that holds a user name and password, so they move to the header that Axios made of them. */
function moveCredentials(url: string, headers: Record<string, string>): string {
  if (!/^https?:\/\/[^/?#]*@/.test(url)) return url;

  const parsed = new URL(url);
  const credentials = `${decodeURIComponent(parsed.username)}:${decodeURIComponent(parsed.password)}`;
  headers.Authorization = `Basic ${btoa(credentials)}`;

  return url.replace(/^(https?:\/\/)[^/?#]*@/, '$1');
}

/** Codes of `fetch` in Node, with the codes that Node's own HTTP client uses for the same failure. */
const NODE_ERROR_CODES: Record<string, string> = {
  UND_ERR_SOCKET: 'ECONNRESET',
  UND_ERR_CONNECT_TIMEOUT: 'ETIMEDOUT',
};

function createFetchAdapter(customFetch?: FetchFunction, fetchOptions?: Record<string, any>): HttpAdapter {
  return async (config) => {
    const { signal, timeout } = config;
    // React and Next.js share equal requests only when there is no signal, so leave it out if nothing can abort.
    const controller = signal || timeout ? new AbortController() : undefined;
    const onAbort = () => controller?.abort(signal?.reason);
    let timedOut = false;
    const timer = timeout
      ? setTimeout(() => {
          timedOut = true;
          controller?.abort();
        }, timeout)
      : undefined;

    if (signal?.aborted) onAbort();
    else signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const headers = toHeaders(config.headers);
      const url = moveCredentials(buildUrl(config.baseURL, config.url, config.params), headers);
      // The global is read per request, so that tools which replace it later still see the calls.
      const response = await (customFetch ?? globalThis.fetch)(url, {
        ...fetchOptions,
        ...config.fetchOptions,
        method: (config.method ?? 'get').toUpperCase(),
        headers,
        ...(controller && { signal: controller.signal }),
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
      const message = reason?.message || error?.message || 'Request failed before a response was received.';
      throw new HttpError(
        // Browsers hide the reason, so name the usual ones.
        typeof window === 'undefined'
          ? message
          : `${message} (no response). Check the CORS settings, the request headers and the network connection.`,
        typeof reason?.code === 'string' ? NODE_ERROR_CODES[reason.code] ?? reason.code : 'NETWORK_ERROR',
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
export function httpClient(options: HttpClientParams & { defaultHostname?: string }, hooks?: HttpHooks): HttpClient {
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
        // For example the HTML page of a proxy. Without an error it would pass for content.
        if (typeof response.data === 'string' && response.data === result.data && response.data) {
          throw new HttpError('The response is not JSON.', 'INVALID_RESPONSE', config, result);
        }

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
        const wantedDelay = hooks ? await hooks.onRetry({ error, request: config, attempt, delay }) : delay;
        if (wantedDelay === false) throw error;
        await wait(wantedDelay, config.signal).catch(() => {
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
      const headers = { ...base.headers, ...config.headers };
      restoreHeaders(headers, { ...base.headers, preview_token: client.stackConfig?.live_preview?.preview_token });
      let chain: Promise<any> = Promise.resolve({
        method: 'get',
        ...base,
        ...config,
        headers,
        params: { ...base.params, ...config.params },
      });
      // As in Axios, the request interceptor that was added last runs first.
      for (const { onFulfilled, onRejected } of requestInterceptors.list().reverse()) {
        chain = chain.then(onFulfilled, onRejected);
      }
      chain = chain.then((request) => (hooks ? hooks.handleRequest(request, send) : send(request)));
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
