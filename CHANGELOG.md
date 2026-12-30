### Version: 6.0.0-beta.0
#### Date: Dec-30-2026
See MIGRATION.md for every change that can need work.

Breaking: Requests use native `fetch`. `axios` and `@contentstack/core` are gone, with the options `httpAgent`, `httpsAgent`, `proxy`, `adapter` and `paramsSerializer`.
Breaking: Invalid field UIDs and values in queries throw an error, instead of a console message and a query without the filter.
Breaking: Several operators on one field are combined into a range, instead of the last one replacing the others.
Breaking: `contentstack.Utils` moved to `@contentstack/delivery-sdk/utils`.
Breaking: 401 responses are not retried. Plugins run once per call, not once per try.
Breaking: Remove `setPort()`, `setDebug()`, the Slack error messages and the unreachable `dist/legacy` build.
New: The options `fetch` and `fetchOptions`, for proxies and for the cache settings of Next.js.
New: Plugins can take part in every step of a call, with the hooks `setup`, `handleRequest`, `handleFetch`, `onRetry` and `onError`. All hooks are optional, and `stack.use()` adds a plugin later.
New: `@contentstack/delivery-sdk/cache-tags` names the entries and assets in a response, so that Vercel, Next.js and Contentstack Launch can clear only the pages that changed.
New: Persistence stores can be asynchronous and receive cache tags. The policy `STALE_WHILE_REVALIDATE` returns the cached copy and refreshes it in the background. Equal requests at the same time are sent once when a cache policy is on.
New: Methods for the rest of the Content Delivery API: `includeAll()`, `includePublishDetails()`, `includeTaxonomyTerms()`, `includeRules()`, `showErrors()`, `count()`, nested embedded items, `only()` and `except()` for references, `includeGlobalFieldSchema()` for global fields, `includeBranch()` for content types, locales for taxonomies and terms, and locale, fallback and variants for entries by taxonomy.
New: Export the classes `APIError` and `HttpError`, and the types of the HTTP client.
Breaking: `search()` accepts any text, with spaces and punctuation. A successful answer that is not JSON, such as the page of a proxy, rejects instead of passing for content.
Breaking: TypeScript: `limit()`, `skip()`, `includeCount()` and similar methods return the type they are called on. They claimed to return a `Query`, so `entry().limit(5).where(...)` compiled and then failed.
Fix: Queries made from the same entry object no longer share filters and paging.
Fix: TypeScript projects with `moduleResolution` set to `node16` or `nodenext` get the real types. They silently became `any` before, so the compiler can now report mistakes that it missed.
Enhancement: The SDK takes 9 KB gzipped in a browser bundle, down from 76 KB in 5.6.2, and loads in about 2 ms in Node, down from about 60 ms. Each entry point is one file.

### Version: 5.7.0
#### Date: Dec-30-2026
Fix: Caching
- A failed request now rejects instead of never settling and raising an unhandled rejection.
- `NETWORK_ELSE_CACHE` now serves the cached copy on network errors, 429 and 5xx responses. Other 4xx responses still reject.
- Cache keys now include the URL, query parameters, branch, variants and preview headers, so different requests no longer share an entry. Items cached by earlier versions are not reused.
- An error in the persistence store no longer fails the request.
- Live preview and sync requests skip the cache, which could return an old draft or an old sync result.

Fix: `sync()` sends `startDate` as `start_from`, the documented name.
Fix: `stack()` works on a copy of the config, so a live preview, locale or region set on one stack no longer reaches other stacks made from the same config object.
Fix: `livePreviewQuery()` accepts parsed query strings, which have no object prototype.
Fix: Errors such as 404 are no longer retried when the rate limit happens to be used up.
Fix: `regex()` accepts letters of every language.
Fix: Requests are retried when the connection is cut halfway a response.

