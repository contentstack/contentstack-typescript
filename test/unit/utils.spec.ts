import { buildVariantRequestHeaders, getHostforRegion, encodeQueryParams } from "../../src/common/utils";
import { Region } from "../../src/common/types";
import {
  DUMMY_URL,
  HOST_EU_REGION,
  HOST_AU_REGION,
  HOST_GCP_NA_REGION,
  HOST_URL,
  MOCK_CLIENT_OPTIONS,
  HOST_GCP_EU_REGION,
  HOST_AZURE_NA_REGION,
} from "../utils/constant";
import { httpClient, HttpClient } from '../../src/http';
import MockAdapter from "axios-mock-adapter";
import { regions } from "@contentstack/utils/dist/lib/assets/regions.json";

let client: HttpClient;
let mockClient: MockAdapter;

beforeAll(() => {
  client = httpClient(MOCK_CLIENT_OPTIONS);
  mockClient = new MockAdapter(client as any);
});

describe("Utils functions", () => {
  describe("getHostforRegion function", () => {
    it("should return the custom host when provided", () => {
      expect(getHostforRegion(Region.EU, "custom.example.com")).toBe("custom.example.com");
    });

    it("should match the region list of @contentstack/utils, aliases included", () => {
      for (const { id, alias, endpoints } of regions) {
        for (const name of [id, ...alias]) {
          expect(getHostforRegion(name)).toBe(endpoints.contentDelivery.replace("https://", ""));
        }
      }
    });

    it("should cover every value of the Region enum", () => {
      for (const region of Object.values(Region)) expect(getHostforRegion(region)).toMatch(/^[\w-]*cdn\.contentstack\./);
    });

    it("should throw for an unknown or empty region", () => {
      expect(() => getHostforRegion("mars")).toThrow("Invalid region: mars");
      expect(() => getHostforRegion("")).toThrow("Invalid region");
    });
  });

  describe("buildVariantRequestHeaders function", () => {
    it("should return variant and branch headers when both are provided", () => {
      expect(buildVariantRequestHeaders("variant1,variant2", "branch_name")).toEqual({
        "x-cs-variant-uid": "variant1,variant2",
        branch: "branch_name",
      });
    });

    it("should return only variant header when branch is not provided", () => {
      expect(buildVariantRequestHeaders("variant1")).toEqual({
        "x-cs-variant-uid": "variant1",
      });
    });

    it("should return undefined when neither variant nor branch is provided", () => {
      expect(buildVariantRequestHeaders("", "")).toBeUndefined();
      expect(buildVariantRequestHeaders("", undefined)).toBeUndefined();
    });
  });

  describe("encodeQueryParams function", () => {
    it("should encode special characters in strings", () => {
      const testParams = {
        simple: "hello world",
        special: "test & encode + me!",
        symbols: "hello@world.com?param=value",
        unicode: "café français",
      };

      const result = encodeQueryParams(testParams);

      expect(result).toEqual({
        simple: "hello%20world",
        special: "test%20%26%20encode%20%2B%20me!",
        symbols: "hello%40world.com%3Fparam%3Dvalue",
        unicode: "caf%C3%A9%20fran%C3%A7ais",
      });
    });

    it("should handle nested objects recursively", () => {
      const testParams = {
        title: "test & title",
        nested: {
          name: "John & Jane",
          deeply: {
            nested: "value + with & symbols",
          },
        },
      };

      const result = encodeQueryParams(testParams);

      expect(result).toEqual({
        title: "test%20%26%20title",
        nested: {
          name: "John%20%26%20Jane",
          deeply: {
            nested: "value%20%2B%20with%20%26%20symbols",
          },
        },
      });
    });

    it("should preserve non-string primitive values", () => {
      const testParams = {
        stringValue: "encode me",
        numberValue: 42,
        booleanTrue: true,
        booleanFalse: false,
        nullValue: null,
        undefinedValue: undefined,
      };

      const result = encodeQueryParams(testParams);

      expect(result).toEqual({
        stringValue: "encode%20me",
        numberValue: 42,
        booleanTrue: true,
        booleanFalse: false,
        nullValue: null,
        undefinedValue: undefined,
      });
    });

    it("should handle arrays correctly", () => {
      const testParams = {
        tags: ["tech & innovation", "development + coding"],
        categories: ["news", "tech"],
      };

      const result = encodeQueryParams(testParams);

      // Arrays are treated as objects and processed recursively
      expect(result.tags).toBeDefined();
      expect(result.categories).toBeDefined();
    });

    it("should handle empty objects and special values", () => {
      const testParams = {
        empty: {},
        nullValue: null,
        emptyString: "",
        whitespace: "   ",
      };

      const result = encodeQueryParams(testParams);

      expect(result).toEqual({
        empty: {},
        nullValue: null,
        emptyString: "",
        whitespace: "%20%20%20",
      });
    });
  });
});
