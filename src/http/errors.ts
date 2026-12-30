import { redact } from '../common/redact';
import type { HttpRequestConfig, HttpResponse } from './types';

/** Internal error of one request. Interceptors, `retryCondition` and `onError` receive it. */
export class HttpError extends Error {
  readonly status?: number;
  /** The settings of the request, with credentials masked. */
  readonly config: HttpRequestConfig;
  readonly response?: HttpResponse;

  constructor(
    message: string,
    readonly code: string,
    config: HttpRequestConfig,
    response?: HttpResponse,
    override readonly cause?: unknown
  ) {
    super(message);
    this.name = 'HttpError';
    this.config = redact({ ...config });
    this.response = response && { ...response, config: this.config, request: this.config };
    this.status = response?.status;
  }
}

/** The error that every SDK call rejects with. */
export class APIError extends Error {
  readonly error_message: string;

  constructor(
    message: string,
    /** Contentstack error code, or a network code such as `ECONNREFUSED`. */
    readonly error_code: number | string,
    /** HTTP status, or 0 when there was no response. */
    readonly status: number,
    override readonly cause?: unknown
  ) {
    super(message);
    this.name = 'APIError';
    this.error_message = message;
  }

  /** Leaves out the request config of the original error, because it holds the tokens and errors get logged. */
  static from(error: any): APIError {
    if (error instanceof APIError) return error;

    const status = error?.response?.status ?? 0;
    const body = error?.response?.data;
    if (body && error.code !== 'INVALID_RESPONSE') {
      const message =
        body.error_message || body.message || body.error || (typeof body === 'string' ? body.slice(0, 200) : undefined);

      return new APIError(message || `Request failed with status ${status}.`, body.error_code || body.code || status, status);
    }

    return new APIError(error?.message || 'Unknown error.', error?.code || status || 'UNKNOWN_ERROR', status, error instanceof HttpError ? error.cause : error);
  }
}
