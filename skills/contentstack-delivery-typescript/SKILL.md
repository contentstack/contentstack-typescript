---
name: contentstack-delivery-typescript
description: Use for the public Delivery SDK API, stack initialization, and the HTTP client in src/http.
---

# Contentstack Delivery SDK – contentstack-typescript

## When to use

- Changing how consumers initialize the SDK or call stack APIs
- Changing the HTTP client or the dependency on `@contentstack/utils`

## Instructions

### Package identity

- Published as **`@contentstack/delivery-sdk`**; entry is built into **`dist/modern/`** with dual CJS/ESM typings (`package.json` `exports`).

### Design constraints

- Preserve backward compatibility for public imports and options unless shipping a **semver major**.
- HTTP behavior lives in **`src/http`**, on native `fetch`: client and interceptors, retries, query strings and errors.

### Documentation

- User-facing behavior belongs in **`README.md`** and official Contentstack docs; keep code samples accurate when changing APIs.
