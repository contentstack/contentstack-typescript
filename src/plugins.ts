import type { ContentstackPlugin } from './common/types';
import type { FetchFunction, HttpClient, HttpHooks, HttpResponse } from './http';

type AroundHook = 'handleRequest' | 'handleFetch';

/** Wraps a function in the hooks of all plugins. The first plugin is the outermost one. */
function wrap(plugins: ContentstackPlugin[], hook: AroundHook, inner: (...args: any[]) => Promise<any>): (...args: any[]) => Promise<any> {
  return plugins.reduceRight(
    (next, plugin) => (plugin[hook] ? async (...args: any[]) => (plugin[hook] as any)(...args, next) : next),
    inner
  );
}

/** Hooks for the parts of a call that interceptors can't reach. Reads the list per call, so that `stack.use()` works. */
export function createHooks(plugins: ContentstackPlugin[]): HttpHooks {
  return {
    handleRequest: (request, send) =>
      wrap(plugins, 'handleRequest', send)(request).then((response: Partial<HttpResponse>) => ({
        data: undefined,
        // A plugin that answers by itself only has to return `data`.
        status: 200,
        statusText: 'OK',
        headers: {},
        config: request,
        request,
        ...response,
      })),
    async onRetry(retry) {
      let { delay } = retry;
      for (const plugin of plugins) {
        const answer = await plugin.onRetry?.({ ...retry, delay });
        if (answer === false) return false;
        if (typeof answer === 'number') delay = answer;
      }

      return delay;
    },
  };
}

/** Puts the `handleFetch` hooks around the custom or global `fetch`. */
export function createFetch(plugins: ContentstackPlugin[], customFetch?: FetchFunction): FetchFunction {
  // The global is read per request, so that tools which replace it later still see the calls.
  return (url, init) => wrap(plugins, 'handleFetch', async (u, i) => (customFetch ?? globalThis.fetch)(u, i))(url, init);
}

/** Runs `onRequest`, `onResponse` and `onError`, one plugin after the other. */
export function addInterceptors(client: HttpClient, plugins: ContentstackPlugin[]): void {
  // A hook that returns nothing leaves the value as it is.
  client.interceptors.request.use(async (request) => {
    for (const plugin of plugins) request = (await plugin.onRequest?.(request)) ?? request;

    return request;
  });
  const handleError = async (error: any): Promise<any> => {
    for (const plugin of plugins) {
      try {
        const recovered = await plugin.onError?.(error, error?.config);
        if (recovered !== undefined) return recovered;
      } catch (replacement) {
        error = replacement;
      }
    }
    throw error;
  };
  client.interceptors.response.use(async (response) => {
    try {
      for (const plugin of plugins) response = (await plugin.onResponse?.(response.request, response, response.data)) ?? response;
    } catch (error) {
      return handleError(error);
    }

    return response;
  }, handleError);
}
