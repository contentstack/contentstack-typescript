/* eslint-disable @cspell/spellchecker */
import type { FetchFunction, HttpClientParams, HttpRequestConfig, HttpResponse, RetryInfo } from "../http";
import type { Stack } from "../stack";

/**
 * Contract for cache persistence. Use @contentstack/persistence-plugin or a custom implementation.
 */
export interface PersistenceStore {
  /** Can return a promise, so that shared stores such as Redis work too. `tags` comes from `cacheOptions.tags`. */
  setItem(key: string, value: any, contentTypeUid?: string, maxAge?: number, tags?: string[]): any;
  /** Returns the value or a promise of it, or nothing if there is none. */
  getItem(key: string, contentTypeUid?: string): any;
}

// Internal Types
export type params = {
  [key: string]: any;
};

export type queryParams = {
  [key: string]: string | boolean | number | string[];
};

type MaybePromise<T> = T | Promise<T>;

/**
 * A plugin can take part in every step of a call. All hooks are optional, and all except `setup` can be async.
 * One call runs them in this order: `onRequest`, `handleRequest` around the rest, the cache, `handleFetch` for
 * each request that is sent, `onRetry` before each new try, and then `onResponse` or `onError`.
 *
 * @example
 * ```typescript
 * const timing: ContentstackPlugin = {
 *   name: 'timing',
 *   async handleRequest(request, next) {
 *     const start = Date.now();
 *     try {
 *       return await next(request);
 *     } finally {
 *       console.log(request.resource?.type, Date.now() - start);
 *     }
 *   },
 * };
 *
 * const stack = contentstack.stack({ apiKey, deliveryToken, environment, plugins: [timing] });
 * ```
 */
export interface ContentstackPlugin {
  /** For your own use, such as in logs. */
  name?: string;
  /** Called once, when the plugin is added to a stack. */
  setup?(stack: Stack): void;
  /** Called once per call. Return a changed request, or nothing to keep it. */
  onRequest?(request: any): any;
  /**
   * Goes around the whole call, with the cache and all retries. Call `next(request)` to go on, more than once if
   * needed, or return `{ data }` to answer without the API.
   */
  handleRequest?(
    request: HttpRequestConfig,
    next: (request: HttpRequestConfig) => Promise<HttpResponse>
  ): Promise<Pick<HttpResponse, 'data'> & Partial<HttpResponse>>;
  /** Goes around each request on the network. Has the same arguments as `fetch`, and `next` sends it. */
  handleFetch?(url: string, init: any, next: FetchFunction): ReturnType<FetchFunction>;
  /** Called before the SDK tries again. Return other milliseconds to wait, false to stop, or nothing. */
  onRetry?(retry: RetryInfo): MaybePromise<number | false | void>;
  /** Called with a successful response. Return a changed response, or nothing to keep it. */
  onResponse?(request: any, response: any, data: any): any;
  /**
   * Called when a call failed, or when another hook threw. Return `{ data }` to answer anyway, throw another error to
   * replace it, or return nothing to keep it.
   */
  onError?(error: any, request?: HttpRequestConfig): MaybePromise<{ data: any } | void>;
}

// External Types
export enum Region {
  US = "us",
  EU = "eu",
  AU = "au",
  AZURE_NA = "azure-na",
  AZURE_EU = "azure-eu",
  GCP_NA = "gcp-na",
  GCP_EU = "gcp-eu",
}
export interface StackConfig extends HttpClientParams {
  host?: string;
  apiKey: string;
  deliveryToken: string;
  environment: string;
  branch?: string;
  early_access?: string[];
  region?: Region | string;
  locale?: string;
  plugins?: ContentstackPlugin[];
  logHandler?: (level: string, data: any) => void;
  cacheOptions?: CacheOptions;
  live_preview?: LivePreview;
  debug?: boolean;
}
export interface CacheOptions {
  policy: Policy;
  /** Required when policy is not IGNORE_CACHE. Use @contentstack/persistence-plugin or a custom implementation. */
  persistenceStore?: PersistenceStore;
  /** Maximum age for cached items in milliseconds; passed to the store when writing. */
  maxAge?: number;
  /** Names the tags of a response, for stores that can clear items by tag. Pass `getCacheTags`. */
  tags?: (request: HttpRequestConfig, data: any) => string[];
}

