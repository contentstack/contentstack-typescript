import { redact } from './redact';

const realConfigs = new WeakMap<object, any>();

/** Node request objects hold the raw headers, so keep only what helps to find the problem. */
function describeRequest(request: any): any {
  if (!request || (typeof XMLHttpRequest !== 'undefined' && request instanceof XMLHttpRequest)) return request;
  const { method, path, host, protocol } = request._currentRequest ?? request;

  return { method, path, host, protocol };
}

/**
 * Masks credentials in an Axios error before other code can see it. The error itself is changed, so that it
 * stays the same object for everyone. The real request settings are kept aside for retries.
 */
export function maskError(error: any): any {
  const config = error?.config;
  if (!config || realConfigs.has(config)) return error;

  const masked = redact({ ...config });
  // Agents lead to open sockets with raw requests. They stay usable, but loggers don't walk into them.
  for (const name of ['httpAgent', 'httpsAgent']) {
    if (masked[name]) Object.defineProperty(masked, name, { enumerable: false });
  }
  realConfigs.set(masked, config);
  error.config = masked;
  if (error.request) error.request = describeRequest(error.request);
  if (error.response) error.response = { ...error.response, config: masked, request: error.request };

  return error;
}

/** The same error with the real request settings, only for the retry code. */
export function unmaskError(error: any): any {
  const config = realConfigs.get(error.config);
  if (!config) return error;

  return Object.create(error, { config: { value: config, writable: true, enumerable: true } });
}

/** Runs code that may change `error.config`, and applies those changes to the real request settings too. */
export function trackConfigChanges<T>(error: any, run: () => T): T {
  const { config } = error;
  const real = realConfigs.get(config);
  if (!real) return run();

  const before = { ...config };
  const headersBefore = { ...config.headers };
  try {
    return run();
  } finally {
    for (const name of Object.keys(config)) {
      if (name !== 'headers' && config[name] !== before[name]) real[name] = config[name];
    }
    for (const [name, value] of Object.entries(config.headers ?? {})) {
      if (value !== headersBefore[name]) real.headers[name] = value;
    }
  }
}
