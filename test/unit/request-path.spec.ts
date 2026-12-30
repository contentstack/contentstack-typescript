import http from 'node:http';
import { AddressInfo } from 'node:net';
import contentstack, { ImageTransform, Policy, PersistenceStore, QueryOperation, StackConfig } from '../../src/index';

/** Runs the whole SDK against a real local server, so the adapter, interceptors and agents are all covered. */
describe('Request path against a local server', () => {
  let server: http.Server;
  let endpoint: string;
  let status = 200;
  let connections = 0;
  let requests: { url: string; headers: http.IncomingHttpHeaders }[] = [];

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      requests.push({ url: decodeURIComponent(req.url!), headers: req.headers });
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(status === 200 ? { entries: [{ url: req.url }] } : { error_message: 'failed', error_code: status }));
    });
    server.on('connection', () => connections++);
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v3`;
  });

  afterAll(async () => {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  });

  beforeEach(() => {
    status = 200;
    connections = 0;
    requests = [];
  });

  const createStack = (options: Partial<StackConfig> = {}) =>
    contentstack.stack({ apiKey: 'key', deliveryToken: 'secret-token', environment: 'env', endpoint, retryDelay: 1, ...options });

  const memoryStore = () => {
    const items = new Map<string, any>();
    const store: PersistenceStore = {
      setItem: (key, value) => void items.set(key, value),
      getItem: (key) => items.get(key),
    };

    return { store, items };
  };

  const cachedStack = (policy: Policy, store = memoryStore().store) =>
    createStack({ cacheOptions: { policy, persistenceStore: store } });

  describe('caching', () => {
    const policies = [Policy.CACHE_ELSE_NETWORK, Policy.CACHE_THEN_NETWORK, Policy.NETWORK_ELSE_CACHE];

    it.each(policies)('%s rejects when the request fails and nothing is cached', async (policy) => {
      for (const code of [412, 503]) {
        status = code;
        await expect(cachedStack(policy).contentType('a').entry().query().find()).rejects.toMatchObject({ status: code });
      }
    });

    it('NETWORK_ELSE_CACHE serves the cached copy during an outage', async () => {
      const stack = cachedStack(Policy.NETWORK_ELSE_CACHE);
      const fresh = await stack.contentType('a').entry().query().find();
      status = 503;

      expect(await stack.contentType('a').entry().query().find()).toEqual(fresh);
    });

    it('NETWORK_ELSE_CACHE does not hide client errors behind the cache', async () => {
      const stack = cachedStack(Policy.NETWORK_ELSE_CACHE);
      await stack.contentType('a').entry().query().find();
      status = 404;

      await expect(stack.contentType('a').entry().query().find()).rejects.toMatchObject({ status: 404 });
    });

    it('keeps requests that return different content apart', async () => {
      const stack = cachedStack(Policy.CACHE_ELSE_NETWORK);
      const calls = [
        () => stack.contentType('a').entry('u').locale('en-us').fetch(),
        () => stack.contentType('a').entry('u').locale('fr-fr').fetch(),
        () => stack.contentType('a').entry('u').variants('v1').fetch(),
        () => stack.contentType('a').entry('u').variants('v1', 'dev').fetch(),
        () => stack.contentType('a').entry().query().limit(1).find(),
        () => stack.contentType('a').entry().query().limit(2).find(),
        () => stack.contentType('a').entry().query().equalTo('title', 'x').find(),
        () => stack.asset().find(),
        () => stack.contentType().find(),
      ];
      for (const call of calls) await call();
      expect(requests).toHaveLength(calls.length);

      for (const call of calls) await call();
      expect(requests).toHaveLength(calls.length);
    });

    it('does not put the delivery token in cache keys', async () => {
      const { store, items } = memoryStore();
      await cachedStack(Policy.CACHE_ELSE_NETWORK, store).contentType('a').entry().query().find();

      expect(items.size).toBe(1);
      expect([...items.keys()].join()).not.toContain('secret-token');
    });

    it('still serves the response when the store throws', async () => {
      const broken: PersistenceStore = {
        setItem: () => { throw new Error('quota exceeded'); },
        getItem: () => { throw new Error('blocked'); },
      };

      await expect(cachedStack(Policy.CACHE_ELSE_NETWORK, broken).asset().find()).resolves.toHaveProperty('entries');
    });
  });

  describe('connections', () => {
    it('reuses one connection across requests and stacks', async () => {
      for (let i = 0; i < 5; i++) await createStack().asset().find();

      expect(connections).toBeLessThanOrEqual(1);
    });

    it.each(['httpAgent', 'httpsAgent', 'proxy', 'adapter', 'paramsSerializer'])('rejects the removed option %s', (name) => {
      expect(() => createStack({ [name]: {} })).toThrow(`Removed in version 6: ${name}`);
      expect(() => createStack({ [name]: false })).not.toThrow();
    });
  });

  describe('debug logging', () => {
    it('masks the delivery token but still sends it', async () => {
      const logHandler = jest.fn();
      await createStack({ debug: true, logHandler }).asset().find();

      expect(JSON.stringify(logHandler.mock.calls)).not.toContain('secret-token');
      expect(requests[0].headers.access_token).toBe('secret-token');
    });

    it('works without a log handler', async () => {
      const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
      await expect(createStack({ debug: true }).asset().find()).resolves.toBeDefined();

      expect(log).toHaveBeenCalled();
      log.mockRestore();
    });
  });

  it('runs async plugins in order, each with the result of the one before', async () => {
    const plugin = (name: string) => ({
      onRequest: async (config: any) => ({ ...config, params: { ...config.params, [name]: 1 } }),
      onResponse: async (_req: any, res: any, data: any) => ({ ...res, data: { ...data, order: [...(data.order ?? []), name] } }),
    });
    const result: any = await createStack({ plugins: [plugin('p1'), plugin('p2')] }).asset().find();

    expect(requests[0].url).toContain('p1=1&p2=1');
    expect(result.order).toEqual(['p1', 'p2']);
  });

  describe('queries', () => {
    const query = () => createStack().contentType('a').entry().query();

    it('next() keeps the page size after the first page', async () => {
      await query().paginate({ skip: 0, limit: 50 }).next().find();
      expect(requests[0].url).toContain('skip=50&limit=50');
    });

    it('sends boolean filters', async () => {
      await query().equalTo('featured', false).notEqualTo('archived', true).find();
      expect(requests[0].url).toContain('{"featured":false,"archived":{"$ne":true}}');
    });

    it('keeps arrays as arrays when encoding', async () => {
      await query().containedIn('color', ['red', 'blue']).find(true);
      expect(requests[0].url).toContain('{"color":{"$in":["red","blue"]}}');
    });
  });

  describe('independent queries', () => {
    it('does not share filters, paging or references between queries of one entry object', async () => {
      const entries = createStack().contentType('a').entry().includeReference('author');
      const first = entries.query().equalTo('title', 'x').limit(1);
      entries.includeReference('category');
      await entries.query().find();
      await first.find();

      expect(requests[0].url).not.toContain('query=');
      expect(requests[0].url).not.toContain('limit');
      expect(requests[1].url).not.toContain('category');
    });
  });

  describe('UIDs in the URL', () => {
    it('cannot reach another endpoint or add parameters', async () => {
      let raw = '';
      const plugin = { onRequest: (config: any) => ((raw = config.url), config), onResponse: (_req: any, res: any) => res };
      await createStack({ plugins: [plugin] }).contentType('a').entry('../../../assets?x=1').fetch();

      expect(raw).toBe('/content_types/a/entries/..%2F..%2F..%2Fassets%3Fx%3D1');
    });

    it('rejects dot segments', () => {
      expect(() => createStack().asset('..')).toThrow('Invalid UID');
    });
  });

  describe('failures', () => {
    const find = (options: Partial<StackConfig> = {}) => createStack(options).contentType('a').entry().query().find();

    it.each([500, 502, 503, 504])('retries %i twice, then rejects with the status', async (code) => {
      status = code;
      await expect(find()).rejects.toMatchObject({ status: code, error_message: 'failed' });
      expect(requests).toHaveLength(3);
    });

    it('recovers when a server error clears up', async () => {
      status = 503;
      const plugin = { onRequest: (config: any) => config, onResponse: (_req: any, res: any) => res };
      const pending = find({ retryDelay: 100, plugins: [plugin] });
      setTimeout(() => (status = 200), 50);

      await expect(pending).resolves.toHaveProperty('entries');
    });

    it('respects retryLimit and retryOnError', async () => {
      status = 503;
      await expect(find({ retryLimit: 1 })).rejects.toMatchObject({ status: 503 });
      expect(requests).toHaveLength(1);

      await expect(find({ retryOnError: false })).rejects.toMatchObject({ status: 503 });
      expect(requests).toHaveLength(2);
    });

    it.each([401, 404])('does not retry a %i response', async (code) => {
      status = code;
      await expect(find()).rejects.toMatchObject({ status: code });
      expect(requests).toHaveLength(1);
    });

    it('sends five requests for a 429 response, then rejects with the real error', async () => {
      status = 429;
      await expect(find()).rejects.toMatchObject({ status: 429, error_code: 429, error_message: 'failed' });
      expect(requests).toHaveLength(5);
    });

    it('runs plugins once per call, not once per try', async () => {
      status = 503;
      const onRequest = jest.fn((config: any) => config);
      await expect(find({ plugins: [{ onRequest, onResponse: (_req, res) => res }] })).rejects.toMatchObject({ status: 503 });

      expect(requests).toHaveLength(3);
      expect(onRequest).toHaveBeenCalledTimes(1);
    });

    it.each(['onRequest', 'onResponse'])('rejects when a plugin throws in %s', async (hook) => {
      const plugin = {
        onRequest: (config: any) => config,
        onResponse: (_req: any, res: any) => res,
        [hook]: () => { throw new Error('plugin failed'); },
      };

      await expect(find({ plugins: [plugin] })).rejects.toThrow('plugin failed');
    });
  });

  describe('taxonomies', () => {
    it('finds entries when there is a filter, and taxonomies when there is none', async () => {
      await createStack().taxonomy().where('taxonomies.color', QueryOperation.EQUALS, 'red').find();
      await createStack().taxonomy().find();

      expect(requests[0].url).toBe('/v3/taxonomies/entries?environment=env&query={"taxonomies.color":"red"}');
      expect(requests[1].url).toBe('/v3/taxonomies?environment=env');
    });
  });

  it('exports ImageTransform as a class', () => {
    expect('https://x.io/a.jpg'.transform(new ImageTransform().bgColor('cccccc'))).toBe('https://x.io/a.jpg?bg-color=cccccc');
  });
});
