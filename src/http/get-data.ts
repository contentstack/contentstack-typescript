import { APIError } from './errors';
import type { HttpClient, HttpRequestConfig } from './types';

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

    const response = await client.get(requestUrl, { ...config, headers });
    if (response?.data) return response.data;

    throw new APIError('The response has no content.', response?.status ?? 'UNKNOWN_ERROR', response?.status ?? 0);
  } catch (error) {
    throw APIError.from(error);
  }
}
