import { HttpClient, getData } from '../http';
import { ErrorMessages } from '../common/error-messages';
import { buildVariantRequestHeaders, encodePathSegment } from '../common/utils';

interface EntryResponse<T> {
  entry: T;
}
export class Entry {
  protected _client: HttpClient;
  private _contentTypeUid: string;
  private _entryUid: string;
  private _urlPath: string;
  protected _variants: string;
  protected _variantsBranch: string;
  _queryParams: { [key: string]: string | number | string[] } = {};
  constructor(client: HttpClient, contentTypeUid: string, entryUid: string) {
    this._client = client;
    this._contentTypeUid = contentTypeUid;
    this._entryUid = entryUid;
    this._urlPath = `/content_types/${encodePathSegment(this._contentTypeUid)}/entries/${encodePathSegment(this._entryUid)}`;
    this._variants = '';
    this._variantsBranch = '';
  }

  /**
   * @method includeFallback
   * @memberof Entry
   * @description When an entry is not published in a specific language, content can be fetched from its fallback language
   * @returns {Entry}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType(contentType_uid).entry(entry_uid).includeFallback().fetch();
   */
  includeFallback(): this {
    this._queryParams.include_fallback = 'true';

    return this;
  }

  /**
   * @method variants
   * @memberof Entry
   * @description Stores the variant UID(s) and optional branch name, which are sent as the `x-cs-variant-uid` and `branch` headers on the request when fetch() is called.
   * @param {string | string[]} variants - Variant UID or UIDs
   * @param {string} [branchName] - Optional branch name sent as the `branch` header
   * @returns {Entry}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType('abc').entry('entry_uid').variants('xyz').fetch();
   * const resultWithBranch = await stack.contentType('abc').entry('entry_uid').variants('xyz', 'branch_name').fetch();
   */
  variants(variants: string | string[], branchName?: string): this {
    if (Array.isArray(variants) && variants.length > 0) {
      this._variants = variants.join(',');
    } else if (typeof variants == 'string' && variants.length > 0) {
      this._variants = variants;
    }
    if (typeof branchName === 'string' && branchName.length > 0) {
      this._variantsBranch = branchName;
    }

    return this;
  }

  /**
   * @method includeMetadata
   * @memberof Entry
   * @description Include the metadata for getting metadata content for the entry.
   * @returns {Entry}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType(contentType_uid).entry(entry_uid).includeMetadata().fetch();
   */
  includeMetadata(): this {
    this._queryParams.include_metadata = 'true';

    return this;
  }

  /**
   * @method includeEmbeddedItems
   * @memberof Entry
   * @description Include Embedded Objects (Entry and Assets) along with entry/entries details.
   * @param {string} type - 'BASE' for one level, or 'RECURSIVE' for items inside embedded items too
   * @param {number} depth - Most levels for 'RECURSIVE', up to 5
   * @returns {Entry}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType(contentType_uid).entry(entry_uid).includeEmbeddedItems().fetch();
   */
  includeEmbeddedItems(type: 'BASE' | 'RECURSIVE' = 'BASE', depth?: number): this {
    this._queryParams['include_embedded_items[]'] = type;
    if (depth !== undefined) this._queryParams.embedded_items_depth = depth;

    return this;
  }

  /**
   * @method includeReference
   * @memberof Entry
   * @description To include the content of the referred entry in your response,
   * you need to use the include[] parameter and specify the UID of the reference field as value.
   * This function sets the include parameter to a reference field UID in the API request.
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType("contentTypeUid").entry(entry_uid).includeReference("brand").fetch()
   *
   * @param {string} referenceFieldUid - UID of the reference field to include.
   * @returns {Entry} - Returns the Entry instance for chaining.
   */
  includeReference(...referenceFieldUid: (string | string[])[]): this {
    if (referenceFieldUid.length) {
      const current = this._queryParams['include[]'];
      this._queryParams['include[]'] = [...(Array.isArray(current) ? current : []), ...referenceFieldUid.flat()];
    } else {
      console.error(ErrorMessages.INVALID_ARGUMENT_STRING_OR_ARRAY);
    }
    return this;
  }

  /**
   * @method includeAll
   * @memberof Entry
   * @description Includes the content of every reference, without naming the fields.
   * @param {number} depth - How many levels of references to include, up to 5. The API includes 1 by default
   * @returns {Entry}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType('blog').entry('entry_uid').includeAll(2).fetch();
   */
  includeAll(depth?: number): this {
    this._queryParams.include_all = 'true';
    if (depth !== undefined) this._queryParams.include_all_depth = depth;

    return this;
  }

  /**
   * @method includePublishDetails
   * @memberof Entry
   * @description Adds the publish details of every environment.
   * @returns {Entry}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType('blog').entry('entry_uid').includePublishDetails().fetch();
   */
  includePublishDetails(): this {
    this._queryParams.include_publish_details = 'true';

    return this;
  }

  /**
   * @method includeTaxonomyTerms
   * @memberof Entry
   * @description Adds the names of the taxonomy terms to the entries.
   * @param {boolean} resolveFallback - Also look for the name in the fallback locales
   * @returns {Entry}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType('blog').entry('entry_uid').includeTaxonomyTerms().fetch();
   */
  includeTaxonomyTerms(resolveFallback = false): this {
    this._queryParams.include_taxonomy_terms = 'true';
    if (resolveFallback) this._queryParams.resolve_taxonomy_fallback = 'true';

    return this;
  }

