import type { ContentstackPlugin } from './common/types';
import type { HttpRequestConfig, Resource } from './http';

/** Most tags for one response. Vercel allows 128 on a page, and one page often needs several responses. */
const MAX_TAGS = 60;

const PREFIX = 'cs-';

const entryTag = (uid: string) => `${PREFIX}entry-${uid}`;
const entriesTag = (contentTypeUid?: string) => (contentTypeUid ? `${PREFIX}entries-${contentTypeUid}` : `${PREFIX}entries`);
const assetTag = (uid: string) => `${PREFIX}asset-${uid}`;
const assetsTag = `${PREFIX}assets`;
const contentTypesTag = `${PREFIX}content-types`;
const taxonomiesTag = `${PREFIX}taxonomies`;

/** The tag that stands for the request itself. Lists get the tag of the whole type, as new items can join them. */
function getRequestTag({ type, uid, contentTypeUid }: Resource): string | undefined {
  switch (type) {
    case 'entry':
      return entryTag(uid!);
    case 'entries':
      return entriesTag(contentTypeUid);
    case 'asset':
      return assetTag(uid!);
    case 'assets':
      return assetsTag;
    case 'taxonomy':
    case 'taxonomies':
    case 'term':
    case 'terms':
      return taxonomiesTag;
    case 'sync':
      return undefined;
    default:
      return contentTypesTag;
  }
}

/**
 * Lists the cache tags of a response: one for the request, and one for each entry and asset in it, with the references
 * and embedded items that it includes.
 *
 * @example
 * // { entry: { uid: 'blt1', author: [{ uid: 'blt2', _content_type_uid: 'author', name: 'Ann' }] } }
 * // gives ['cs-entry-blt1', 'cs-entry-blt2']
 */
export function getCacheTags(request: HttpRequestConfig, data: any): string[] {
  const { resource } = request;
  const requestTag = resource && getRequestTag(resource);
  if (!requestTag) return [];

  const tags = new Set([requestTag]);
  /** Tags of whole types, for when there are too many single ones. */
  const groups = new Set([requestTag]);

  const visit = (value: any): void => {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) return value.forEach(visit);

    if (typeof value.uid === 'string') {
      if (typeof value._content_type_uid === 'string' && value._content_type_uid !== 'sys_assets') {
        tags.add(entryTag(value.uid));
        groups.add(entriesTag(value._content_type_uid));
      } else if (typeof value.filename === 'string' && typeof value.url === 'string') {
        tags.add(assetTag(value.uid));
        groups.add(assetsTag);
      }
    }
    Object.values(value).forEach(visit);
  };

  if (resource.type === 'entry' || resource.type === 'entries') {
    visit(data);
  }

  return [...(tags.size > MAX_TAGS ? groups : tags)];
}

/**
 * Lists the tags to clear for a Contentstack webhook. Pass the parsed body of the webhook request.
 *
 * @example
 * // An entry of the type "blog" was published
 * // gives ['cs-entry-blt1', 'cs-entries-blog', 'cs-entries']
 */
export function getWebhookTags(body: any): string[] {
  const { entry, asset, content_type: contentType } = body?.data ?? {};

  switch (body?.module) {
    case 'entry': {
      const contentTypeUid = contentType?.uid ?? entry?._content_type_uid;

      return [entry?.uid && entryTag(entry.uid), contentTypeUid && entriesTag(contentTypeUid), entriesTag()].filter(Boolean);
    }
    case 'asset':
      return [asset?.uid && assetTag(asset.uid), assetsTag].filter(Boolean);
    case 'content_type':
    case 'global_field':
      return [contentTypesTag];
    case 'taxonomy':
    case 'term':
      // Filters on a term can also give other entries now.
      return [taxonomiesTag, entriesTag()];
    default:
      return [];
  }
}

/**
 * A plugin that tags the page or function that is being rendered, so that publishing an entry clears only the pages
 * that use it. `addTags` receives the tags of each response.
 *
 * @example
 * import { addCacheTag } from '@vercel/functions';
 * import { cacheTags } from '@contentstack/delivery-sdk/cache-tags';
 *
 * const stack = contentstack.stack({ apiKey, deliveryToken, environment, plugins: [cacheTags(addCacheTag)] });
 */
export function cacheTags(addTags: (tags: string[]) => unknown): ContentstackPlugin {
  return {
    name: 'cache-tags',
    async onResponse(request, _response, data) {
      const tags = getCacheTags(request, data);
      if (tags.length > 0) await addTags(tags);
    },
    async onError(error, request) {
      // A "not found" page has to go when the entry gets published after all.
      if (error?.response?.status !== 404 || !request) return;
      const tags = getCacheTags(request, undefined);
      if (tags.length > 0) await addTags(tags);
    },
  };
}
