import contentstack, { Policy } from '../../src/index';
import { cacheTags, getCacheTags, getWebhookTags } from '../../src/cache-tags';

const config = { apiKey: 'key', deliveryToken: 'token', environment: 'env', retryDelay: 1 };
const reference = (uid: string, type = 'author') => ({ uid, _content_type_uid: type, name: uid });
const asset = (uid: string) => ({ uid, filename: 'a.png', url: 'https://x.test/a.png' });

describe('getCacheTags', () => {
  const tags = (resource: any, data: any) => getCacheTags({ resource }, data);

  it('names an entry with its references, embedded items and assets', () => {
    const entry = {
      uid: 'e1', image: asset('a1'), author: [{ ...reference('r1'), company: [reference('r2', 'company')] }],
      _embedded_items: { body: [reference('r3', 'quote'), { ...asset('a2'), _content_type_uid: 'sys_assets' }] },
      empty: null, list: [1, 'x'],
    };
    expect(tags({ type: 'entry', uid: 'e1', contentTypeUid: 'blog' }, { entry })).toEqual(['cs-entry-e1', 'cs-asset-a1', 'cs-entry-r1', 'cs-entry-r2', 'cs-entry-r3', 'cs-asset-a2']);
  });

  it('names whole types when there are too many items', () => {
    const entries = Array.from({ length: 100 }, (_, i) => ({ uid: `e${i}`, author: [reference(`r${i}`)], image: asset(`a${i}`) }));

    expect(tags({ type: 'entries', contentTypeUid: 'blog' }, { entries })).toEqual(['cs-entries-blog', 'cs-entries-author', 'cs-assets']);
  });

  it.each([
    [{ type: 'entries' }, ['cs-entries']],
    [{ type: 'asset', uid: 'a1' }, ['cs-asset-a1']],
    [{ type: 'assets' }, ['cs-assets']],
    [{ type: 'term', uid: 'x', taxonomyUid: 't' }, ['cs-taxonomies']],
    [{ type: 'content_type', uid: 'blog' }, ['cs-content-types']],
    [{ type: 'global_fields' }, ['cs-content-types']],
    [{ type: 'sync' }, []],
    [undefined, []],
  ])('names %j', (resource, expected) => expect(tags(resource, {})).toEqual(expected));
});

describe('getWebhookTags', () => {
  it.each([
    [{ module: 'entry', data: { entry: { uid: 'e1' }, content_type: { uid: 'blog' } } }, ['cs-entry-e1', 'cs-entries-blog', 'cs-entries']],
    [{ module: 'entry', data: { entry: { uid: 'e1' } } }, ['cs-entry-e1', 'cs-entries']],
    [{ module: 'asset', data: { asset: { uid: 'a1' } } }, ['cs-asset-a1', 'cs-assets']],
    [{ module: 'content_type', data: {} }, ['cs-content-types']],
    [{ module: 'term' }, ['cs-taxonomies', 'cs-entries']],
    [{ module: 'release' }, []],
    [undefined, []],
  ])('reads %j', (body, expected) => expect(getWebhookTags(body)).toEqual(expected));
});

describe('cacheTags plugin', () => {
  it('tags responses and pages that were not found', async () => {
    const addTags = jest.fn();
    const body = [{ entry: { uid: 'e1' } }, { error_message: 'not found' }, { error_message: 'bad' }];
    const status = [200, 404, 400];
    const fetch = async () => new Response(JSON.stringify(body.shift()), { status: status.shift() });
    const stack = contentstack.stack({ ...config, fetch, plugins: [cacheTags(addTags)] });

    await stack.contentType('blog').entry('e1').fetch();
    await expect(stack.contentType('blog').entry('e2').fetch()).rejects.toThrow('not found');
    await expect(stack.contentType('blog').entry('e3').fetch()).rejects.toThrow('bad');
    expect(addTags.mock.calls).toEqual([[['cs-entry-e1']], [['cs-entry-e2']]]);
  });
});

describe('cache', () => {
  const setup = (policy: Policy, options: any = {}) => {
    const items = new Map<string, any>();
    // Asynchronous, as Redis or the runtime cache of Vercel would be.
    const persistenceStore = {
      getItem: jest.fn(async (key: string) => items.get(key)),
      setItem: jest.fn(async (key: string, value: any, ..._rest: any[]) => void items.set(key, value)),
    };
    let count = 0;
    const fetch = jest.fn(async () => new Response(JSON.stringify({ entry: { uid: 'e1', count: ++count } })));
    const stack = contentstack.stack({ ...config, fetch, ...options, cacheOptions: { policy, persistenceStore, maxAge: 5, tags: options.tags } });

    return { stack, fetch, persistenceStore, load: () => stack.contentType('blog').entry('e1').fetch<any>() };
  };

  it('works with an asynchronous store, and gives it the tags', async () => {
    const { load, fetch, persistenceStore } = setup(Policy.CACHE_ELSE_NETWORK, { tags: getCacheTags });
    await load();
    await expect(load()).resolves.toMatchObject({ count: 1 });

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(persistenceStore.setItem.mock.calls[0].slice(2)).toEqual(['blog', 5, ['cs-entry-e1']]);
  });

  it('sends equal requests at the same time once, with a copy for each caller', async () => {
    const { load, fetch } = setup(Policy.CACHE_ELSE_NETWORK);
    const [first, second] = await Promise.all([load(), load()]);

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(first).toEqual(second);
    expect(first).not.toBe(second);
  });

  it('returns the cached copy at once and refreshes it', async () => {
    const { load, fetch } = setup(Policy.STALE_WHILE_REVALIDATE);
    await load();
    await expect(load()).resolves.toMatchObject({ count: 1 });
    await new Promise((done) => setTimeout(done, 10));
    fetch.mockRejectedValue(new Error('offline'));
    await expect(load()).resolves.toMatchObject({ count: 2 });
    await new Promise((done) => setTimeout(done, 10));
    await expect(load()).resolves.toMatchObject({ count: 2 });
  });

  it.each([{ preview_token: 'p' }, {}])('never caches preview content with %j', async (token) => {
    const { load, stack, fetch, persistenceStore } = setup(Policy.CACHE_ELSE_NETWORK, { live_preview: { enable: true, ...token, host: 'preview.test' } });
    stack.livePreviewQuery({ live_preview: 'hash', contentTypeUid: 'blog', entryUid: 'e1' });
    await load();
    await expect(load()).resolves.toMatchObject({ count: 2 });
    expect(persistenceStore.setItem).not.toHaveBeenCalled();

    fetch.mockResolvedValue(new Response('{}', { status: 404 }));
    await expect(load()).rejects.toMatchObject({ status: 404 });
  });

  it('never caches a sync', async () => {
    const { stack, fetch } = setup(Policy.CACHE_ELSE_NETWORK);
    await stack.sync({ syncToken: 's' });
    await stack.sync({ syncToken: 's' });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