Fix: Reuse connections in Node when the SDK is loaded as an ES module, and across stack instances. Requires Node 20.16+ or 22.3+; `httpAgent` and `httpsAgent` settings are kept.
Fix: Errors no longer carry the API key and tokens. They are masked in the request settings that `retryCondition`, `onError` and response interceptors get, and in debug logs. Retries work as before.
Fix: Debug logs mask the API key and tokens, and `debug: true` works without a `logHandler`.
Fix: Escape UIDs in request URLs. The UIDs `.` and `..` now throw an error.
Fix: `next()` and `previous()` keep the page size when `skip` is 0.
Fix: `equalTo()` and `notEqualTo()` accept booleans, as their types already allowed.
Fix: `find(true)` keeps arrays as arrays in the query.
Fix: Async plugins run in order when more than one is configured.
Fix: `ImageTransform` can be imported as a class again.
Fix: Send the real SDK version in the `X-User-Agent` header.
Fix: Require `axios` `^1.23.0`, which resolves security advisories and a keep-alive socket leak.
Fix: `stack.taxonomy().where(...).find()` returns the matching entries again. Since taxonomy publishing was added, it ignored the query and listed taxonomies.
Fix: Errors thrown by plugins reach the caller instead of being replaced by a `retryCount` error.
Fix: After the last retry of a 401 or 429 response, the error keeps its status, code and message.
Fix: `transform()` works on image URLs that already have a query string.
Enhancement: 500, 502, 503 and 504 responses are retried twice by default, with a growing delay. `retryLimit`, `retryDelay` and `retryOnError` still apply.
Enhancement: Recursive sync no longer copies all earlier items for every page.
Chore: Remove the `humps` dependency, unused development dependencies and scripts, and redundant unit tests.

### Version: 5.6.2
#### Date: Oct-26-2026
Fix: Resolve a security vulnerability in the transitive `qs` dependency (via `@contentstack/core`) by adding an `overrides` entry pinning `qs` to `6.16.1`.

### Version: 5.6.1
#### Date: Oct-06-2026
Fix: Resolve security vulnerabilities in dependencies — bump `@contentstack/core` to `^1.5.3` and the `follow-redirects` override to `^1.16.1`.
Chore: Update TypeScript to `~5.9.3`.

### Version: 5.6.0
#### Date: Aug-10-2026
Fix: Transient network-layer errors (ENOTFOUND, ENETUNREACH, ECONNRESET, ECONNREFUSED, EAI_AGAIN, ETIMEDOUT, EHOSTUNREACH, ENETDOWN) are now retried automatically using the SDK's configured retry policy instead of failing immediately.
Enhancement: User-supplied `retryCondition` is composed with the default network-error retry logic — both are honoured without either replacing the other. If `retryCondition` throws, the SDK logs a warning via `logHandler` and falls back to default retry behaviour.

### Version: 5.5.2
#### Date: Aug-05-2026
Fix: Bump `@contentstack/core` to `^1.5.1`:
- Resolve `MODULE_NOT_FOUND` / "expression is too dynamic" build failures in bundlers (Next.js/Turbopack, webpack) caused by a dynamic `require()` in the keep-alive agent setup — now uses statically analyzable `require('http')`/`require('https')`
- Guard keep-alive agent creation for native ESM (where `require` is undefined) to avoid a `ReferenceError`
- Add package `browser` field so `http`/`https` resolve cleanly in browser bundles

### Version: 5.5.1
#### Date: Aug-03-2026
Fix: Bump `@contentstack/core` to `^1.5.0`:
- Retry of transient network-level errors (`ECONNABORTED`, `ETIMEDOUT`, `ECONNRESET`, `EPIPE`, `EAI_AGAIN`) by default when there is no HTTP response
- Distinct classification of request timeouts instead of a generic `UNKNOWN_ERROR`
- Default `httpAgent`/`httpsAgent` keep-alive connection agents in Node environments

### Version: 5.5.0
#### Date: Jul-27-2026
Enhancement: Entry variants support an optional branch name as the second argument to `variants()` on `Entry` and `Entries`. When provided, the branch is sent as the `branch` request header together with `x-cs-variant-uid`. Existing `variants(uid)` and `variants(uids)` calls remain backward compatible. Added unit and API tests for variant + branch requests.

