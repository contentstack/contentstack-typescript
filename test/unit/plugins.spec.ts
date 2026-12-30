import contentstack, { APIError, ContentstackPlugin, HttpError, Policy, StackConfig } from '../../src/index';
import { getResource } from '../../src/http';

const respond = (body: any, status = 200) => new Response(JSON.stringify(body), { status });
const config = { apiKey: 'key', deliveryToken: 'token', environment: 'env', retryDelay: 1 };
const entry = (options: Partial<StackConfig>) => contentstack.stack({ ...config, ...options }).contentType('blog').entry('e1').fetch<any>();

describe('plugins', () => {
  it('runs every hook in order, once per call or once per request', async () => {
    const log: string[] = [];
    const plugin = (name: string): ContentstackPlugin => ({
      name,
      setup: () => void log.push(`${name} setup`),
      onRequest: () => void log.push(`${name} request`),
      async handleRequest(request, next) {
        log.push(`${name} handle in`);
        const response = await next(request);
        log.push(`${name} handle out`);

        return response;
      },
      async handleFetch(url, init, next) {
        log.push(`${name} fetch`);

        return next(url, init);
      },
      onRetry: ({ attempt, error }) => void log.push(`${name} retry ${attempt} ${error.status}`),
      onResponse: () => void log.push(`${name} response`),
      onError: () => void log.push(`${name} error`),
    });
    const fetch = jest.fn().mockResolvedValueOnce(respond({}, 503)).mockResolvedValue(respond({ entry: { uid: 'e1' } }));

    await expect(entry({ fetch, plugins: [plugin('a'), plugin('b')] })).resolves.toEqual({ uid: 'e1' });
    expect(log).toEqual([
      'a setup', 'b setup', 'a request', 'b request', 'a handle in', 'b handle in', 'a fetch', 'b fetch', 'a retry 1 503', 'b retry 1 503',
      'a fetch', 'b fetch', 'b handle out', 'a handle out', 'a response', 'b response',
    ]);
  });

  it('works with a plugin for version 5', async () => {
    class OldPlugin implements ContentstackPlugin {
      header = 'x-old';
      onRequest(request: any): any {
        return { ...request, headers: { ...request.headers, [this.header]: '1' }, startedAt: 1 };
      }
      onResponse(request: any, response: any, data: any): any {
        return { ...response, data: { entry: { ...data.entry, startedAt: request.startedAt, status: response.status } } };
      }
    }
    const fetch = jest.fn((_url: string, _init?: any) => Promise.resolve(respond({ entry: { uid: 'e1' } })));

    await expect(entry({ fetch, plugins: [new OldPlugin()] })).resolves.toEqual({ uid: 'e1', startedAt: 1, status: 200 });
    expect(fetch.mock.calls[0][1].headers['x-old']).toBe('1');
  });

  it('can answer without the API', async () => {
    const fetch = jest.fn();
    const onResponse = jest.fn();
    const plugin: ContentstackPlugin = { handleRequest: async (request) => ({ data: { entry: { type: request.resource?.type } } }), onResponse };

    await expect(entry({ fetch, plugins: [plugin] })).resolves.toEqual({ type: 'entry' });
    expect(fetch).not.toHaveBeenCalled();
    expect(onResponse.mock.calls[0][1]).toMatchObject({ status: 200, request: { resource: { uid: 'e1', contentTypeUid: 'blog' } } });
  });

  it('can replace the network request', async () => {
    const fetch = jest.fn((url: string) => Promise.resolve(respond({ entry: { url } })));
    const plugin: ContentstackPlugin = { handleFetch: (url, init, next) => next(url.replace('cdn.contentstack.io:443', 'proxy.test'), init) };

    await expect(entry({ fetch, plugins: [plugin] })).resolves.toEqual({ url: 'https://proxy.test/v3/content_types/blog/entries/e1?environment=env' });
  });

  it('can change or stop retries', async () => {
    const failing = () => jest.fn(() => Promise.resolve(respond({ error_message: 'down' }, 503)));
    const stopped = failing();
    await expect(entry({ fetch: stopped, plugins: [{ onRetry: () => false }] })).rejects.toMatchObject({ status: 503, error_message: 'down' });
    expect(stopped).toHaveBeenCalledTimes(1);

    const seen: number[] = [];
    const slower = failing();
    await expect(entry({ fetch: slower, plugins: [{ onRetry: () => 2 }, { onRetry: ({ delay }) => void seen.push(delay) }] })).rejects.toThrow('down');
    expect(slower).toHaveBeenCalledTimes(3);
    expect(seen).toEqual([2, 2]);
  });

  it('can answer, replace or watch a failed call', async () => {
    const fetch = () => Promise.resolve(respond({ error_message: 'nope' }, 404));
    const errors: any[] = [];
    const watch: ContentstackPlugin = { onError: (error, request) => void errors.push([error, request?.resource?.type]) };

    await expect(entry({ fetch, plugins: [watch] })).rejects.toBeInstanceOf(APIError);
    expect(errors[0]).toEqual([expect.any(HttpError), 'entry']);

    await expect(entry({ fetch, plugins: [{ onError: async () => ({ data: { entry: { uid: 'fallback' } } }) }, watch] })).resolves.toEqual({ uid: 'fallback' });
    expect(errors).toHaveLength(1);

    const custom = new Error('custom');
    await expect(entry({ fetch, plugins: [{ onError: () => { throw custom; } }, watch] })).rejects.toMatchObject({ error_message: 'custom', cause: custom });
    expect(errors[1][0]).toBe(custom);
  });

  it.each(['onRequest', 'handleRequest', 'handleFetch', 'onResponse'])('reports an error in %s to onError', async (hook) => {
    const onError = jest.fn();
    const broken = { [hook]: () => { throw new Error(`broken ${hook}`); }, onError };

    await expect(entry({ fetch: async () => respond({ entry: {} }), plugins: [broken] })).rejects.toThrow(`broken ${hook}`);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('can be added later, and gets the stack', async () => {
    const setup = jest.fn();
    const onResponse = jest.fn();
    const stack = contentstack.stack({ ...config, fetch: async () => respond({ assets: [] }) });

    expect(stack.use({ setup, onResponse })).toBe(stack);
    expect(setup).toHaveBeenCalledWith(stack);
    await stack.asset().find();
    expect(onResponse).toHaveBeenCalledTimes(1);
  });

  it('runs around the cache', async () => {
    const items = new Map();
    const persistenceStore = { getItem: (key: string) => items.get(key), setItem: (key: string, value: any) => items.set(key, value) };
    const plugin = { handleRequest: jest.fn((request: any, next: any) => next(request)), handleFetch: jest.fn((url: string, init: any, next: any) => next(url, init)) };
    const stack = contentstack.stack({
      ...config, plugins: [plugin], fetch: async () => respond({ assets: [] }), cacheOptions: { policy: Policy.CACHE_ELSE_NETWORK, persistenceStore },
    });
    await stack.asset().find();
    await stack.asset().find();

    expect(plugin.handleRequest).toHaveBeenCalledTimes(2);
    expect(plugin.handleFetch).toHaveBeenCalledTimes(1);
  });
});

describe('getResource', () => {
  it.each([
    ['/content_types', { type: 'content_types' }],
    ['/content_types/a%20b', { type: 'content_type', uid: 'a b' }],
    ['/content_types/blog/entries', { type: 'entries', contentTypeUid: 'blog' }],
    ['/content_types/blog/entries/e1', { type: 'entry', uid: 'e1', contentTypeUid: 'blog' }],
    ['/assets', { type: 'assets' }],
    ['/assets/a1', { type: 'asset', uid: 'a1' }],
    ['/global_fields', { type: 'global_fields' }],
    ['/global_fields/seo', { type: 'global_field', uid: 'seo' }],
    ['/taxonomies', { type: 'taxonomies' }],
    ['/taxonomies/entries', { type: 'entries' }],
    ['/taxonomies/t', { type: 'taxonomy', uid: 't' }],
    ['/taxonomies/t/terms', { type: 'terms', taxonomyUid: 't' }],
    ['/taxonomies/t/terms/x/ancestors', { type: 'term', uid: 'x', taxonomyUid: 't' }],
    ['/stacks/sync', { type: 'sync' }],
  ])('describes %s', (path, expected) => expect(getResource(path)).toMatchObject(expected));

  it('does not know other paths', () => expect(getResource('/x')).toBeUndefined());
});
