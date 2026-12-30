import type { HttpError } from './errors';
import type { RetryOptions } from './types';
import { getBackoffDelay, isTransientNetworkError, isTransientServerError } from '../common/utils';

const MAX_SERVER_DELAY = 60000;

/** Reads how long the API asks to wait. Undefined if it does not say, or if the time is unreadable. */
function getServerDelay(headers: Record<string, any> = {}): number | undefined {
  const retryAfter = headers['retry-after'];
  const reset = headers['x-ratelimit-reset'];
  let delay = NaN;

  if (retryAfter) {
    delay = Number(retryAfter) * 1000;
    if (Number.isNaN(delay)) delay = Date.parse(retryAfter) - Date.now();
  } else if (reset) {
    delay = Number(reset) * 1000 - Date.now();
  }

  return Number.isNaN(delay) ? undefined : Math.min(Math.max(delay, 0), MAX_SERVER_DELAY);
}

/** Returns the delay before the next try in milliseconds, or undefined if the error is final. */
export function getRetryDelay(
  error: HttpError,
  attempt: number,
  options: RetryOptions,
  warn: (error: any) => void
): number | undefined {
  if (options.retryOnError === false || error.config?.signal?.aborted) return undefined;

  const status = error.response?.status;
  const isServerError = isTransientServerError(error);
  if (attempt >= (options.retryLimit ?? (isServerError ? 3 : 5))) return undefined;

  let shouldRetry = false;
  try {
    shouldRetry = options.retryCondition?.(error) === true;
  } catch (failure) {
    warn(failure);
  }
  shouldRetry ||= status === 429 || isServerError || isTransientNetworkError(error);
  if (!shouldRetry) return undefined;

  if (options.retryDelayOptions?.customBackoff) return options.retryDelayOptions.customBackoff(attempt, error);

  const serverDelay = status === 429 || status === 503 ? getServerDelay(error.response?.headers) : undefined;

  return serverDelay ?? options.retryDelay ?? getBackoffDelay(attempt);
}

/** Waits, and rejects early if the caller aborts the request. */
export function wait(delay: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Aborted'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, delay);
    if (signal?.aborted) onAbort();
    else signal?.addEventListener('abort', onAbort, { once: true });
  });
}
