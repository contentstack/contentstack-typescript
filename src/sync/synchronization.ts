import { HttpClient, getData } from '../http';
import { SyncStack, SyncType, SyncResponse } from '../common/types';

/** Renames camelCase parameters to the snake_case names of the API, and `startDate` to `start_from`. */
function toApiParams(params: Record<string, any>): Record<string, any> {
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => {
      const name = key.replace(/(?!^)[A-Z]/g, '_$&').toLowerCase();

      return [name === 'start_date' ? 'start_from' : name, Array.isArray(value) ? value.join(',') : value];
    })
  );
}

export async function synchronization(client: HttpClient, params: SyncStack | SyncType = {}, recursive = false): Promise<SyncResponse> {
  const SYNC_URL = '/stacks/sync';
  const apiParams = toApiParams(params);
  if (!('pagination_token' in apiParams || 'sync_token' in apiParams)) apiParams.init = true;

  // getData returns response.data directly, not the full response
  let response: SyncResponse = await getData(client, SYNC_URL, { params: apiParams });

  if (!recursive || !('pagination_token' in response)) return response;

  const items = [...response.items];
  while ('pagination_token' in response) {
    response = await getData(client, SYNC_URL, { params: { pagination_token: response.pagination_token } });
    for (const item of response.items) items.push(item);
  }

  return { ...response, items };
}
