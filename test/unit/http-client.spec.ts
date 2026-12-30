import http from 'node:http';
import { inspect } from 'node:util';
import { AddressInfo } from 'node:net';
import qs from 'qs';
import contentstack, { APIError, StackConfig } from '../../src/index';
import { httpClient, serialize } from '../../src/http';
import { getRetryDelay } from '../../src/http/retry';
import { HttpError } from '../../src/http/errors';
import { buildUrl } from '../../src/http/serialize';

const respond = (body: any, init: ResponseInit = {}) => Promise.resolve(new Response(typeof body === 'string' ? body : JSON.stringify(body), init));

describe('serialize', () => {
  const old = (params: any) => qs.stringify(params, { arrayFormat: 'brackets' });

  it.each([
    { a: 1, b: true, c: 'x y', d: null, e: undefined },
    { 'include[]': ['a', 'b'], 'only[BASE][]': ['title', 'url'] },
    { list: ['a', undefined, null, 0, ''], empty: [], none: {} },
    { nested: { a: { b: ['c', { d: 1 }] } }, date: new Date(0) },
    { text: `!'()*~-_.&=?#%+/:;@$,[]{}"<>\\|^\` \n é 日本 😀` },
    { [`key !'()*&=`]: 'v', nan: NaN, zero: 0, negative: -1.5 },
  ])('gives the same text as qs for %j', (params) => {
    expect(serialize(params)).toBe(old(params));
  });

  it('gives the same text as qs for random input', () => {
    let seed = 7;
    const random = (max: number) => (seed = (seed * 48271) % 2147483647) % max;
    const text = () => Array.from({ length: random(6) }, () => String.fromCodePoint([32, 33, 38, 40, 42, 43, 61, 91, 93, 97, 233, 0x1f600][random(12)])).join('');
    const value = (depth: number): any => {
      const kind = random(depth > 2 ? 5 : 7);
      if (kind === 5) return Array.from({ length: random(4) }, () => value(depth + 1));
      if (kind === 6) return object(depth + 1);

      return [text(), random(1000), true, null, undefined][kind];
    };
    const object = (depth: number) => Object.fromEntries(Array.from({ length: random(4) }, (_, i) => [`${text()}${i}`, value(depth)]));

    for (let i = 0; i < 2000; i++) {
      const params = object(0);
      expect(serialize(params)).toBe(old(params));
    }
  });

  it('sends the query as JSON and does not change the parameters', () => {
    const params = { limit: 1, query: { title: { $in: ['a&b'] } } };

    expect(serialize(params)).toBe('limit=1&query=%7B%22title%22%3A%7B%22%24in%22%3A%5B%22a%26b%22%5D%7D%7D');
    expect(params).toEqual({ limit: 1, query: { title: { $in: ['a&b'] } } });
  });

  it('joins base URL, path and query', () => {
    expect(buildUrl('https://a.io/v3/', '/assets', { a: 1 })).toBe('https://a.io/v3/assets?a=1');
    expect(buildUrl('https://a.io/v3', 'https://b.io/x?y=1', { a: 1 })).toBe('https://b.io/x?y=1&a=1');
    expect(buildUrl('https://a.io/v3', '/assets')).toBe('https://a.io/v3/assets');
  });
});

describe('getRetryDelay', () => {
  const failure = (status?: number, headers = {}, code = 'BAD_RESPONSE') =>
    new HttpError('failed', code, {}, status ? { status, headers, data: {}, statusText: '', config: {} } : undefined);
  const delay = (error: any, attempt = 1, options = {}) => getRetryDelay(error, attempt, options, () => undefined);

  it('follows the wait time that the API asks for, up to a minute', () => {
    expect(delay(failure(429, { 'retry-after': '2' }))).toBe(2000);
    expect(delay(failure(503, { 'retry-after': new Date(Date.now() + 5000).toUTCString() }))).toBeGreaterThan(3000);
    expect(delay(failure(429, { 'retry-after': '86400' }))).toBe(60000);
    expect(delay(failure(429, { 'x-ratelimit-reset': String(Date.now() / 1000 + 3) }))).toBeGreaterThan(2000);
    expect(delay(failure(429, { 'retry-after': 'soon' }), 1, { retryDelay: 7 })).toBe(7);
  });

  it('waits longer after each try', () => {
    expect(delay(failure(503), 1)).toBeLessThan(400);
    expect(delay(failure(503), 2)).toBeGreaterThanOrEqual(600);
    expect(delay(failure(503), 3)).toBeUndefined();
  });

  it('supports a custom backoff and a custom condition', () => {
    expect(delay(failure(429), 2, { retryDelayOptions: { customBackoff: (count: number) => count * 10 } })).toBe(20);
    expect(delay(failure(408), 1, { retryCondition: () => true, retryDelay: 5 })).toBe(5);
    expect(delay(failure(408), 1, { retryCondition: () => false })).toBeUndefined();
  });

  it('retries connection problems, but not timeouts', () => {
    for (const code of ['ECONNRESET', 'ENOTFOUND', 'UND_ERR_SOCKET', 'UND_ERR_CONNECT_TIMEOUT']) {
      expect(delay(failure(undefined, {}, code), 1, { retryDelay: 1 })).toBe(1);
    }
    expect(delay(failure(undefined, {}, 'TIMEOUT'))).toBeUndefined();
    expect(delay(new Error('plugin failed'))).toBeUndefined();
  });
});

