import { APIError } from './errors';
import type { HttpClient, HttpRequestConfig, Resource } from './types';

/** Describes an API path, such as `/content_types/blog/entries/blt1`. */
export function getResource(path: string): Resource | undefined {
  const [root, uid, child, childUid] = path.split('/').slice(1).map(decodeURIComponent);

  switch (root) {
    case 'content_types':
      if (child) return { type: childUid ? 'entry' : 'entries', uid: childUid, contentTypeUid: uid };

      return uid ? { type: 'content_type', uid, contentTypeUid: uid } : { type: 'content_types' };
    case 'assets':
      return uid ? { type: 'asset', uid } : { type: 'assets' };
    case 'global_fields':
      return uid ? { type: 'global_field', uid } : { type: 'global_fields' };
    case 'taxonomies':
      if (uid === 'entries') return { type: 'entries' };
      if (child) return { type: childUid ? 'term' : 'terms', uid: childUid, taxonomyUid: uid };

      return uid ? { type: 'taxonomy', uid, taxonomyUid: uid } : { type: 'taxonomies' };
    case 'stacks':
      return { type: 'sync' };
    default:
      return undefined;
  }
}

/** Sends a GET request and returns the body. Handles live preview, and rejects with an `APIError`. */
export async function getData(client: HttpClient, url: string, config: HttpRequestConfig = {}): Promise<any> {
  try {
    const preview = client.stackConfig?.live_preview;
    const headers = { ...config.headers };
    let requestUrl = url;

    if (preview?.preview_token) {
      headers.preview_token = preview.preview_token;
      headers.live_preview = preview.live_preview;
    }
    if (preview?.enable && preview.live_preview && preview.live_preview !== 'init') {
      if (!preview.host) {
        throw new Error('Host is required for live preview. Please provide a valid host parameter in the live_preview configuration.');
      }
      requestUrl = `${/^https?:\/\//.test(preview.host) ? '' : 'https://'}${preview.host}${url}`;
    }

    const response = await client.get(requestUrl, { ...config, headers, resource: getResource(url) });
    if (response?.data) return response.data;

    throw new APIError('The response has no content.', response?.status ?? 'UNKNOWN_ERROR', response?.status ?? 0);
  } catch (error) {
    throw APIError.from(error);
  }
}