### Version: 5.4.0
#### Date: Jul-16-2026
Enhancement: Removed `locale?` parameter from `Taxonomy.fetch()` and `Term.fetch()` — locale is now set via the chainable `.param('locale', value)` API, consistent with other query modifiers.
- `.param('locale', 'fr-fr').fetch()` is the correct pattern for localized taxonomy/term fetches
- Updated all tests and the `taxonomy-demo.mjs` script to use the new pattern
- No breaking change for calls that did not pass locale to `fetch()`

### Version: 5.3.0
#### Date: Jul-16-2026
Feature: Added Taxonomy Publishing support to the Content Delivery SDK via `stack.taxonomy()`.
- Fetch all published taxonomies: `stack.taxonomy().find()`
- Fetch a single published taxonomy by UID: `stack.taxonomy(uid).fetch(locale?)`
- Fetch all terms for a taxonomy: `stack.taxonomy(uid).term().find()`
- Fetch a single term by UID: `stack.taxonomy(uid).term(uid).fetch(locale?)`
- Fetch all localized versions of a term: `stack.taxonomy(uid).term(uid).locales()`
- Fetch ancestors of a term: `stack.taxonomy(uid).term(uid).ancestors()`
- Fetch descendants of a term: `stack.taxonomy(uid).term(uid).descendants()`
- Locale support on term queries via chainable `locale()` and `includeFallback()` methods on `TermQuery`

Note: Taxonomy Publishing requires the `taxonomy_publish`.

### Version: 5.2.2
#### Date: June-29-2026
Fix: Upgrade dependencies

### Version: 5.2.1
#### Date: May-25-2026
Fix: Upgrade dependencies

### Version: 5.2.0
#### Date: Apr-09-2026
Enhancement: `ContentTypeQuery` extends `BaseQuery` so `stack.contentType()` supports `paginate`, `skip`, `limit`, and related query helpers without mutating `_queryParams`; `includeGlobalFieldSchema()` and `find()` stay backward compatible. Expanded unit tests for `ContentTypeQuery`.

### Version: 5.1.2
#### Date: Mar-16-2026
Fix: Added security issues

### Version: 5.1.1
#### Date: Mar-09-2026
Fix: Added support of special symbols in regex method with safe pattern.

### Version: 5.1.0
#### Date: Mar-02-2026
Fix: Added support of asset fields in assets & entries class.

### Version: 5.0.1
#### Date: feb-23-2026
Fix: Added support of special symbols in regex method with safe pattern.

### Version: 5.0.0
#### Date: Feb-16-2026
Breaking: Cache persistence is now a separate plugin. When using a cache policy other than `IGNORE_CACHE`, you must pass `cacheOptions.persistenceStore`. Install `@contentstack/persistence-plugin` and use `new PersistenceStore({ ... })` as the store. The SDK no longer bundles persistence code or accepts `storeType` in `cacheOptions`.
Enhancement: SDK defines only the `PersistenceStore` interface (getItem/setItem); full implementation lives in the plugin for a lighter core package.
Fix: Sync API returns non-Axios response causing undefined data and recursive sync failure

### Version: 4.11.2
#### Date: feb-11-2026
Fix: JS core & axios version bump


### Version: 4.11.2
#### Date: feb-11-2026
Fix: JS core & axios version bump

### Version: 4.11.1
#### Date: Feb-09-2026
Fix: Fix security issues

### Version: 4.11.0
#### Date: Jan-19-2026
Enhancement: Integrated getContentstackEndpoint method of Utils SDK for endpoint selection

### Version: 4.10.5
#### Date: Jan-05-2026
Fix: update esm export path to include .js extension (upgrade contentstack-js-core dependency)

### Version: 4.10.5
#### Date: Jan-05-2026
Fix: Fix security issues

### Version: 4.10.4
#### Date: Dec-08-2025
Feat: Improved error messages

