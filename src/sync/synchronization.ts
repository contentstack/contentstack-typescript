import { AxiosInstance, getData } from '@contentstack/core';
import { SyncStack, SyncType, PublishType, SyncResponse } from '../common/types';
import { AxiosRequestConfig } from 'axios';

/** Renames camelCase parameters to the snake_case names of the API, and `startDate` to `start_from`. */
function toSnakeCaseKeys(params: Record<string, any>): Record<string, any> {
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => {
      const name = key.replace(/(?!^)[A-Z]/g, '_$&').toLowerCase();

      return [name === 'start_date' ? 'start_from' : name, value];
    })
  );
}

export async function synchronization(client: AxiosInstance, params: SyncStack | SyncType = {}, recursive = false): Promise<SyncResponse> {
  const config: AxiosRequestConfig = { params };
  const SYNC_URL = '/stacks/sync';

  if (!('paginationToken' in params || 'syncToken' in params)) {
    // for every config except sync and pagination token
    config.params = { ...params, init: true };
  }

  if ((params as SyncType).type && typeof (params as SyncType).type !== 'string') {
    const type = (params as SyncType).type as PublishType[];
    config.params = { ...config.params, type: type.join(',') };
  }

  // getData returns response.data directly, not the full AxiosResponse
  let response: SyncResponse = await getData(client, SYNC_URL, { params: toSnakeCaseKeys(config.params) });

  if (!recursive || !('pagination_token' in response)) return response;

  const items = [...response.items];
  while ('pagination_token' in response) {
    response = await getData(client, SYNC_URL, { params: { pagination_token: response.pagination_token } });
    for (const item of response.items) items.push(item);
  }

  return { ...response, items };
}
