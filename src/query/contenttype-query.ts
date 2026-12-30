import { BaseQuery } from './base-query';
import type { HttpClient } from '../http';

export class ContentTypeQuery extends BaseQuery {
  constructor(client: HttpClient) {
    super();
    this._client = client;
    this._urlPath = '/content_types';
  }

  /**
   * @method includeGlobalFieldSchema
   * @memberof ContentTypeQuery
   * @description Includes the global field schema in the content type response
   * @returns {ContentTypeQuery}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const contentTypeQuery = stack.contentType();
   * const result = await contentTypeQuery.includeGlobalFieldSchema().find();
   */
  includeGlobalFieldSchema(): this {
    this._queryParams.include_global_field_schema = 'true';

    return this;
  }

  /**
   * @method includeBranch
   * @memberof ContentTypeQuery
   * @description Adds the name of the branch.
   * @returns {ContentTypeQuery}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.contentType().includeBranch().find();
   */
  includeBranch(): this {
    this._queryParams.include_branch = 'true';

    return this;
  }
}
