import { HttpClient, getData } from '../http';
import { encodePathSegment } from '../common/utils';
import { TermQuery } from '../query/term-query';
import { Term } from './term';

/**
 * @class Taxonomy
 * @description Represents a published taxonomy with methods to fetch taxonomy data and manage terms. Requires taxonomy_publish feature flag to be enabled.
 */
export class Taxonomy {
  private _client: HttpClient;
  private _taxonomyUid: string;
  private _urlPath: string;

  _queryParams: { [key: string]: string | number } = {};

  /**
   * @constructor
   * @param {HttpClient} client - The HTTP client instance
   * @param {string} taxonomyUid - The taxonomy UID
   */
  constructor(client: HttpClient, taxonomyUid: string) {
    this._client = client;
    this._taxonomyUid = taxonomyUid;
    this._urlPath = `/taxonomies/${encodePathSegment(this._taxonomyUid)}`;
  }

  /**
   * @method term
   * @memberof Taxonomy
   * @description Gets a specific term or creates a term query
   * @param {string} [uid] - Optional term UID. If provided, returns a Term instance. If not provided, returns a TermQuery instance.
   * @returns {Term | TermQuery}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * // Get a specific term
   * const term = stack.taxonomy('taxonomy_uid').term('term_uid');
   * // Get all terms
   * const termQuery = stack.taxonomy('taxonomy_uid').term();
   */
  term(uid: string): Term;
  term(): TermQuery;
  term(uid?: string): Term | TermQuery {
    if (uid) return new Term(this._client, this._taxonomyUid, uid);

    return new TermQuery(this._client, this._taxonomyUid);
  }

  /**
   * @method locale
   * @memberof Taxonomy
   * @description Asks for the taxonomy in one locale.
   * @param {string} locale - Code of the locale
   * @returns {Taxonomy}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.taxonomy('taxonomy_uid').locale('fr-fr').fetch();
   */
  locale(locale: string): this {
    this._queryParams.locale = locale;

    return this;
  }

  /**
   * @method includeFallback
   * @memberof Taxonomy
   * @description Falls back through the branch locale hierarchy when the taxonomy is not published in the requested locale.
   * @returns {Taxonomy}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.taxonomy('taxonomy_uid').includeFallback().fetch();
   */
  includeFallback(): Taxonomy {
    this._queryParams.include_fallback = 'true';

    return this;
  }

  /**
   * @method includeBranch
   * @memberof Taxonomy
   * @description Adds a _branch field to the response object.
   * @returns {Taxonomy}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.taxonomy('taxonomy_uid').includeBranch().fetch();
   */
  includeBranch(): Taxonomy {
    this._queryParams.include_branch = 'true';

    return this;
  }

  /**
   * @method param
   * @memberof Taxonomy
   * @description Adds a single query parameter to the request.
   * @param {string} key - The parameter key
   * @param {string | number} value - The parameter value
   * @returns {Taxonomy}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.taxonomy('taxonomy_uid').param('key', 'value').fetch();
   */
  param(key: string, value: string | number): Taxonomy {
    this._queryParams[key] = value;

    return this;
  }

  /**
   * @method addParams
   * @memberof Taxonomy
   * @description Adds multiple query parameters to the request.
   * @param {object} paramObj - The parameters to add
   * @returns {Taxonomy}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.taxonomy('taxonomy_uid').addParams({ key: 'value' }).fetch();
   */
  addParams(paramObj: { [key: string]: string | number }): Taxonomy {
    this._queryParams = { ...this._queryParams, ...paramObj };

    return this;
  }

  /**
   * @method fetch
   * @memberof Taxonomy
   * @description Fetches the taxonomy data by UID. Use param() or addParams() to pass locale or other query parameters.
   * @returns {Promise<T>}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.taxonomy('taxonomy_uid').fetch();
   * const localized = await stack.taxonomy('taxonomy_uid').param('locale', 'hi-in').fetch();
   */
  async fetch<T>(): Promise<T> {
    const response = await getData(this._client, this._urlPath, { params: this._queryParams });

    if (response.taxonomy) return response.taxonomy as T;

    return response;
  }
}