### Version: 4.10.3
#### Date: Nov-12-2025
fix: reverts the endpoints helper method integration

### Version: 4.10.2
#### Date: Dec-15-2025
Build: bump @contentstack/core version to ^1.3.4

### Version: 4.10.3
#### Date: Nov-13-2025
Fix: reverts the endpoints helper method integration

### Version: 4.10.2
#### Date: Nov-12-2025
Enhancement: Added logHandler interceptors for request and response logging
Enhancement: Upgraded @contentstack/utils dependency to version 1.6.2
Refactor: Replaced region handling logic to use getContentstackEndpoint from @contentstack/utils

### Version: 4.10.1
#### Date: Oct-27-2025
Fix: Upgrade dependecies

### Version: 4.10.0
#### Date: Sep-22-2025
Fix: Enhance retry logic to use configured retryDelay
Enhancement: Caching logic to use combination of content type uid and entry uid

### Version: 4.9.0
#### Date: Aug-25-2025
Fix: Fixed Timeout parameter which is being ignored & Removed custom error object

### Version: 4.8.1
#### Date: Aug-18-2025
Enh: Dependency update for core package

### Version: 4.8.0
#### Date: June-30-2025
Enh: Added AWS-EU support

### Version: 4.7.1
#### Date: June-13-2025
- Add encode option on find method to encode query params

### Version: 4.7.0
#### Date: Apr-29-2025
- Added return type for entry-querable method
- Added support of top-level export of Stack type in @contentstack/delivery-sdk for compatibility with "moduleResolution": "Bundler".

### Version: 4.6.1
#### Date: March-24-2025
Fix: Update imports and dependencies
Fix: Unit test cases

### Version: 4.6.0
#### Date: March-10-2025
Enh: Added GCP-EU support

### Version: 4.4.4
#### Date: January-06-2025
Enh: Include References on Entry UID
Fix: reset livePreviewConfig properties if not received in params

### Version: 4.4.3
#### Date: November-30-2024
Fix: regex method fixed for validation

### Version: 4.4.2
#### Date: November-16-2024
Fix: Variants reset issue fix on query call

### Version: 4.4.1
#### Date: November-08-2024
Fix: Build via tsup lib
Fix: removed node-localstorage

### Version: 4.4.0
#### Date: October-21-2024
Fix: getData to receive params and headers both in data
Enh: Node version bump
Refactor: Package type changed to be module instead of CommonJS

### Version: 4.3.0
#### Date: Septmber-09-2024
Feat: Include refernce accepts array of values

### Version: 4.2.0
#### Date: Septmber-04-2024
Feat: Variants support added

### Version: 4.1.0
#### Date: August-07-2024
Feat: Live Preview configuration changes
Feat: fetch asset by any field-uid other that asset-uid

### Version: 4.0.6
#### Date: July-30-2024
Fix: Live preview endpoint issue

### Version: 4.0.5
#### Date: July-23-2024
Dependecy updates

### Version: 4.0.4
#### Date: July-10-2024
Fixed semgrep issues

### Version: 4.0.3
#### Date: June-11-2024
Fixed region issue

### Version: 4.0.2
#### Date: June-03-2024
Custom host implementation

### Version: 4.0.1
#### Date: May-20-2024
Fixed SRE vulnerabilities

### Version: 4.0.0
#### Date: April-23-2024
Official release of Typescript SDK

### Version: 4.0.0-beta.6
#### Date: April-09-2024
##### New Features:
- Query operators implementation-3

### Version: 4.0.0-beta.5
#### Date: March-26-2024
##### New Features:
- Query operators implementation-2

### Version: 4.0.0-beta.4
#### Date: March-14-2024
##### New Features:
- Query operators implementation

### Version: 4.0.0-beta.3
#### Date: February-13-2024
 - Live preview support 1.0 and 2.0

### Version: v4.0.0-beta.2
#### Date: February-02-2024
 - Includes adding of prepare script to build package

### Version: 4.0.0-beta
#### Date: January-15-2024
 - Beta release of Typescript SDK