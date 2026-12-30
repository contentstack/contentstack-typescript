/** Same output as the `qs` package, which earlier versions used: it also escapes the characters `!'()*`. */
function encode(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

function append(pairs: string[], key: string, value: any): void {
  if (value === undefined || typeof value === 'function' || typeof value === 'symbol') return;

  if (value === null) {
    pairs.push(`${encode(key)}=`);
  } else if (Array.isArray(value)) {
    for (const item of value) append(pairs, `${key}[]`, item);
  } else if (value instanceof Date) {
    pairs.push(`${encode(key)}=${encode(value.toISOString())}`);
  } else if (typeof value === 'object') {
    for (const name of Object.keys(value)) append(pairs, `${key}[${name}]`, value[name]);
  } else {
    pairs.push(`${encode(key)}=${encode(String(value))}`);
  }
}

/** Builds the query string. The `query` parameter is sent as JSON, all others as `a=1&b[]=2&c[d]=3`. */
export function serialize(params: Record<string, any>): string {
  const pairs: string[] = [];
  for (const key of Object.keys(params)) {
    if (key !== 'query') append(pairs, key, params[key]);
  }
  if (params.query) pairs.push(`query=${encodeURIComponent(JSON.stringify(params.query))}`);

  return pairs.join('&');
}

export function buildUrl(baseURL = '', url = '', params: Record<string, any> = {}): string {
  const path = /^https?:\/\//i.test(url) ? url : `${baseURL.replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`;
  const query = serialize(params);
  if (!query) return path;

  return `${path}${path.includes('?') ? '&' : '?'}${query}`;
}
