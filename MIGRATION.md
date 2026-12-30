# Migrate from version 5 to version 6

Version 6 replaces Axios with the `fetch` that browsers and Node already have. Most projects only need a version bump. Check each section below for something you use.

## What stays the same

- Creating a stack, and every method for entries, assets, content types, taxonomies, global fields and sync.
- The requests that reach the API: URLs, query strings and headers.
- The error that a failed API call rejects with: `error_code`, `error_message` and `status`.
- Plugins with `onRequest` and `onResponse`, cache policies and persistence stores, live preview, and `string.transform()`.
- Node 18 or later.

## Agents and proxies

`fetch` can't use `httpAgent`, `httpsAgent`, `proxy`, `adapter` or `paramsSerializer`. The SDK throws an error when one of them is set, so that traffic never silently skips a proxy.

Node reuses connections by default, so you can delete an agent that only turns on `keepAlive`. For a proxy, pass your own `fetch`:

```typescript
import { fetch, ProxyAgent } from 'undici';

const dispatcher = new ProxyAgent('http://proxy.example.com:8080');

const stack = contentstack.stack({
  apiKey: 'apiKey',
  deliveryToken: 'deliveryToken',
  environment: 'environment',
  fetch: (url, init) => fetch(url, { ...init, dispatcher }),
});
```

The same works for an agent with a custom DNS lookup or a limit on connections:

```typescript
import { Agent, fetch } from 'undici';

const dispatcher = new Agent({ connections: 50, connect: { lookup } });
```

The latest `undici` needs a recent Node version. Install `undici@6` on Node 18 or 20.

## Tests and monitoring

Tools that hook into Axios or into Node's `http` module no longer see the requests:

- `axios-mock-adapter` has no effect. Pass a fake `fetch` to `contentstack.stack()`, or use a tool that mocks `fetch`, such as `msw`.
- `nock` 13 doesn't catch the requests. Version 15 does.
- Monitoring that only watches Node's `http` module misses the requests. Turn on its support for `fetch` or `undici`.

## Next.js

Next.js adds its own cache to `fetch`, and it now sees the requests of the SDK. Next.js 14 caches them by default, so content can stay old after you publish it. Say what you want with `fetchOptions`:

```typescript
contentstack.stack({
  // ...
  fetchOptions: { next: { revalidate: 60, tags: ['content'] } },
  // or, to always load fresh content: fetchOptions: { cache: 'no-store' }
});
```

React shares equal requests of one page render, but only for requests that nothing can abort. Turn off the timeout of the SDK to use that. Next.js or your host still limits how long a page can take:

```typescript
contentstack.stack({
  // ...
  timeout: 0,
});
```

## Invalid filters throw

A query method with an invalid field UID or value used to log a message and leave the filter out. The query then returned entries that should not match. It now throws the same message as an error.

```typescript
query.equalTo('invalid@field', 'x'); // throws "Invalid key. Provide an alphanumeric key and try again."
```

If the value comes from a user or a URL, check it first or catch the error.

`search()` now accepts any text. It ignored text with spaces or punctuation before, and returned every entry.

## Several conditions on one field

Conditions on the same field are now combined. In version 5 the last one replaced the others.

```typescript
query.greaterThan('price', 10).lessThan('price', 50);
// Version 5: { price: { $lt: 50 } }
// Version 6: { price: { $gt: 10, $lt: 50 } }
```

If you set the same operator twice, the last one still wins. `equalTo` still replaces every other condition on the field.

## Reusing an entry object

Each `query()` call now starts its own query. In version 5, queries from the same `entry()` object shared their filters and paging.

```typescript
const entries = stack.contentType('blog').entry();
entries.query().equalTo('featured', true);
entries.query().find(); // Version 5 also filtered this one on "featured".
```

## Utils

`contentstack.Utils` added about 31 KB to every bundle, also for sites that never used it. Import the helpers where you need them:

```typescript
// Version 5
contentstack.Utils.jsonToHTML({ entry, paths: ['body'] });

// Version 6
import { jsonToHTML } from '@contentstack/delivery-sdk/utils';
jsonToHTML({ entry, paths: ['body'] });
```

## Retries

| | Version 5 | Version 6 |
|---|---|---|
| 401 responses | Retried | Not retried |
| Other errors when the rate limit has run out, such as 404 | Retried before 5.7 | Not retried |
| Delay | Fixed, except for server errors in 5.7 | Grows after each try, unless you set `retryDelay` |
| `Retry-After` header | Only used when the rate limit had run out | Always used for 429 and 503, up to a minute |
| `onRequest` and `onResponse` of plugins | Once per try | Once per call |
| `retryLimit` for 429 responses | One request less than the limit | The number of requests in total |

## Plugins

Plugins for version 5 work as they are, with two differences: they run once per call instead of once per try, and headers and errors have the changes described below. To act on every try, use the new `handleFetch` or `onRetry` hook. The README lists all hooks.

## Sync

`startDate` now reaches the API as `start_from`, the name in the API documentation. Versions before 5.7 sent `start_date`. If a sync with `startDate` returned everything before, it now returns only items published from that date on.

## Cache

Since 5.7, live preview and sync requests don't use the cache. Before, a preview could show an old draft, and a repeated sync token returned the old result.

## Answers that are not JSON

A successful answer that is not JSON, such as the sign-in page of a proxy, now rejects with the code `INVALID_RESPONSE`. It passed for content before.

## Code that uses the client directly

`stack.getClient()` returns a small client with `get()`, `request()`, `defaults` and `interceptors`, which work as in Axios. Other Axios methods are gone.

In interceptors, `retryCondition` and `onError`, check errors with `error instanceof HttpError` instead of `axios.isAxiosError(error)`. These properties are the same: `error.config`, `error.code`, `error.response.status`, `error.response.data` and `error.response.headers`. Header names are lowercase, and headers are plain objects without methods such as `get()`.

Timeouts always have the error code `'TIMEOUT'`. Version 5 used `408` or `'ECONNABORTED'`. When there was no response, `error_message` now gives the reason instead of a general text.

## TypeScript

With `moduleResolution` set to `node16` or `nodenext`, most SDK types silently became `any` in version 5. They now resolve, so the compiler can report mistakes that it missed before.

`limit()`, `skip()`, `includeCount()`, `param()` and similar methods return the type they are called on, instead of `Query`. Call `query()` before you filter: `entry().query().limit(5).where(...)`. The form without `query()` compiled before, and failed when it ran.

`StackConfig` no longer accepts Axios options, and the SDK no longer installs the Axios types.

## Removed because they had no effect

- `stack.setPort()` and `stack.setDebug()`. Set `port` and `debug` when you create the stack.
- `ErrorMessages.SLACK_MESSAGE_FAILED`, `ErrorMessages.SLACK_FAILURE_DETAILS_FAILED` and `ErrorCode.SLACK_ERROR`.
- The `dist/legacy` files.
