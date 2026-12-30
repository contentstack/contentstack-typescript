import contentstack, { TaxonomyQueryOperation } from '../../src/index';

/**
 * Every endpoint and query parameter in the OpenAPI file of the Content Delivery API, version 3, which is linked from
 * https://github.com/contentstack/contentstack-openapi. The delivery token already sets the environment.
 */
const setup = (body: any = {}) => {
  const urls: string[] = [];
  const headers: Record<string, string>[] = [];
  const fetch = async (url: string, init: any) => {
    urls.push(decodeURIComponent(url.replace('https://cdn.contentstack.io:443/v3', '').replace(/[?&]environment=env/, '?').replace('?&', '?').replace(/\?$/, '')));
    headers.push(init.headers);

    return new Response(JSON.stringify(body));
  };
  const stack = contentstack.stack({ apiKey: 'key', deliveryToken: 'token', environment: 'env', fetch });

  return { stack, urls, headers };
};

type Call = (stack: ReturnType<typeof contentstack.stack>) => Promise<unknown>;

describe('Content Delivery API', () => {
  const calls: [string, Call][] = [
    ['/content_types?include_count=true&include_branch=true&include_global_field_schema=true&skip=5', (s) => s.contentType().includeBranch().includeGlobalFieldSchema().includeCount().skip(5).find()],
    ['/content_types/blog?include_branch=true', (s) => s.contentType('blog').includeBranch().fetch()],
    ['/content_types/blog?include_global_field_schema=true', (s) => s.contentType('blog').addParams({ include_global_field_schema: 'true' }).fetch()],
    ['/global_fields?include_global_field_schema=true&include_branch=true', (s) => s.globalField().includeGlobalFieldSchema().includeBranch().find()],
    ['/global_fields/seo?include_global_field_schema=true&include_branch=true', (s) => s.globalField('seo').includeGlobalFieldSchema().includeBranch().fetch()],
    ['/assets?include_fallback=true&include_dimension=true&include_branch=true&include_metadata=true&asset_fields[][]=visual_markups', (s) => s.asset().includeFallback().includeDimension().includeBranch().includeMetadata().assetFields('visual_markups').find()],
    ['/assets/a1?version=1&include_fallback=true&include_dimension=true&include_branch=true&include_metadata=true&locale=fr&x=1', (s) => s.asset('a1').version(1).includeFallback().includeDimension().includeBranch().includeMetadata().locale('fr').addParams({ x: 1 }).fetch()],
    ['/content_types/blog/entries?locale=fr&include_fallback=true&include_taxonomy_terms=true&include_branch=true&include_metadata=true&include_publish_details=true&include_rules=true&show_errors=true', (s) => s.contentType('blog').entry().locale('fr').includeFallback().includeTaxonomyTerms().includeBranch().includeMetadata().includePublishDetails().includeRules().showErrors().find()],
    ['/content_types/blog/entries?include[][]=author&include_all=true&include_all_depth=3', (s) => s.contentType('blog').entry().includeReference('author').includeAll(3).find()],
    ['/content_types/blog/entries?include_all=true', (s) => s.contentType('blog').entry().includeAll().find()],
    ['/content_types/blog/entries?limit=2&skip=2&asc=price&include_count=true&query={"title":"x"}', (s) => s.contentType('blog').entry().query().equalTo('title', 'x').limit(2).skip(2).orderByAscending('price').includeCount().find()],
    ['/content_types/blog/entries?desc=price', (s) => s.contentType('blog').entry().query().orderByDescending('price').find()],
    ['/content_types/blog/entries?only[BASE][]=title&only[author][0]=name&except[author][]=bio', (s) => s.contentType('blog').entry().only('title').only(['name'], 'author').except('bio', 'author').find()],
    ['/content_types/blog/entries/e1?include_all=true&include_all_depth=2&include_embedded_items[]=RECURSIVE&embedded_items_depth=4', (s) => s.contentType('blog').entry('e1').includeAll(2).includeEmbeddedItems('RECURSIVE', 4).fetch()],
    ['/content_types/blog/entries/e1?include_embedded_items[]=BASE&include_taxonomy_terms=true&resolve_taxonomy_fallback=true&include_publish_details=true&include_rules=true&show_errors=true', (s) => s.contentType('blog').entry('e1').includeEmbeddedItems().includeTaxonomyTerms(true).includePublishDetails().includeRules().showErrors().fetch()],
    ['/content_types/blog/entries/e1?only[author][]=name&except[BASE][]=x', (s) => s.contentType('blog').entry('e1').only('name', 'author').except('x').fetch()],
    ['/taxonomies?limit=5&skip=5&locale=fr&include_fallback=true', (s) => s.taxonomy().locale('fr').includeFallback().addParams({ limit: 5, skip: 5 }).find()],
    ['/taxonomies/entries?locale=fr&include_fallback=true&include_branch=true&include_taxonomy_terms=true&resolve_taxonomy_fallback=true&show_errors=true&query={"taxonomies.t":{"$eq_below":"x","levels":2}}', (s) => s.taxonomy().locale('fr').includeFallback().includeBranch().includeTaxonomyTerms(true).showErrors().where('taxonomies.t', TaxonomyQueryOperation.EQ_BELOW, 'x', { levels: 2 }).find()],
    ['/taxonomies/t1?locale=fr&include_fallback=true', (s) => s.taxonomy('t1').locale('fr').includeFallback().fetch()],
    ['/taxonomies/t1/terms?limit=5&skip=5&depth=2&locale=fr&include_fallback=true', (s) => s.taxonomy('t1').term().limit(5).skip(5).depth(2).locale('fr').includeFallback().find()],
    ['/taxonomies/t1/terms/x1?locale=fr&include_fallback=true', (s) => s.taxonomy('t1').term('x1').locale('fr').includeFallback().fetch()],
    ['/taxonomies/t1/terms/x1/locales?limit=5&skip=5', (s) => s.taxonomy('t1').term('x1').limit(5).skip(5).locales()],
    ['/taxonomies/t1/terms/x1/descendants?depth=2&locale=fr&include_fallback=true', (s) => s.taxonomy('t1').term('x1').depth(2).locale('fr').includeFallback().descendants()],
    ['/taxonomies/t1/terms/x1/ancestors?depth=2&limit=3', (s) => s.taxonomy('t1').term('x1').depth(2).limit(3).ancestors()],
    ['/stacks/sync?content_type_uid=blog&locale=fr&start_from=2024-01-01&type=entry_published,asset_published&init=true', (s) => s.sync({ contentTypeUid: 'blog', locale: 'fr', startFrom: '2024-01-01', type: ['entry_published', 'asset_published'] as any })],
    ['/stacks/sync?start_from=2024-01-01&init=true', (s) => s.sync({ startDate: '2024-01-01' })],
    ['/stacks/sync?pagination_token=p1', (s) => s.sync({ paginationToken: 'p1' })],
    ['/stacks/sync?sync_token=s1', (s) => s.sync({ syncToken: 's1' })],
    ['/stacks/sync?sync_token=s1', (s) => s.sync({ sync_token: 's1' } as any)],
  ];

  it.each(calls)('requests %s', async (expected, call) => {
    const { stack, urls } = setup({ entry: {}, asset: {}, items: [] });
    await call(stack);

    const sort = (url: string) => [url.split('?')[0], ...(url.split('?')[1] ?? '').split('&').sort()];
    expect(sort(urls[urls.length - 1])).toEqual(sort(expected));
  });

  it('asks for variants of entries by taxonomy', async () => {
    const { stack, headers } = setup();
    await stack.taxonomy().variants(['v1', 'v2'], 'dev').where('taxonomies.t', TaxonomyQueryOperation.BELOW, 'x').find();
    await stack.taxonomy().variants('v3').where('taxonomies.t', TaxonomyQueryOperation.BELOW, 'x').find();

    expect(headers[0]).toMatchObject({ 'x-cs-variant-uid': 'v1,v2', branch: 'dev' });
    expect(headers[1]).toMatchObject({ 'x-cs-variant-uid': 'v3' });
  });

  it('counts entries without loading them', async () => {
    const { stack, urls } = setup({ entries: 42 });

    await expect(stack.contentType('blog').entry().count()).resolves.toBe(42);
    await expect(stack.contentType('blog').entry().query().equalTo('a', 1).count()).resolves.toBe(42);
    expect(urls).toEqual(['/content_types/blog/entries?count=true', '/content_types/blog/entries?count=true&query={"a":1}']);
  });
});