  /**
   * @method includeRules
   * @memberof Entry
   * @description Adds the field visibility rules.
   * @returns {Entry}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType('blog').entry('entry_uid').includeRules().fetch();
   */
  includeRules(): this {
    this._queryParams.include_rules = 'true';

    return this;
  }

  /**
   * @method showErrors
   * @memberof Entry
   * @description Adds an `errors` list to the response when too many variants are requested. The API allows 5 by default.
   * @returns {Entry}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType('blog').entry('entry_uid').variants(['v1', 'v2']).showErrors().fetch();
   */
  showErrors(): this {
    this._queryParams.show_errors = 'true';

    return this;
  }

  /**
   * @method includeContentType
   * @memberof Entry
   * @description Include the details of the content type along with the entries details
   * @returns {Entry}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType(contentType_uid).entry(entry_uid).includeContentType().fetch();
   */
  includeContentType(): this {
    this._queryParams.include_content_type = 'true';

    return this;
  }

  /**
   * @method includeBranch
   * @memberof Entry
   * @description Includes the branch in result
   * @returns {Entry}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType(contentType_uid).entry(entry_uid).includeBranch().fetch();
   */
  includeBranch(): this {
    this._queryParams.include_branch = 'true';

    return this;
  }

  /**
   * @method locale
   * @memberof Entry
   * @description The entry published in the locale will be fetched
   * @returns {Entry}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType('contentTypeUid').entry('entryUid').locale('en-us').fetch();
   */
  locale(locale: string): this {
    this._queryParams.locale = locale;

    return this;
  }

  /**
   * @method fetch
   * @memberof Entry
   * @description Fetches the entry data on the basis of the entry uid
   * @returns {Promise<T>} Promise that resolves to the entry data
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType(contentType_uid).entry(entry_uid).fetch();
   */
  async fetch<T>(): Promise<T> {
    const getRequestOptions: any = { 
      params: this._queryParams,
      // Add contentTypeUid and entryUid to config for improved caching
      contentTypeUid: this._contentTypeUid,
      entryUid: this._entryUid
    };
    const variantHeaders = buildVariantRequestHeaders(this._variants, this._variantsBranch);
    if (variantHeaders) {
      getRequestOptions.headers = {
        ...getRequestOptions.headers,
        ...variantHeaders
      };
    }

    const response = await getData(this._client, this._urlPath, getRequestOptions);

    if (response.entry) return response.entry as T;

    return response;
  }

  /**
   * @method addParams
   * @memberof Entry
   * @description Adds a query parameter to the query.
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType("contentTypeUid").entry("entryUid").addParams({"key": "value"}).fetch()
   *
   * @returns {Entry}
   */
  addParams(paramObj: { [key: string]: string | number | string[] }): this {
    this._queryParams = { ...this._queryParams, ...paramObj };

    return this;
  }

  /**
   * @method except
   * @memberof Entry
   * @description Excludes specific field/fields of an entry
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType("contentTypeUid").entry("entryUid").except("fieldUID").fetch()
   *
   * @param {string} fieldUid - field uid to exclude
   * @param {string} referenceUid - UID of an included reference field, to choose fields of that entry instead
   * @returns {Entry} - returns Entry object for chaining method calls
   */
  except(fieldUid: string|string[], referenceUid = 'BASE'): this {
    if (Array.isArray(fieldUid)) {
      let i = 0;
      for (const uid of fieldUid) {
        this._queryParams[`except[${referenceUid}][${i}]`] = uid;
        i++;
      }
    } else {
      this._queryParams[`except[${referenceUid}][]`] = fieldUid;
    }

    return this;
  }

  /**
   * @method only
   * @memberof Entry
   * @description Selects specific field/fields of an entry
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType("contentTypeUid").entry("entryUid").only("fieldUID").fetch()
   *
   * @param {string} fieldUid - field uid to select
   * @param {string} referenceUid - UID of an included reference field, to choose fields of that entry instead
   * @returns {Entry} - returns Entry object for chaining method calls
   */
  only(fieldUid: string|string[], referenceUid = 'BASE'): this {
    if (Array.isArray(fieldUid)) {
      let i = 0;
      for (const uid of fieldUid) {
        this._queryParams[`only[${referenceUid}][${i}]`] = uid;
        i++;
      }
    } else {
      this._queryParams[`only[${referenceUid}][]`] = fieldUid;
    }
    return this;
  }

  /**
   * @method assetFields
   * @memberof Entry
   * @description Include specific asset fields in the response (CDA getEntry).
   * Use with asset_fields[]: user_defined_fields, embedded_metadata, ai_generated_metadata, visual_markups.
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType("contentTypeUid").entry("entryUid").assetFields("user_defined_fields", "embedded_metadata").fetch();
   *
   * @param {...string} fields - Asset field names to include (e.g. user_defined_fields, embedded_metadata, ai_generated_metadata, visual_markups)
   * @returns {Entry} - Returns the Entry instance for chaining.
   */
  assetFields(...fields: string[]): this {
    if (fields.length > 0) {
      this._queryParams['asset_fields[]'] = fields;
    }
    return this;
  }
}
