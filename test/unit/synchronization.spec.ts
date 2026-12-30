import { synchronization } from '../../src/sync';
import { LOCALE } from '../utils/constant';
import * as core from '../../src/http';
import { SyncStack, SyncType, PublishType } from '../../src/common/types';
import { axiosGetMock } from '../utils/mocks';
import { httpClient } from '../../src/http';

jest.mock('../../src/http');
const getDataMock = core.getData as jest.MockedFunction<typeof core.getData>;

describe('Synchronization function', () => {
  const SYNC_URL = '/stacks/sync';
  beforeEach(() => {
    getDataMock.mockImplementation(async (_client, _url, params) => {
      // getData returns response.data directly, not the full AxiosResponse
      const data: any = { ...axiosGetMock.data };
      if ('pagination_token' in params!.params!) {
        delete data.pagination_token;
        data.sync_token = '<sync_token>';
      } else {
        data.pagination_token = '<pagination_token>';
      }

      return data;
    });
  });
  afterEach(() => {
    getDataMock.mockReset();
  });
  const syncCall = async (params?: SyncStack | SyncType, recursive = false) => {
    return await synchronization(httpClient({}), params, recursive);
  };
  it('should have valid init and environment params as req params when no request params is passed', async () => {
    await await synchronization(httpClient({}));
    expect(getDataMock.mock.calls[0][1]).toBe(SYNC_URL);
    expect(getDataMock.mock.calls[0][2]!.params).toHaveProperty('init');
    expect(getDataMock.mock.calls[0][2]!.params).toEqual({ init: true });
  });

  it('should have only pagination_token param when sync is called with pagination_token.', async () => {
    await syncCall({ paginationToken: '<page_tkn>' });
    expect(getDataMock.mock.calls[0][1]).toBe(SYNC_URL);
    expect(getDataMock.mock.calls[0][2]!.params).not.toHaveProperty('init');
    expect(getDataMock.mock.calls[0][2]!.params).not.toHaveProperty('environment');
    expect(getDataMock.mock.calls[0][2]!.params).toHaveProperty('pagination_token');
    expect(getDataMock.mock.calls[0][2]!.params).toEqual({ pagination_token: '<page_tkn>' });
  });
  it('should have only sync_token param when sync is called with sync_token.', async () => {
    await syncCall({ syncToken: '<sync_tkn>' });
    expect(getDataMock.mock.calls[0][1]).toBe(SYNC_URL);
    expect(getDataMock.mock.calls[0][2]!.params).not.toHaveProperty('init');
    expect(getDataMock.mock.calls[0][2]!.params).not.toHaveProperty('environment');
    expect(getDataMock.mock.calls[0][2]!.params).toHaveProperty('sync_token');
    expect(getDataMock.mock.calls[0][2]!.params).toEqual({ sync_token: '<sync_tkn>' });
  });
  it('should have valid content_type_uid when content_type_uid is passed as param', async () => {
    await syncCall({ contentTypeUid: 'session' });
    expect(getDataMock.mock.calls[0][1]).toBe(SYNC_URL);
    expect(getDataMock.mock.calls[0][2]!.params).toHaveProperty('init');
    expect(getDataMock.mock.calls[0][2]!.params).toHaveProperty('content_type_uid');
    expect(getDataMock.mock.calls[0][2]!.params).toEqual({
      init: true,
      content_type_uid: 'session',
    });
  });
  it('should have valid locale when a locale is passed as param', async () => {
    await syncCall({ locale: LOCALE });
    expect(getDataMock.mock.calls[0][1]).toBe(SYNC_URL);
    expect(getDataMock.mock.calls[0][2]!.params).toHaveProperty('init');
    expect(getDataMock.mock.calls[0][2]!.params).toHaveProperty('locale');
    expect(getDataMock.mock.calls[0][2]!.params).toEqual({
      init: true,
      locale: LOCALE,
    });
  });
  it('should have valid date structure and other required params when start_date is passed as param', async () => {
    await syncCall({ startDate: '2018-10-22' });
    expect(getDataMock.mock.calls[0][1]).toBe(SYNC_URL);
    expect(getDataMock.mock.calls[0][2]!.params).toHaveProperty('init');
    expect(getDataMock.mock.calls[0][2]!.params).toHaveProperty('start_date');
    expect(getDataMock.mock.calls[0][2]!.params).toEqual({
      init: true,
      start_date: '2018-10-22',
    });
  });
  it('should have valid publish_type when type is passed as param', async () => {
    await syncCall({ type: [PublishType.ENTRY_PUBLISHED] });
    expect(getDataMock.mock.calls[0][1]).toBe(SYNC_URL);
    expect(getDataMock.mock.calls[0][2]!.params).toHaveProperty('init');
    expect(getDataMock.mock.calls[0][2]!.params).toHaveProperty('type');
    expect(getDataMock.mock.calls[0][2]!.params).toEqual({
      init: true,
      type: 'entry_published',
    });
  });
  it('should have all the passed params when multiple params are passed', async () => {
    await syncCall({
      locale: 'en-us',
      startDate: '2018-10-22',
      type: [PublishType.ENTRY_PUBLISHED, PublishType.CONTENT_TYPE_DELETED],
    });
    expect(getDataMock.mock.calls[0][1]).toBe(SYNC_URL);
    expect(getDataMock.mock.calls[0][2]!.params).toHaveProperty('init');
    expect(getDataMock.mock.calls[0][2]!.params).toHaveProperty('type');
    expect(getDataMock.mock.calls[0][2]!.params).toEqual({
      init: true,
      start_date: '2018-10-22',
      locale: 'en-us',
      type: 'entry_published,content_type_deleted',
    });
  });
  it('should return pagination_token when a batch of updates are fetched ', async () => {
    const syncData = await syncCall({
      locale: 'en-us',
      startDate: '2018-10-22',
      type: [PublishType.ENTRY_PUBLISHED],
    });

    expect(syncData).toHaveProperty('pagination_token');
  });
  it('should return sync_token when all the updates are fetched ', async () => {
    const syncData = await syncCall(
      {
        locale: 'en-us',
        startDate: '2018-10-22',
        type: [PublishType.ENTRY_PUBLISHED],
      },
      true
    );

    expect(syncData).toHaveProperty('sync_token');
  });

  it('should merge the items of every page in order when recursive', async () => {
    const pages = [
      { items: [1, 2], pagination_token: 'p1' },
      { items: [3], pagination_token: 'p2' },
      { items: [4], sync_token: 's' },
    ];
    pages.forEach((page) => getDataMock.mockResolvedValueOnce(page));

    expect(await syncCall({}, true)).toEqual({ items: [1, 2, 3, 4], sync_token: 's' });
    expect(getDataMock.mock.calls.slice(1).map((call) => call[2]!.params)).toEqual([
      { pagination_token: 'p1' },
      { pagination_token: 'p2' },
    ]);
    // Pages must not be changed, because a cache may hold them.
    expect(pages[0].items).toEqual([1, 2]);
  });

  it('should pass on errors from the API', async () => {
    getDataMock.mockRejectedValueOnce(new Error('Invalid sync token'));

    await expect(syncCall({ syncToken: 'expired' })).rejects.toThrow('Invalid sync token');
  });
});
