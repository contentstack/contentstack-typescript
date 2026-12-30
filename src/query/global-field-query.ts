import { BaseQuery } from './base-query';
import type { HttpClient } from '../http';

export class GlobalFieldQuery extends BaseQuery {

  constructor(client: HttpClient) {
    super();
    this._client = client;
    this._urlPath = '/global_fields';
  }
  /**
   * @method includeGlobalFieldSchema
   * @memberof GlobalFieldQuery
   * @description Adds the schema of nested global fields.
   * @returns {GlobalFieldQuery}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const result = await stack.globalField().includeGlobalFieldSchema().find();
   */
  includeGlobalFieldSchema(): this {
    this._queryParams.include_global_field_schema = 'true';

    return this;
  }

  /**
   * @method includeBranch
   * @memberof GlobalFieldQuery
   * @description Includes the _branch top-level key in the response
   * @returns {GlobalFieldQuery}
   * @example
   * import contentstack from '@contentstack/delivery-sdk'
   *
   * const stack = contentstack.stack({ apiKey: "apiKey", deliveryToken: "deliveryToken", environment: "environment" });
   * const globalFields = stack.globalField();
   * const result = await globalFields.includeBranch().find();
   */
  includeBranch(): GlobalFieldQuery {
    this._queryParams.include_branch = 'true';

    return this;
  }
}
