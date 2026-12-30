export const REDACTED = '[REDACTED]';

const SECRET_NAMES = new Set([
  'access_token',
  'accesstoken',
  'api_key',
  'apikey',
  'authorization',
  'authtoken',
  'deliverytoken',
  'management_token',
  'managementtoken',
  'preview_token',
  'previewtoken',
]);

const isPlain = (value: any) => [Object.prototype, null].includes(Object.getPrototypeOf(value));

function copy<T extends object>(value: T): T {
  return Object.assign(Object.create(Object.getPrototypeOf(value)), value);
}

/** Masks secrets by name, headers and nested settings included. Objects without secrets are returned as they are. */
export function redact<T>(value: T, isHeaders = false, depth = 0): T {
  if (!value || typeof value !== 'object' || depth > 4 || !(isHeaders || isPlain(value))) return value;

  let result: any = value;
  for (const [name, item] of Object.entries(value)) {
    const safe = SECRET_NAMES.has(name.toLowerCase()) && item ? REDACTED : redact(item, name === 'headers', depth + 1);
    if (safe === item) continue;
    if (result === value) result = copy(value as any);
    result[name] = safe;
  }

  return result;
}

/** Puts the real values back when a masked request is sent again, for example from an interceptor. */
export function restoreHeaders(headers: Record<string, any> = {}, defaults: Record<string, any> = {}): void {
  for (const [name, value] of Object.entries(headers)) {
    if (value === REDACTED && defaults[name]) headers[name] = defaults[name];
  }
}