describe('fetch client', () => {
  const config: StackConfig = { apiKey: 'key', deliveryToken: 'secret-token', environment: 'env', retryDelay: 1 };

  it('calls the custom fetch with the fetch options', async () => {
    const fetch = jest.fn((_url: string, _init?: any) => respond({ assets: [] }));
    await contentstack.stack({ ...config, fetch, fetchOptions: { next: { revalidate: 60 }, cache: 'no-store' } }).asset().find();

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('https://cdn.contentstack.io:443/v3/assets?environment=env');
    expect(init).toMatchObject({ method: 'GET', cache: 'no-store', next: { revalidate: 60 } });
    expect(init.headers).toMatchObject({ api_key: 'key', access_token: 'secret-token' });
  });

  it('rejects a successful answer that is not JSON', async () => {
    const fetch = async () => new Response('<html>Sign in to this network</html>');

    await expect(contentstack.stack({ ...config, fetch }).asset().find()).rejects.toMatchObject({
      name: 'APIError',
      status: 200,
      error_code: 'INVALID_RESPONSE',
      message: 'The response is not JSON.',
    });
  });

  it('leaves the signal out when nothing can abort, so that React and Next.js can share equal requests', async () => {
    const fetch = jest.fn((_url: string, _init?: any) => respond({ assets: [] }));
    await contentstack.stack({ ...config, fetch, timeout: 0 }).asset().find();
    await contentstack.stack({ ...config, fetch }).asset().find();

    expect(fetch.mock.calls[0][1]).not.toHaveProperty('signal');
    expect(fetch.mock.calls[1][1].signal).toBeInstanceOf(AbortSignal);
  });

  it('sends preview requests to the preview host, without changing the shared headers', async () => {
    const fetch = jest.fn((_url: string, _init?: any) => respond({ entry: {} }));
    const live_preview = { enable: true, preview_token: 'preview', host: 'rest-preview.contentstack.com' };
    const stack = contentstack.stack({ ...config, fetch, live_preview });
    stack.livePreviewQuery({ live_preview: 'hash', contentTypeUid: 'a', entryUid: 'u' });
    await stack.contentType('a').entry('u').fetch();

    const [url, init] = fetch.mock.calls[0];
    expect(url).toMatch(/^https:\/\/rest-preview\.contentstack\.com\/content_types\/a\/entries\/u\?/);
    expect(init.headers).toMatchObject({ live_preview: 'hash', preview_token: 'preview' });
    expect(stack.getClient().defaults.headers).not.toHaveProperty('preview_token');
  });

  it('rejects when live preview has no host', async () => {
    const stack = contentstack.stack({ ...config, live_preview: { enable: true, preview_token: 'p' } as any });
    stack.livePreviewQuery({ live_preview: 'hash' } as any);
    await expect(stack.asset().find()).rejects.toThrow('Host is required for live preview');
  });

  it('does not expose tokens in errors', async () => {
    const fetch = () => respond({ error_message: 'nope', error_code: 105 }, { status: 401 });
    const error = await contentstack.stack({ ...config, fetch }).asset().find().catch((e) => e);

    expect(error).toBeInstanceOf(APIError);
    expect(error).toMatchObject({ status: 401, error_code: 105, error_message: 'nope' });
    expect(inspect(error, { depth: 10 })).not.toContain('secret-token');
  });

  it.each([
    ['plain text', () => respond('gateway down', { status: 400 }), { status: 400, error_code: 400, error_message: 'gateway down' }],
    ['no body', () => respond('', { status: 400 }), { status: 400, error_message: 'Request failed with status code 400' }],
    ['an empty success', () => respond(''), { status: 200, error_message: 'The response has no content.' }],
    ['a failure without details', () => Promise.reject(undefined), { status: 0, error_code: 'NETWORK_ERROR' }],
  ])('turns %s into an APIError', async (_name, fetch, expected) => {
    await expect(contentstack.stack({ ...config, fetch }).asset().find()).rejects.toMatchObject(expected);
  });

  it('reports the network code, after five tries', async () => {
    const cause = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:1'), { code: 'ECONNREFUSED' });
    const fetch = jest.fn(() => Promise.reject(new TypeError('fetch failed', { cause })));

    await expect(contentstack.stack({ ...config, fetch }).asset().find()).rejects.toMatchObject({ status: 0, error_code: 'ECONNREFUSED', message: cause.message });
    expect(fetch).toHaveBeenCalledTimes(5);
  });

  it.each([['UND_ERR_SOCKET', 'ECONNRESET'], ['UND_ERR_CONNECT_TIMEOUT', 'ETIMEDOUT']])('reports %s of fetch as %s', async (code, expected) => {
    const fetch = () => Promise.reject(new TypeError('fetch failed', { cause: Object.assign(new Error('closed'), { code }) }));

    await expect(contentstack.stack({ ...config, fetch, retryOnError: false }).asset().find()).rejects.toMatchObject({ error_code: expected });
  });

  it('sends one header when a plugin changes it in another case', async () => {
    const fetch = jest.fn((_url: string, _init?: any) => respond({ assets: [] }));
    const plugin = { onRequest: (request: any) => ({ ...request, headers: { ...request.headers, API_KEY: 'other' } }), onResponse: (_: any, response: any) => response };
    await contentstack.stack({ ...config, fetch, plugins: [plugin] }).asset().find();

    expect(new Headers(fetch.mock.calls[0][1].headers).get('api_key')).toBe('other');
  });

  it('leaves out characters that a header cannot hold', async () => {
    const fetch = jest.fn((_url: string, _init?: any) => respond({}));
    await httpClient({ fetch }).get('/x', { headers: { name: 'caf\u00e9 \u4f60\n' } });

    expect(new Headers(fetch.mock.calls[0][1].headers).get('name')).toBe('caf\u00e9');
  });

  it('sends a user name and password of the endpoint as a header', async () => {
    const fetch = jest.fn((_url: string, _init?: any) => respond({}));
    await httpClient({ fetch, endpoint: 'https://us%40er:pass@proxy.test/v3' }).get('/x', { params: { a: 'b@c' } });

    expect(fetch.mock.calls[0][0]).toBe('https://proxy.test/v3/x?a=b%40c');
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe(`Basic ${btoa('us@er:pass')}`);
  });

  it('recognizes a refused connection from the real fetch', async () => {
    await expect(contentstack.stack({ ...config, endpoint: 'http://127.0.0.1:1', retryOnError: false }).asset().find()).rejects.toMatchObject({ status: 0 });
  });

  it('keeps the interceptor order of Axios, and can eject and clear', async () => {
    const order: string[] = [];
    const client = httpClient({ fetch: () => respond({}) });
    const add = (name: string) => (value: any) => (order.push(name), value);
    client.interceptors.request.use(add('request 1'));
    client.interceptors.request.use(add('request 2'));
    const ejected = client.interceptors.request.use(add('ejected'));
    client.interceptors.request.eject(ejected);
    client.interceptors.response.use(add('response 1'));
    client.interceptors.response.use(add('response 2'));
    await client.get('/x');
    expect(order).toEqual(['request 2', 'request 1', 'response 1', 'response 2']);

    client.interceptors.request.clear();
    client.interceptors.response.clear();
    await client.get('/x');
    expect(order).toHaveLength(4);
  });

  it('calls onError, whose result replaces the response', async () => {
    const client = httpClient({ fetch: () => respond('', { status: 404 }), onError: (error) => ({ data: error.status }) });
    await expect(client.get('/x')).resolves.toEqual({ data: 404 });
  });

  it('fails a mocked response with an error status', async () => {
    const client = httpClient({});
    client.defaults.adapter = async (request) => ({ status: 404, statusText: '', data: '{"a":1}', headers: {}, config: request });
    await expect(client.get('/x')).rejects.toMatchObject({ status: 404, response: { data: { a: 1 } } });
  });

  describe('against a server that does not finish', () => {
    let server: http.Server;
    let endpoint: string;
    beforeAll(async () => {
      server = http.createServer((req, res) => {
        // Sends the start of a body, so that the timeout has to cover reading it too.
        if (req.url!.includes('body')) res.write('{"a":');
      });
      await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
      endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });
    afterAll(() => {
      server.closeAllConnections();
      server.close();
    });

    it.each(['headers', 'body'])('times out while waiting for the %s', async (part) => {
      await expect(contentstack.stack({ ...config, endpoint, timeout: 50 }).asset(part).fetch()).rejects.toMatchObject({
        error_code: 'TIMEOUT',
        message: expect.stringContaining('Request timeout of 50ms exceeded'),
      });
    });

    it('stops when the caller aborts, before or during the request', async () => {
      const client = httpClient({ endpoint });
      await expect(client.get('/x', { signal: AbortSignal.abort() })).rejects.toMatchObject({ code: 'ABORTED' });

      const controller = new AbortController();
      const pending = client.get('/x', { signal: controller.signal });
      setTimeout(() => controller.abort(), 20);
      await expect(pending).rejects.toMatchObject({ code: 'ABORTED' });
    });

    it('stops when the caller aborts between two tries', async () => {
      const controller = new AbortController();
      const client = httpClient({ fetch: () => respond('', { status: 503 }), retryDelay: 60000 });
      setTimeout(() => controller.abort(), 20);
      await expect(client.get('/x', { signal: controller.signal })).rejects.toMatchObject({ code: 'ABORTED' });
    });
  });
});
