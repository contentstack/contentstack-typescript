[![Contentstack](https://www.contentstack.com/docs/static/images/contentstack.png)](https://www.contentstack.com/)
## Typescript Content Delivery SDK for Contentstack

Contentstack is a headless CMS with an API-first approach. It is a CMS that developers can use to build powerful cross-platform applications in their favorite languages. Build your application frontend, and Contentstack will take care of the rest. [Read More](https://www.contentstack.com/).

Contentstack provides Typescript SDK to build application on top of Typescript. Given below is the detailed guide and helpful resources to get started with our Typescript SDK.

The Typescript SDK can also be used to create Node.js and React native applications.

### Prerequisite

You need Node.js version 18 or later installed to use the Contentstack TypeScript SDK.

### Setup and Installation

Node.js uses the Typescript SDK to create apps. To use the Typescript SDK, install it via npm:

```bash
npm i @contentstack/delivery-sdk
```

To import the SDK in your project, use the following command:

```typescript
import contentstack from '@contentstack/delivery-sdk'
```

To initialize the SDK, you will need to specify the API Key, Delivery Token, and Environment Name of your stack.

```typescript
    import contentstack from '@contentstack/delivery-sdk'
    const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
```

### Key Concepts for using Contentstack

#### Stack

A stack is like a container that holds the content of your app. Learn more about [Stacks](https://www.contentstack.com/docs/guide/stack).

#### Content Type

Content type lets you define the structure or blueprint of a page or a section of your digital property. It is a form-like page that gives Content Managers an interface to input and upload content. [Read more](https://www.contentstack.com/docs/guide/content-types).

#### Entry

An entry is the actual piece of content created using one of the defined content types. Learn more about [Entries](https://www.contentstack.com/docs/guide/content-management#working-with-entries).

#### Asset

Assets refer to all the media files (images, videos, PDFs, audio files, and so on) uploaded to Contentstack. These files can be used in multiple entries. Read more about [Assets](https://www.contentstack.com/docs/guide/content-management#working-with-assets).

#### Environment

A publishing environment corresponds to one or more deployment servers or a content delivery destination where the entries need to be published. Learn how to work with [Environments](https://www.contentstack.com/docs/guide/environments).

### Contentstack Typescript SDK

#### Initializing your SDK

You will need to specify the API key, Delivery Token, and Environment Name of your stack to initialize the SDK:

```typescript
    const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
```

Once you have initialized the SDK, you can start getting content in your app.

#### Region and Host Configuration

The SDK supports region and custom host configuration to connect to different Contentstack data centers or custom endpoints.

**Region Support**

You can specify a region to connect to the appropriate Contentstack data center. Available regions are:
- `US` (default) - Uses `cdn.contentstack.io`
- `EU` - Uses `eu-cdn.contentstack.com`
- `AU` - Uses `au-cdn.contentstack.com`
- `AZURE_NA` - Uses `azure-na-cdn.contentstack.com`
- `AZURE_EU` - Uses `azure-eu-cdn.contentstack.com`
- `GCP_NA` - Uses `gcp-na-cdn.contentstack.com`
- `GCP_EU` - Uses `gcp-eu-cdn.contentstack.com`

```typescript
import contentstack, { Region } from '@contentstack/delivery-sdk'

// Using region enum
const stack = contentstack.stack({
  apiKey: "apiKey",
  deliveryToken: "deliveryToken",
  environment: "environment",
  region: Region.EU
});

// Using region string
const stack = contentstack.stack({
  apiKey: "apiKey",
  deliveryToken: "deliveryToken",
  environment: "environment",
  region: "eu"
});
```

**Custom Host Support**

You can specify a custom host to connect to a custom endpoint. If a custom host is provided, it takes priority over the region-based host.

```typescript
const stack = contentstack.stack({
  apiKey: "apiKey",
  deliveryToken: "deliveryToken",
  environment: "environment",
  host: "custom-cdn.example.com"
});

// Custom host with region (host takes priority)
const stack = contentstack.stack({
  apiKey: "apiKey",
  deliveryToken: "deliveryToken",
  environment: "environment",
  region: Region.EU,
  host: "custom-cdn.example.com"
});
```

#### Querying content from your stack

To get a single entry, you need to specify the content type as well as the ID of the entry.

```typescript
import { BaseEntry } from '@contentstack/delivery-sdk'
interface BlogPostEntry extends BaseEntry {
  // custom entry types
}
const result = await stack
                      .contentType(contentType_uid)
                      .entry(entry_uid)
                      .fetch<BlogPostEntry>();
```

To retrieve multiple entries of a content type, you need to specify the content type uid. You can also specify search parameters to filter results.

```typescript
import { BaseEntry } from '@contentstack/delivery-sdk'
interface BlogPostEntry extends BaseEntry {
  // custom entry types
}
const result = await stack.contentType("contentType1Uid").entry()
                    .query()
                    .find<BlogPostEntry>()
```

### Advanced Queries

You can query for content types, entries, assets and more using our Typescript API Reference.

[Typescript API Reference Doc](https://www.contentstack.com/docs/developers/sdks/content-delivery-sdk/typescript/reference#contentstack)

### Working with Images

We have introduced Image Delivery APIs that let you retrieve images and then manipulate and optimize them for your digital properties. It lets you perform a host of other actions such as crop, trim, resize, rotate, overlay, and so on. 

For example, if you want to crop an image (with width as 300 and height as 400), you simply need to append query parameters at the end of the image URL, such as,  https://images.contentstack.io/owl.jpg?crop=300,400. There are several more parameters that you can use for your images.

[Read Image Delivery API documentation](https://www.contentstack.com/docs/developers/apis/image-delivery-api/).

Following are Image Delivery API examples.

```typescript
import { ImageTransform } from '@contentstack/delivery-sdk';

const url = 'https://images.contentstack.io/owl.jpg';
const transformObj = new ImageTransform().bgColor('cccccc');
const transformURL = url.transform(transformObj);
```


### Pagination

Use `paginate()` to set the first page, then `next()` and `previous()` to move between pages. The default page size is 10.

```typescript
const query = stack.contentType("contentTypeUid").entry().query();
const pagedResult = await query
                            .paginate()
                            .find<BlogPostEntry>(); 
// OR
const pagedResult = await query
                            .paginate({ skip: 20, limit: 20 })
                            .find<BlogPostEntry>();

const nextResult = await query.next().find<BlogPostEntry>();

```

### Caching

To use cache policies (`CACHE_THEN_NETWORK`, `CACHE_ELSE_NETWORK`, `NETWORK_ELSE_CACHE`), you must provide a persistence store via `cacheOptions.persistenceStore`. Install the optional persistence plugin and pass a `PersistenceStore` instance:

```bash
npm install @contentstack/persistence-plugin
```

```typescript
import contentstack, { Policy } from '@contentstack/delivery-sdk';
import { PersistenceStore } from '@contentstack/persistence-plugin';

const stack = contentstack.stack({
  apiKey: 'your-api-key',
  deliveryToken: 'your-delivery-token',
  environment: 'your-environment',
  cacheOptions: {
    policy: Policy.CACHE_THEN_NETWORK,
    persistenceStore: new PersistenceStore({ storeType: 'localStorage', maxAge: 86400000 }),
  },
});
```

See [@contentstack/persistence-plugin](https://www.npmjs.com/package/@contentstack/persistence-plugin) for options (`storeType`, `maxAge`, custom storage).

| Policy | What it does |
| --- | --- |
| `CACHE_ELSE_NETWORK`, `CACHE_THEN_NETWORK` | Returns the cached copy if there is one. Otherwise calls the API and caches the result. |
| `STALE_WHILE_REVALIDATE` | Returns the cached copy at once, and refreshes it in the background for the next call. |
| `NETWORK_ELSE_CACHE` | Calls the API first. Returns the cached copy on network errors, 429 and 5xx responses. |
| `IGNORE_CACHE` | Never reads or writes the cache. |

Live preview and sync requests always go to the API.

A store is any object with `getItem` and `setItem`, and both can be asynchronous. This one uses the runtime cache of Vercel, which all functions in a region share:

```typescript
import { getCache } from '@vercel/functions';
import { getCacheTags } from '@contentstack/delivery-sdk/cache-tags';

const cacheOptions = {
  policy: Policy.CACHE_ELSE_NETWORK,
  maxAge: 3600000, // milliseconds
  tags: getCacheTags,
  persistenceStore: {
    getItem: (key) => getCache().get(key),
    setItem: (key, value, _contentTypeUid, maxAge, tags) => getCache().set(key, value, { ttl: maxAge / 1000, tags }),
  },
};
```

### Clear only the pages that changed

With cache tags, publishing an entry clears just the pages that use it. The `cacheTags` plugin names the entries, references and assets in each response, and passes the tags to your host. It has its own import, so it adds nothing to other projects.

| Host | Plugin |
| --- | --- |
| Next.js 16 with Cache Components, inside a `'use cache'` function | `cacheTags((tags) => cacheTag(...tags))`, with `cacheTag` from `next/cache` |
| Vercel Functions, with any framework | `cacheTags(addCacheTag)`, with `addCacheTag` from `@vercel/functions` |
| Contentstack Launch and others with a `Cache-Tag` header | `cacheTags((tags) => tags.forEach((tag) => pageTags.add(tag)))`, and send `pageTags` in the header |

```typescript
import { cacheTag } from 'next/cache';
import { cacheTags } from '@contentstack/delivery-sdk/cache-tags';

const stack = contentstack.stack({
  apiKey: 'your-api-key',
  deliveryToken: 'your-delivery-token',
  environment: 'your-environment',
  plugins: [cacheTags((tags) => cacheTag(...tags))],
});

export async function getBlog(uid: string) {
  'use cache';
  return stack.contentType('blog').entry(uid).includeReference('author').fetch();
}
```

Then clear the tags in the route that receives your Contentstack webhook. Check that the request comes from your webhook first, for example with a secret header.

```typescript
import { revalidateTag } from 'next/cache';
import { getWebhookTags } from '@contentstack/delivery-sdk/cache-tags';

export async function POST(request: Request) {
  if (request.headers.get('x-webhook-secret') !== process.env.WEBHOOK_SECRET) return new Response(null, { status: 401 });
  for (const tag of getWebhookTags(await request.json())) revalidateTag(tag, { expire: 0 });
  return new Response();
}
```

- Lists are cleared when any entry of their content type is published, since a new entry can join them.
- A query that filters on a field of another entry, such as `whereIn`, is not cleared when that other entry changes. Add a tag for it yourself.
- Next.js 15 and older can't tag a response after loading it. Use one tag for all content there: `fetchOptions: { next: { tags: ['contentstack'] } }`.

### Plugins

A plugin can take part in every step of a call. All hooks are optional, and all except `setup` can be asynchronous.

| Hook | When it runs | What it can do |
| --- | --- | --- |
| `setup(stack)` | Once, when the plugin is added | Read or extend the stack |
| `onRequest(request)` | Once per call | Return a changed request |
| `handleRequest(request, next)` | Around the whole call, with the cache and retries | Answer by itself with `{ data }`, measure, or call `next` again |
| `handleFetch(url, init, next)` | Around each request on the network | Use a proxy, sign or log requests |
| `onRetry({ error, request, attempt, delay })` | Before each new try | Return another delay, or `false` to stop |
| `onResponse(request, response, data)` | After a successful call | Return a changed response |
| `onError(error, request)` | After a failed call, or when a hook threw | Answer with `{ data }`, or throw another error |

`request.resource` says what the call asks for, such as `{ type: 'entry', uid, contentTypeUid }`.

```typescript
import contentstack, { ContentstackPlugin } from '@contentstack/delivery-sdk';

const timing: ContentstackPlugin = {
  name: 'timing',
  async handleRequest(request, next) {
    const start = performance.now();
    try {
      return await next(request);
    } finally {
      console.log(request.resource?.type, performance.now() - start);
    }
  },
};

const stack = contentstack.stack({
  apiKey: 'your-api-key',
  deliveryToken: 'your-delivery-token',
  environment: 'your-environment',
  plugins: [timing],
});

stack.use(anotherPlugin); // or add one later
```

Find more in [examples/custom-plugin.ts](https://github.com/contentstack/contentstack-typescript/blob/main/examples/custom-plugin.ts).

### Errors, retries and timeouts

A failed request rejects with an error that has `status`, `error_code` and `error_message`.

```typescript
try {
  await stack.contentType('blog').entry('entry_uid').fetch();
} catch (error: any) {
  console.error(error.status, error.error_code, error.error_message);
}
```

The SDK retries network errors, 429 responses, and the server errors 500, 502, 503 and 504, with a growing delay. It sends at most 5 requests for one call, or 3 for a server error. For 429 and 503 responses it waits as long as the API asks, up to a minute. Use these options to change that, or `retryOnError: false` to turn retries off:

```typescript
const stack = contentstack.stack({
  apiKey: 'your-api-key',
  deliveryToken: 'your-delivery-token',
  environment: 'your-environment',
  timeout: 10000, // milliseconds, default 30000
  retryLimit: 3, // requests in total, the first one included
  retryDelay: 500, // milliseconds
  retryCondition: (error) => error.response?.status === 408, // retried as well
});
```

The errors that `retryCondition` and plugins get have the settings of the request in `error.config`, with the API key and tokens masked.

### Live preview on a server

Live preview settings are stored on the stack instance. On a server, create one stack for each request that uses live preview, so that visitors never share preview content. This is cheap: a stack only holds settings, and stacks share their network connections.

### Development

When contributing or running tests from the repository, run `npm run build` before running tests. The published package includes a pre-built `dist/` directory.

### Helpful Links

- [Contentstack Website](https://www.contentstack.com)
- [Official Documentation](https://contentstack.com/docs)
- [Content Delivery API Docs](https://contentstack.com/docs/apis/content-delivery-api/)

### The MIT License (MIT)

Copyright © 2012-2026 [Contentstack](https://www.contentstack.com). All Rights Reserved

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
