import { AxiosInstance, getData } from '@contentstack/core';
import { Query } from '../query';
import { BaseQuery } from '../query';
import { FindResponse } from '../common/types';
import { buildVariantRequestHeaders, encodePathSegment, encodeQueryParams } from '../common/utils';
import { ErrorMessages } from '../common/error-messages';

export class Entries extends BaseQuery {
  private _contentTypeUid: string;

  constructor(client: AxiosInstance, contentTypeUid: string) {
    super();
    this._client = client;
    this._contentTypeUid = contentTypeUid;
    this._urlPath = `/content_types/${encodePathSegment(this._contentTypeUid)}/entries`;
    this._variants = '';
    this._variantsBranch = '';
  }

  /**
   * @method except
   * @memberof Entries
   * @description Excludes specific field/fields of an entry
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType("contentTypeUid").entry().except("fieldUID").find()
   *
   * @param {string} fieldUid - field uid to exclude
   * @returns {Entries} - returns Entries object for chaining method calls
   */
  except(fieldUid: string|string[]): this {
    if (Array.isArray(fieldUid)) {
      let i = 0;
      for (const uid of fieldUid) {
        this._queryParams[`except[BASE][${i}]`] = uid;
        i++;
      }
    } else {
      this._queryParams["except[BASE][]"] = fieldUid;
    }

    return this;
  }

  /**
   * @method includeBranch
   * @memberof Entries
   * @description Includes the branch in result
   * @returns {Entries}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType(contentType_uid).entry().includeBranch().find();
   */
  includeBranch(): Entries {
    this._queryParams.include_branch = 'true';

    return this;
  }

  /**
   * @method includeContentType
   * @memberof Entries
   * @description Include the details of the content type along with the entries details
   * @returns {Entries}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType(contentType_uid).entry().includeContentType().find();
   */
  includeContentType(): Entries {
    this._queryParams.include_content_type = 'true';

    return this;
  }

  /**
   * @method includeEmbeddedItems
   * @memberof Entries
   * @description Include Embedded Objects (Entries and Assets) along with entry/entries details.
   * @returns {Entries}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType(contentType_uid).entry().includeEmbeddedItems().find();
   */
  includeEmbeddedItems(): Entries {
    this._queryParams['include_embedded_items[]'] = 'BASE';

    return this;
  }

  /**
   * @method includeFallback
   * @memberof Entries
   * @description When an entry is not published in a specific language, content can be fetched from its fallback language
   * @returns {Entries}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType(contentType_uid).entry().includeFallback().find();
   */
  includeFallback(): Entries {
    this._queryParams.include_fallback = 'true';

    return this;
  }

  /**
   * @method includeMetadata
   * @memberof Entries
   * @description Include the metadata for getting metadata content for the entry.
   * @returns {Entries}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType(contentType_uid).entry().includeMetadata().find();
   */
  includeMetadata(): Entries {
    this._queryParams.include_metadata = 'true';

    return this;
  }

  /**
   * @method includeReference
   * @memberof Entries
   * @description To include the content of the referred entries in your response,
   * you need to use the include[] parameter and specify the UID of the reference field as value.
   * This function sets the include parameter to a reference field UID in the API request.
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const entries = stack.contentType("contentTypeUid").entry().includeReference("brand")
   * const result = await entries.find()
   *
   * @param {string} referenceFieldUid - UID of the reference field to include.
   * @returns {Entries} - Returns the Entries instance for chaining.
   */
  includeReference(...referenceFieldUid: (string | string[])[]): Entries {
    if (referenceFieldUid.length) {
      referenceFieldUid.forEach(value => {
        if (!Array.isArray(this._queryParams['include[]'])) {
          this._queryParams['include[]'] = [];
        }
        (this._queryParams['include[]'] as string[]).push(...(Array.isArray(value) ? value : [value]));
      });
    } else {
      console.error(ErrorMessages.INVALID_ARGUMENT_STRING_OR_ARRAY);
    }
    return this;
  }

  /**
   * @method includeReferenceContentTypeUID
   * @memberof Entries
   * @description This method also includes the content type UIDs of the referenced entries returned in the response.
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const entries = stack.contentType("contentTypeUid").entry().includeReferenceContentTypeUID()
   * const result = await entries.find()
   *
   * @returns {Entries} - Returns the Entries instance for chaining.
   */
  includeReferenceContentTypeUID(): Entries {
    this._queryParams.include_reference_content_type_uid = 'true';

    return this;
  }

