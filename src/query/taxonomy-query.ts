import { Query } from "./query";
import { AxiosInstance, getData } from "@contentstack/core";
import { FindResponse } from "../common/types";

export class TaxonomyQuery extends Query {
  constructor(client: AxiosInstance) {
    super(client, {}, {}); // will need make changes to Query class so that CT uid is not mandatory
    this._client = client;
    this._urlPath = `/taxonomies/entries`;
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
