/** Examples of plugins. Every hook is optional, see `ContentstackPlugin` for all of them. */
import contentstack, { ContentstackPlugin } from '@contentstack/delivery-sdk';

/** Changes each request and response. */
const requestId: ContentstackPlugin = {
  name: 'request-id',
  onRequest: (request) => ({ ...request, headers: { ...request.headers, 'x-request-id': crypto.randomUUID() } }),
  onResponse: (request, response, data) => ({ ...response, data: { ...data, requestId: request.headers['x-request-id'] } }),
};

/** Measures each call, with its retries. A function gives a plugin its own options. */
const timing = (report: (type: string | undefined, milliseconds: number) => void): ContentstackPlugin => ({
  name: 'timing',
  async handleRequest(request, next) {
    const start = performance.now();
    try {
      return await next(request);
    } finally {
      report(request.resource?.type, performance.now() - start);
    }
  },
});

/** Answers from fixtures in tests, without the API. */
const fixtures = (entries: Record<string, object>): ContentstackPlugin => ({
  name: 'fixtures',
  async handleRequest(request, next) {
    const entry = request.resource?.type === 'entry' && entries[request.resource.uid!];

    return entry ? { data: { entry } } : next(request);
  },
});

/** Logs the network traffic, and gives up early when the API is slow to recover. */
class NetworkLog implements ContentstackPlugin {
  name = 'network-log';

  async handleFetch(...[url, init, next]: Parameters<NonNullable<ContentstackPlugin['handleFetch']>>) {
    const response = await next(url, init);
    console.log(response.status, url);

    return response;
  }

  onRetry({ attempt, delay }: { attempt: number; delay: number }) {
    if (delay > 5000) return false;
    console.log(`Request ${attempt} failed, trying again in ${delay} ms`);
  }
}

/** Shows an empty list when the API can't be reached, and reports the error. */
const emptyLists: ContentstackPlugin = {
  name: 'empty-lists',
  onError(error, request) {
    console.error(error.message);
    if (request?.resource?.type === 'entries') return { data: { entries: [] } };
  },
};

const stack = contentstack.stack({
  apiKey: 'your-api-key',
  deliveryToken: 'your-delivery-token',
  environment: 'your-environment',
  plugins: [requestId, timing(console.log), fixtures({ home: { title: 'Home' } }), new NetworkLog()],
});

// A plugin can also be added later.
stack.use(emptyLists);