  /**
   * @method includeSchema
   * @memberof Entries
   * @description Includes the schema of the content type along with the entries details.
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const entries = stack.contentType("contentTypeUid").entry().includeSchema()
   * const result = await entries.find()
   *
   * @returns {Entries} - Returns the Entries instance for chaining.
   */
  includeSchema(): Entries {
    this._queryParams.include_schema = 'true';

    return this;
  }

  /**
   * @method locale
   * @memberof Entries
   * @description The entries published in the locale will be fetched
   * @returns {Entries}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType("contentTypeUid").entry().locale('en-us').find();
   */
  locale(locale: string): Entries {
    this._queryParams.locale = locale;

    return this;
  }

  /**
   * @method only
   * @memberof Entries
   * @description Selects specific field/fields of an entry
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType("contentTypeUid").entry().only("fieldUID").find()
   *
   * @param {string} fieldUid - field uid to select
   * @returns {Entries} - returns Entries object for chaining method calls
   */
  only(fieldUid: string|string[]): this {
    if (Array.isArray(fieldUid)) {
      let i = 0;
      for (const uid of fieldUid) {
        this._queryParams[`only[BASE][${i}]`] = uid;
        i++;
      }
    } else {
      this._queryParams["only[BASE][]"] = fieldUid;
    }
    return this;
  }

  /**
   * @method query
   * @memberof Entries
   * @description Creates a query object for filtering entries
   * @param {object} queryObj - Optional query object to initialize the query
   * @returns {Query} Query instance for chaining query methods
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const query = stack.contentType("contentTypeUid").entry().query();
   */
  query(queryObj?: { [key: string]: any }) {
    if (queryObj) {
      return new Query(this._client, this._parameters, this._queryParams, this._variants, this._contentTypeUid, this._variantsBranch, queryObj);
    }

    return new Query(this._client, this._parameters, this._queryParams, this._variants, this._contentTypeUid, this._variantsBranch);
  }

  /**
   * @method variants
   * @memberof Entries
   * @description Stores the variant UID(s) and optional branch name, which are sent as the `x-cs-variant-uid` and `branch` headers on the request when find() is called.
   * @param {string | string[]} variants - Variant UID or UIDs
   * @param {string} [branchName] - Optional branch name sent as the `branch` header
   * @returns {Entries}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType('abc').entry().variants('xyz').find();
   * const resultWithBranch = await stack.contentType('abc').entry().variants('xyz', 'branch_name').find();
   */
  variants(variants: string | string[], branchName?: string): Entries {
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
   * @method assetFields
   * @memberof Entries
   * @description Include specific asset fields in the response (CDA getEntry/entries).
   * Use with asset_fields[]: user_defined_fields, embedded_metadata, ai_generated_metadata, visual_markups.
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType("contentTypeUid").entry().assetFields("user_defined_fields", "embedded_metadata").find();
   *
   * @param {...string} fields - Asset field names to include (e.g. user_defined_fields, embedded_metadata, ai_generated_metadata, visual_markups)
   * @returns {Entries} - Returns the Entries instance for chaining.
   */
  assetFields(...fields: string[]): this {
    if (fields.length > 0) {
      this._queryParams['asset_fields[]'] = fields;
    }
    return this;
  }

  /**
   * Override find method to include content type UID directly for better caching
   */
  override async find<T>(encode: boolean = false): Promise<FindResponse<T>> {
    let requestParams: { [key: string]: any } = this._queryParams;

    if (Object.keys(this._parameters).length > 0) {
      let queryParams = { ...this._parameters };
      
      if (encode) {
        queryParams = encodeQueryParams(queryParams);
      }
      
      requestParams = { ...this._queryParams, query: queryParams };
    }

    const getRequestOptions: any = { 
      params: requestParams,
      // Add contentTypeUid directly for improved caching
      contentTypeUid: this._contentTypeUid
    };

    const variantHeaders = buildVariantRequestHeaders(this._variants, this._variantsBranch);
    if (variantHeaders) {
      getRequestOptions.headers = {
        ...getRequestOptions.headers,
        ...variantHeaders
      };
    }
    const response = await getData(this._client, this._urlPath, getRequestOptions);

    return response as FindResponse<T>;
  }
}