export enum Policy {
  IGNORE_CACHE = "IGNORE_CACHE",
  CACHE_THEN_NETWORK = "CACHE_THEN_NETWORK",
  CACHE_ELSE_NETWORK = "CACHE_ELSE_NETWORK",
  NETWORK_ELSE_CACHE = "NETWORK_ELSE_CACHE",
  /** Returns the cached copy at once, and refreshes it in the background for the next call. */
  STALE_WHILE_REVALIDATE = "STALE_WHILE_REVALIDATE",
}

export interface SyncStack {
  paginationToken?: string;
  syncToken?: string;
}
export enum PublishType {
  ENTRY_PUBLISHED = "entry_published",
  ENTRY_UNPUBLISHED = "entry_unpublished",
  ENTRY_DELETED = "entry_deleted",
  ASSET_PUBLISHED = "asset_published",
  ASSET_UNPUBLISHED = "asset_unpublished",
  ASSET_DELETED = "asset_deleted",
  CONTENT_TYPE_DELETED = "content_type_deleted",
}
export interface SyncType {
  environment?: string;
  contentTypeUid?: string;
  type?: PublishType[] | PublishType | string;
  locale?: string;
  /** Only items published from this ISO date on. */
  startFrom?: string;
  /** Same as `startFrom`. */
  startDate?: string;
}

export interface SyncItem {
  type: string;
  event_at: string;
  content_type_uid: string;
  data: any;
}

export interface SyncResponse {
  items: SyncItem[];
  skip?: number;
  limit?: number;
  total_count?: number;
  sync_token?: string;
  pagination_token?: string;
}
export type TransformData = { [key: string]: string | string[] };

export enum Format {
  GIF = "gif",
  PNG = "png",
  JPG = "jpg",
  PJPG = "pjpg",
  WEBP = "webp",
  WEBPLL = "webpll",
  WEBPLY = "webply",
}

export enum CropBy {
  DEFAULT = "default",
  ASPECTRATIO = "aspectRatio",
  REGION = "region",
  OFFSET = "offset",
}

export enum FitBy {
  BOUNDS = "bounds",
  CROP = "crop",
}

export enum Orientation {
  DEFAULT = 1,
  FLIP_HORIZONTAL = 2,
  FLIP_HORIZONTAL_VERTICAL = 3,
  FLIP_VERTICAL = 4,
  FLIP_HORIZONTAL_LEFT = 5,
  RIGHT = 6,
  FLIP_HORIZONTAL_RIGHT = 7,
  LEFT = 8,
}

export enum OverlayAlign {
  TOP = "top",
  BOTTOM = "bottom",
  LEFT = "left",
  RIGHT = "right",
  MIDDLE = "middle",
  CENTER = "center",
}

export enum OverlayRepeat {
  X = "x",
  Y = "y",
  BOTH = "both",
}

export enum ResizeFilter {
  NEAREST = "nearest",
  BILINEAR = "bilinear",
  BICUBIC = "bicubic",
  LANCZOS2 = "lanczos2",
  LANCZOS3 = "lanczos3",
}

export enum CanvasBy {
  DEFAULT = "default",
  ASPECTRATIO = "aspectRatio",
  REGION = "region",
  OFFSET = "offset",
}

export enum QueryOperation {
  EQUALS = "",
  NOT_EQUALS = "$ne",
  INCLUDES = "$in",
  EXCLUDES = "$nin",
  IS_LESS_THAN = "$lt",
  IS_LESS_THAN_OR_EQUAL = "$lte",
  IS_GREATER_THAN = "$gt",
  IS_GREATER_THAN_OR_EQUAL = "$gte",
  EXISTS = "$exists",
  MATCHES = "$regex",
}

