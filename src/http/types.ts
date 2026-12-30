/** What a call asks for, so that plugins don't have to read the URL. */
export interface Resource {
  type:
    | 'entry'
    | 'entries'
    | 'asset'
    | 'assets'
    | 'content_type'
    | 'content_types'
    | 'global_field'
    | 'global_fields'
    | 'taxonomy'
    | 'taxonomies'
    | 'term'
    | 'terms'
    | 'sync';
  /** UID of the entry, asset, content type, global field, taxonomy or term, if the call asks for one. */
  uid?: string;
  contentTypeUid?: string;
  taxonomyUid?: string;
}

export interface RetryInfo {
  error: any;
  request: HttpRequestConfig;
  /** Number of requests sent so far for this call. */
  attempt: number;
  /** Milliseconds until the next request. */
  delay: number;
}

/** Lets plugins take part in the steps between the interceptors. */
export interface HttpHooks {
  handleRequest(request: HttpRequestConfig, send: (request: HttpRequestConfig) => Promise<HttpResponse>): Promise<HttpResponse>;
  /** Returns the delay to use, or false to stop. */
  onRetry(retry: RetryInfo): Promise<number | false>;
}

/** A request as plugins, interceptors and adapters see it. Custom properties are kept. */
export interface HttpRequestConfig {
  url?: string;
  baseURL?: string;
  method?: string;
  headers?: Record<string, any>;
  params?: Record<string, any>;
  /** Milliseconds before a request fails. 0 turns the timeout off. */
  timeout?: number;
  signal?: AbortSignal;
  /** What the call asks for. Set by the SDK. */
  resource?: Resource;
  [key: string]: any;
}

export interface HttpResponse<T = any> {
  data: T;
  status: number;
  statusText: string;
  headers: Record<string, any>;
  config: HttpRequestConfig;
  request?: any;
}

export type HttpAdapter = (config: HttpRequestConfig) => Promise<HttpResponse>;

/** The parts of `fetch` that the SDK needs, so that the `fetch` of packages such as `undici` fits too. */
export type FetchFunction = (
  url: string,
  init?: any
) => Promise<{
  status: number;
  statusText: string;
  headers: { entries(): Iterable<[string, string]> };
  text(): Promise<string>;
}>;

export interface InterceptorManager<V> {
  use(onFulfilled?: ((value: V) => any) | null, onRejected?: ((error: any) => any) | null): number;
  eject(id: number): void;
  clear(): void;
}

export interface HttpClient {
  defaults: HttpRequestConfig & RetryOptions & {
    headers: Record<string, any>;
    params: Record<string, any>;
    adapter: HttpAdapter;
  };
  interceptors: {
    request: InterceptorManager<HttpRequestConfig>;
    response: InterceptorManager<HttpResponse>;
  };
  request<T = any>(config: HttpRequestConfig): Promise<HttpResponse<T>>;
  get<T = any>(url: string, config?: HttpRequestConfig): Promise<HttpResponse<T>>;
  stackConfig: any;
}

export interface RetryOptions {
  /** Set to false to turn retries off. Default: true. */
  retryOnError?: boolean;
  /** Most requests to send for one call, the first one included. Default: 5, or 3 for server errors. */
  retryLimit?: number;
  /** Fixed delay between tries in milliseconds. Default: a growing delay that starts at 300. */
  retryDelay?: number;
  /** Return true to also retry an error that the SDK would not retry. */
  retryCondition?: (error: any) => boolean;
  retryDelayOptions?: { customBackoff?: (retryCount: number, error: any) => number };
}

export interface HttpClientParams extends RetryOptions {
  /** Replaces the whole base URL, including the version. */
  endpoint?: string;
  /** Use http instead of https. */
  insecure?: boolean;
  port?: number;
  /** API version. Default: `v3`. */
  version?: string;
  basePath?: string;
  headers?: Record<string, any>;
  /** Query parameters to send with every request. */
  params?: Record<string, any>;
  /** Milliseconds before a request fails. Default: 30000. */
  timeout?: number;
  /** Replaces the global `fetch`, for example to use a proxy. */
  fetch?: FetchFunction;
  /** Extra options for every `fetch` call, such as `cache`, or `next` in Next.js. */
  fetchOptions?: Record<string, any>;
  /** Called with the error of a failed request. The result replaces the response, so rethrow to keep the failure. */
  onError?: (error: any) => any;
}
