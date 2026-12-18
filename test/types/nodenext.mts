import contentstack, { Region, Policy, type BaseEntry, type Stack } from '@contentstack/delivery-sdk';

const stack: Stack = contentstack.stack({
  apiKey: 'YOUR_API_KEY',
  deliveryToken: 'YOUR_DELIVERY_TOKEN',
  environment: 'test',
  region: Region.EU,
});

declare const entry: BaseEntry;
const uid: string = entry.uid;
const policy: Policy = Policy.IGNORE_CACHE;

// These assignments must fail if the declarations retain their types.
// @ts-expect-error Stack is not a symbol.
const invalidStack: symbol = stack;
// @ts-expect-error Entry UIDs are strings.
const invalidUid: number = entry.uid;

export { uid, policy, invalidStack, invalidUid };
