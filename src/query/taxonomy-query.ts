import { Query } from "./query";
import { HttpClient, getData } from '../http';
import { FindResponse } from "../common/types";

export class TaxonomyQuery extends Query {
  constructor(client: HttpClient) {
    super(client, {}, {}); // will need make changes to Query class so that CT uid is not mandatory
    this._client = client;
    this._urlPath = `/taxonomies/entries`;
  }
  /**
   * @method locale
   * @memberof TaxonomyQuery
   * @description Asks for the content in one locale.
   * @param {string} locale - Code of the locale
   * @returns {TaxonomyQuery}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.taxonomy().locale('fr-fr').where('taxonomies.color', TaxonomyQueryOperation.BELOW, 'red').find();
   */
  locale(locale: string): this {
    this._queryParams.locale = locale;

    return this;
  }

  /**
   * @method includeFallback
   * @memberof TaxonomyQuery
   * @description Falls back to the next locale when an item is not published in the requested one.
   * @returns {TaxonomyQuery}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.taxonomy().includeFallback().where('taxonomies.color', TaxonomyQueryOperation.BELOW, 'red').find();
   */
  includeFallback(): this {
    this._queryParams.include_fallback = 'true';

    return this;
  }

  /**
   * @method includeBranch
   * @memberof TaxonomyQuery
   * @description Adds the name of the branch.
   * @returns {TaxonomyQuery}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.taxonomy().includeBranch().where('taxonomies.color', TaxonomyQueryOperation.BELOW, 'red').find();
   */
  includeBranch(): this {
    this._queryParams.include_branch = 'true';

    return this;
  }

  /**
   * @method includeTaxonomyTerms
   * @memberof TaxonomyQuery
   * @description Adds the names of the taxonomy terms to the entries.
   * @param {boolean} resolveFallback - Also look for the name in the fallback locales
   * @returns {TaxonomyQuery}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.taxonomy().includeTaxonomyTerms().where('taxonomies.color', TaxonomyQueryOperation.BELOW, 'red').find();
   */
  includeTaxonomyTerms(resolveFallback = false): this {
    this._queryParams.include_taxonomy_terms = 'true';
    if (resolveFallback) this._queryParams.resolve_taxonomy_fallback = 'true';

    return this;
  }

  /**
   * @method variants
   * @memberof TaxonomyQuery
   * @description Asks for variants of the matching entries.
   * @param {string | string[]} variants - UIDs or aliases of the variants
   * @param {string} branchName - Branch of the variants
   * @returns {TaxonomyQuery}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.taxonomy().variants(['v1', 'v2']).where('taxonomies.color', TaxonomyQueryOperation.BELOW, 'red').find();
   */
  variants(variants: string | string[], branchName?: string): this {
    this._variants = Array.isArray(variants) ? variants.join(',') : variants;
    if (branchName) this._variantsBranch = branchName;

    return this;
  }

  /**
   * @method showErrors
   * @memberof TaxonomyQuery
   * @description Adds an `errors` list to the response when too many variants are requested. The API allows 5 by default.
   * @returns {TaxonomyQuery}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.taxonomy().variants(['v1', 'v2']).showErrors().where('taxonomies.color', TaxonomyQueryOperation.BELOW, 'red').find();
   */
  showErrors(): this {
    this._queryParams.show_errors = 'true';

    return this;
  }

  /**
   * @method find
   * @memberof TaxonomyQuery
   * @description Fetches the entries that match the query. Without a query, fetches all published taxonomies of the stack.
   * @returns {Promise<FindResponse<T>>}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const taxonomyQuery = stack.taxonomy();
   * const result = await taxonomyQuery.find();
   */
  override async find<T>(encode: boolean = false): Promise<FindResponse<T>> {
    if (Object.keys(this._parameters).length > 0) return super.find<T>(encode);

    const response = await getData(this._client, "/taxonomies", {
      params: this._queryParams,
    });

    return response as FindResponse<T>;
  }
};