export enum TaxonomyQueryOperation {
  ABOVE = "$above",
  BELOW = "$below",
  EQ_ABOVE = "$eq_above",
  EQ_BELOW = "$eq_below",
}

export type BaseQueryParameters = {
  [key: string]:
    | string
    | string[]
    | { [key in QueryOperation]?: string | string[] }
    | { [key: string]: BaseQueryParameters | any };
};

export enum QueryOperator {
  AND = "$and",
  OR = "$or",
}

export type PaginationObj = {
  skip?: number;
  limit?: number;
};

interface ACL {
  roles?: Record<string, never>;
  others?: {
    read?: boolean;
    create?: boolean;
    update?: boolean;
    delete?: boolean;
    sub_acl?: {
      read?: boolean;
      create?: boolean;
      update?: boolean;
      delete?: boolean;
      publish?: boolean;
    };
  };
}

export interface PublishDetails {
  environment: string;
  locale: string;
  time: string;
  user: string;
}
export interface BaseEntry {
  _version: number;
  locale: string;
  uid: string;
  ACL: Record<string, never> | ACL;
  _in_progress: boolean;
  created_at: string;
  created_by: string;
  tags: string[];
  title: string;
  updated_at: string;
  updated_by: string;
  publish_details: PublishDetails;
}

export interface ReferenceResponse {
  uid: string;
  _content_type_uid: string;
}

export interface BaseAsset {
  uid: string;
  created_at: string;
  updated_at: string;
  created_by: string;
  updated_by: string;
  content_type: string;
  file_size: string;
  tags: [];
  filename: string;
  url: string;
  ACL: ACL;
  is_dir: boolean;
  parent_uid: null | string;
  _version: number;
  title: string;
  publish_details?: PublishDetails;
}

export interface BaseContentType {
  title: string;
  uid: string;
  options: {
    is_page: false;
    singleton: false;
    title: string;
    sub_title: [];
  };
  DEFAULT_ACL: ACL;
  SYS_ACL: ACL;
  created_at: string;
  updated_at: string;
  inbuilt_class: false;
  description: string;
  abilities: {
    get_one_object: true;
    get_all_objects: true;
    create_object: true;
    update_object: true;
    delete_object: true;
    delete_all_objects: true;
  };
  last_activity: any;
  maintain_revisions: boolean;
  _version: number;
  schema: any;
}

export interface FindResponse<T, TContentType = unknown> {
  entries?: T[];
  content_type?: TContentType;
  content_types?: TContentType[];
  assets?: T[];
  global_fields?: T[];
  count?: number;
  taxonomies?: T[];
  terms?: T[];
}

export interface LivePreviewQuery {
  live_preview: string;
  include_applied_variants?: boolean;
  contentTypeUid?: string;
  content_type_uid?: string;
  entry_uid?: string;
  entryUid?: any;
  preview_timestamp?: string;
  release_id?: string;
}

export type LivePreview = {
  live_preview?: string;
  include_applied_variants?: boolean;
  contentTypeUid?: string;
  entryUid?: any;
  host?: string;
  enable: boolean;
  management_token?: string;
  preview_token?: string;
};

export interface BaseTaxonomy {
  uid: string;
  name: string;
  description?: string;
  terms_count?: number;
  created_at: string;
  updated_at: string;
  created_by: string;
  updated_by: string;
  type: string;
  ACL: ACL;
  publish_details?: PublishDetails;
}

export interface BaseTerm {
  taxonomy_uid: string;
  uid: string;
  name: string;
  created_by: string;
  created_at: string;
  updated_by: string;
  updated_at: string;
  children_count?: number;
  depth?: number;
  ACL: ACL;
  publish_details?: PublishDetails;
}