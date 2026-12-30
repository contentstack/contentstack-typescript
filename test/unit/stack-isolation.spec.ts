import { createServer, IncomingHttpHeaders, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { parse } from 'node:querystring';
import * as contentstack from '../../src/stack';
import { getBackoffDelay } from '../../src/common/utils';

describe('Stacks made from one config object', () => {
  let server: Server;
  let requests: IncomingHttpHeaders[];
  let answer: { status: number; headers?: Record<string, string> };

  const createConfig = (): any => ({
    apiKey: 'key',
    deliveryToken: 'token',
    environment: 'env',
    endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v3`,
    retryDelay: 1,
  });

  beforeAll((done) => {
    server = createServer((request, response) => {
      requests.push(request.headers);
      response.writeHead(answer.status, { 'content-type': 'application/json', connection: 'close', ...answer.headers });
      response.end(JSON.stringify({ entry: { uid: 'entry' } }));
    }).listen(0, '127.0.0.1', done);
  });

  afterAll((done) => {
    server.close(done);
  });

  beforeEach(() => {
    requests = [];
    answer = { status: 200 };
  });

  it('should keep the preview of one stack out of the others', async () => {
    const config = { ...createConfig(), live_preview: { enable: true, preview_token: 'preview', host: 'preview.example.com' } };
    contentstack.stack(config).livePreviewQuery({ live_preview: 'hash', contentTypeUid: 'page', entryUid: 'entry' } as any);
    const other = contentstack.stack(config);

    await other.contentType('page').entry('entry').fetch();

    expect(config.live_preview).toEqual({ enable: true, preview_token: 'preview', host: 'preview.example.com' });
    expect(requests).toHaveLength(1);
    expect(requests[0].live_preview).toBeFalsy();
  });

  it('should not change the config, headers or params of the caller', () => {
    const config = { ...createConfig(), headers: { 'x-own': '1' }, params: { own: '1' } };
    const copy = JSON.parse(JSON.stringify(config));

    contentstack.stack(config).setLocale('nl-nl');

    expect(config).toEqual(copy);
  });

  it('should use the region of a config that was used for another region before', () => {
    const config = createConfig();
    contentstack.stack(config);

    expect(contentstack.stack({ ...config, region: 'eu' }).config.host).toBe('eu-cdn.contentstack.com');
  });

  it('should accept a parsed query string, which has no object prototype', () => {
    const stack = contentstack.stack(createConfig());

    stack.livePreviewQuery(parse('release_id=release') as any);
    expect(stack.getClient().defaults.headers.release_id).toBe('release');

    stack.livePreviewQuery(parse('') as any);
    expect(stack.getClient().defaults.headers.release_id).toBeUndefined();
  });

  it('should not retry a 404 when the rate limit is used up', async () => {
    answer = { status: 404, headers: { 'x-ratelimit-remaining': '0', 'retry-after': '0' } };

    await expect(contentstack.stack(createConfig()).contentType('page').entry('gone').fetch()).rejects.toMatchObject({ status: 404 });
    expect(requests).toHaveLength(1);
  });

  it('should still retry a 429', async () => {
    answer = { status: 429, headers: { 'x-ratelimit-remaining': '0', 'retry-after': '0' } };

    await expect(
      contentstack.stack({ ...createConfig(), retryLimit: 3 }).contentType('page').entry('entry').fetch()
    ).rejects.toMatchObject({ status: 429 });
    expect(requests.length).toBeGreaterThan(1);
  });

  it('should retry when the connection is cut halfway a response', async () => {
    const answers = [
      (response: any) => {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.write('{"entr');
        setTimeout(() => response.destroy(), 5);
      },
      (response: any) => response.writeHead(200, { connection: 'close' }).end(JSON.stringify({ entry: { uid: 'entry' } })),
    ];
    const flaky = createServer((_request, response) => answers.shift()!(response));
    await new Promise<void>((resolve) => flaky.listen(0, '127.0.0.1', resolve));
    const endpoint = `http://127.0.0.1:${(flaky.address() as AddressInfo).port}/v3`;

    const result = await contentstack
      .stack({ ...createConfig(), endpoint })
      .contentType('page')
      .entry('entry')
      .fetch()
      .catch((error: any) => error);
    await new Promise((resolve) => {
      flaky.close(resolve);
      flaky.closeAllConnections();
    });

    expect(result).toEqual({ uid: 'entry' });
  });

  it('should limit the delay between retries', () => {
    expect(getBackoffDelay(20)).toBeLessThanOrEqual(30100);
  });

  it('should accept letters of every language in a regex, but no control characters', () => {
    const query = contentstack.stack(createConfig()).contentType('page').entry().query();

    expect(query.regex('title', '^Café 東京').getQuery()).toEqual({ title: { $regex: '^Café 東京' } });
    expect(() => query.regex('title', 'a\nb')).toThrow();
  });
});
