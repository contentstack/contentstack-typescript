import { createServer, IncomingHttpHeaders, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { inspect } from 'node:util';
import * as contentstack from '../../src/stack';

const SECRETS = ['secret-api-key', 'secret-delivery-token', 'secret-preview-token'];

/** Everything a logger could find. */
function expectNoSecrets(value: any): void {
  const text = inspect(value, { depth: 12, maxStringLength: null, maxArrayLength: null });
  for (const secret of SECRETS) {
    expect(text).not.toContain(secret);
    expect(JSON.stringify(value) ?? '').not.toContain(secret);
  }
}

describe('Credentials in errors', () => {
  let server: Server;
  let requests: IncomingHttpHeaders[];
  let statuses: number[];

  const createStack = (options: any = {}): any =>
    contentstack.stack({
      apiKey: SECRETS[0],
      deliveryToken: SECRETS[1],
      environment: 'env',
      endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v3`,
      live_preview: { enable: false, preview_token: SECRETS[2] },
      retryDelay: 1,
      ...options,
    });
  const fetchEntry = (stack: any) => stack.contentType('page').entry('entry').fetch();

  beforeAll((done) => {
    server = createServer((request, response) => {
      requests.push(request.headers);
      const status = statuses.shift() ?? 200;
      if (status === 0) return void request.socket.destroy();
      response.writeHead(status, { 'content-type': 'application/json', connection: 'close' });
      response.end(JSON.stringify(status === 200 ? { entry: { uid: 'entry' } } : { error_message: 'Failed', error_code: 1 }));
    }).listen(0, '127.0.0.1', done);
  });

  afterAll((done) => {
    server.close(done);
  });

  beforeEach(() => {
    requests = [];
    statuses = [];
  });

  it.each([404, 422, 500, 429, 401, 0])('should not be in what a failed call rejects with (%s)', async (status) => {
    statuses = Array(10).fill(status);
    const error = await fetchEntry(createStack()).catch((failure: any) => failure);

    expect(error).toBeInstanceOf(Error);
    expectNoSecrets(error);
  });

  it.each([404, 500, 0])('should not reach retryCondition, onError or an own interceptor (%s)', async (status) => {
    const seen: any[] = [];
    statuses = Array(10).fill(status);
    const stack = createStack({
      retryCondition: (error: any) => void seen.push(error),
      onError: (error: any) => {
        seen.push(error);
        throw error;
      },
    });
    stack.getClient().interceptors.response.use(undefined, (error: any) => {
      seen.push(error);
      throw error;
    });

    await expect(fetchEntry(stack)).rejects.toBeDefined();
    await expect(stack.getClient().get('/direct').catch((error: any) => (seen.push(error), 'failed'))).resolves.toBe('failed');

    expect(seen.length).toBeGreaterThan(3);
    seen.forEach(expectNoSecrets);
    expect(seen[0].config.headers).toMatchObject({ api_key: '[REDACTED]', access_token: '[REDACTED]' });
    expect(seen[0].config.url).toContain('/content_types/page/entries/entry');
  });

  it('should not reach the onError hook of a plugin', async () => {
    const seen: any[] = [];
    statuses = [404];
    await fetchEntry(createStack({ plugins: [{ onError: (...args: any[]) => void seen.push(args) }] })).catch(() => undefined);

    expect(seen).toHaveLength(1);
    expectNoSecrets(seen);
  });

  it('should still be sent with each retry', async () => {
    statuses = [500, 0, 429, 200];
    await expect(fetchEntry(createStack({ retryLimit: 6, retryCondition: () => false }))).resolves.toEqual({ uid: 'entry' });

    expect(requests).toHaveLength(4);
    for (const headers of requests) expect(headers).toMatchObject({ api_key: SECRETS[0], access_token: SECRETS[1] });
  });

  it('should be sent when an interceptor repeats the request of an error', async () => {
    statuses = [404, 200];
    const stack = createStack();
    stack.getClient().interceptors.response.use(undefined, (error: any) => stack.getClient().request(error.config));

    await expect(fetchEntry(stack)).resolves.toEqual({ uid: 'entry' });
    expect(requests[1]).toMatchObject({ api_key: SECRETS[0], access_token: SECRETS[1] });
  });

  it('should not be in debug logs', async () => {
    const logs: any[] = [];
    statuses = [404];
    await fetchEntry(createStack({ debug: true, logHandler: (...args: any[]) => logs.push(args) })).catch(() => undefined);

    expect(logs.length).toBeGreaterThan(1);
    expectNoSecrets(logs);
  });
});
