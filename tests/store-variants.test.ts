import { expect, it } from "vitest";
import {
  createStoreDetailLookup,
  createStoreOptionsLookup,
} from "../server/store-search";
import {
  buildStoreProduct,
  storeParentItem,
  storeProductId,
  storeSnapshot,
  storeVariantLink,
} from "../lib/store-product";
import {
  storeIdentity,
  storeVariantKey,
} from "../shared/store-search";

const source = "retail-jlab-headphones-987654321";
const variantId = "555000111222333";
const variantKey = `${source}-v${variantId}`;
const productUrl = "https://www.jlab.com/products/wireless";
const variantUrl = `${productUrl}?variant=${variantId}`;

const detail = {
  id: 987654321,
  title: "Wireless Headphones",
  handle: "wireless",
  available: true,
  price_min: 1999,
  price_max: 2499,
  variants: [
    {
      id: Number(variantId),
      title: "Black",
      sku: "JB-1",
      available: false,
      price: 1999,
      weight: 454,
    },
    {
      id: 666000111222333,
      title: "White",
      sku: "JB-2",
      available: true,
      price: 2499,
      weight: 458,
    },
    {
      id: -1,
      title: "Broken",
      available: true,
      price: 1,
    },
  ],
};

function response(body: unknown, currency = "USD") {
  return Response.json(body, {
    headers: { "Set-Cookie": `cart_currency=${currency}; path=/` },
  });
}

it("parses stable parent and variant retail identities", () => {
  expect(storeIdentity(source)).toMatchObject({
    productId: "987654321",
    source: { distributorId: "retail-jlab" },
  });
  expect(storeIdentity(variantKey)).toMatchObject({
    productId: "987654321",
    variantId,
    source: { distributorId: "retail-jlab" },
  });
  expect(storeVariantKey(source, variantId)).toBe(variantKey);
  expect(storeVariantKey(variantKey, "123")).toBeUndefined();
  expect(storeVariantKey(source, "0")).toBeUndefined();
  expect(storeIdentity(`${source}-vabc`)).toBeUndefined();
  expect(storeIdentity(`${source}-v99999999999999999`)).toBeUndefined();
});

it("accepts only canonical variant URLs and keeps the parent unchanged", () => {
  const item = {
    title: "Wireless Headphones",
    host: "www.jlab.com",
    url: productUrl,
    store: {
      trackingKey: source,
      available: true,
      usd: { min: 19.99, max: 24.99 },
      fetchedAt: Date.now(),
    },
  };
  expect(buildStoreProduct(item)?.retailVariant).toBeUndefined();
  expect(
    storeProductId({
      ...item,
      url: variantUrl,
      store: { ...item.store, trackingKey: variantKey },
    }),
  ).toBe(variantKey);
  expect(
    storeProductId({
      ...item,
      url: productUrl,
      store: { ...item.store, trackingKey: variantKey },
    }),
  ).toBeNull();
  expect(
    storeProductId({
      ...item,
      url: `${productUrl}?variant=666000111222333`,
      store: { ...item.store, trackingKey: variantKey },
    }),
  ).toBeNull();
  expect(
    storeProductId({
      ...item,
      url: variantUrl,
      store: { ...item.store, trackingKey: source },
    }),
  ).toBeNull();
});

it("creates an exact variant WebLink and saved product with its own identity", () => {
  const now = Date.now();
  const item = {
    title: "Wireless Headphones",
    host: "www.jlab.com",
    url: productUrl,
    store: {
      trackingKey: source,
      available: true,
      usd: { min: 19.99, max: 24.99 },
      fetchedAt: now,
      variant: undefined,
    },
  };
  const link = storeVariantLink(
    item,
    {
      id: variantId,
      title: "Black",
      sku: "JB-1",
      price: 19.99,
      available: false,
    },
    now,
  );
  expect(link).toMatchObject({
    url: variantUrl,
    store: {
      trackingKey: variantKey,
      available: false,
      usd: { min: 19.99, max: 19.99 },
      variant: { id: variantId, title: "Black", sku: "JB-1" },
    },
  });
  expect(storeSnapshot(link!)).toMatchObject({
    price: 19.99,
    stockStatus: "out_of_stock",
    url: variantUrl,
  });
  const saved = buildStoreProduct(link!);
  expect(saved).toMatchObject({
    id: variantKey,
    modelNumber: variantKey,
    name: "Wireless Headphones – Black",
    retailVariant: { id: variantId, title: "Black", sku: "JB-1" },
    listings: [
      {
        distributorId: "retail-jlab",
        productId: variantKey,
        price: 19.99,
        stockStatus: "out_of_stock",
        url: variantUrl,
      },
    ],
  });
  expect(
    storeVariantLink(item, {
      id: variantId,
      title: "Black",
      price: 0,
      available: true,
    }),
  ).toBeNull();
  expect(
    buildStoreProduct({
      ...item,
      url: variantUrl,
      store: {
        ...item.store,
        trackingKey: variantKey,
        usd: { min: 19.99, max: 19.99 },
      },
    }),
  ).toBeNull();
});

it("recovers the parent store link from saved parent and variant products", () => {
  const now = Date.now();
  const parent = buildStoreProduct({
    title: "Wireless Headphones",
    host: "www.jlab.com",
    url: productUrl,
    store: {
      trackingKey: source,
      available: true,
      usd: { min: 19.99, max: 24.99 },
      fetchedAt: now,
    },
  })!;
  const variant = buildStoreProduct({
    title: "Wireless Headphones",
    host: "www.jlab.com",
    url: variantUrl,
    store: {
      trackingKey: variantKey,
      available: false,
      usd: { min: 19.99, max: 19.99 },
      fetchedAt: now,
      variant: { id: variantId, title: "Black", sku: "JB-1" },
    },
  })!;
  const parentItem = storeParentItem(parent);
  expect(parentItem).toMatchObject({
    host: "www.jlab.com",
    url: productUrl,
    store: { trackingKey: source },
  });
  const variantItem = storeParentItem(variant);
  expect(variantItem).toMatchObject({
    host: "www.jlab.com",
    url: productUrl,
    store: { trackingKey: source },
  });
  expect(
    storeParentItem({
      ...parent,
      listings: [{ ...parent.listings[0]!, url: "https://www.jlab.com/cart" }],
    }),
  ).toBeNull();
});

it("keeps the parent name clean when switching from a saved variant", () => {
  const now = Date.now();
  const parentItem = {
    title: "Wireless Headphones",
    host: "www.jlab.com",
    url: productUrl,
    store: {
      trackingKey: source,
      available: true,
      usd: { min: 19.99, max: 24.99 },
      fetchedAt: now,
    },
  };
  const black = buildStoreProduct(
    storeVariantLink(
      parentItem,
      { id: variantId, title: "Black", sku: "JB-1", price: 19.99, available: true },
      now,
    )!,
  )!;
  expect(black.name).toBe("Wireless Headphones – Black");
  const recoveredParent = storeParentItem(black)!;
  expect(recoveredParent.title).toBe("Wireless Headphones");
  const blueId = "666000111222333";
  const blue = buildStoreProduct(
    storeVariantLink(
      recoveredParent,
      { id: blueId, title: "Blue", price: 24.99, available: true },
      now,
    )!,
  )!;
  const direct = buildStoreProduct(
    storeVariantLink(
      parentItem,
      { id: blueId, title: "Blue", price: 24.99, available: true },
      now,
    )!,
  )!;
  expect(blue.name).toBe("Wireless Headphones – Blue");
  expect(blue.id).toBe(direct.id);
  expect(blue.listings[0]?.url).toBe(direct.listings[0]?.url);
});

it("reads variant-specific price and availability from the seller detail", async () => {
  const lookup = createStoreDetailLookup(async (target) => {
    expect(target).toBe(`${productUrl}.js`);
    return response(detail);
  });
  expect(await lookup(source, productUrl)).toMatchObject({
    price: 19.99,
    stockStatus: "unknown",
    url: productUrl,
  });
  expect(await lookup(variantKey, variantUrl)).toMatchObject({
    price: 19.99,
    stockStatus: "out_of_stock",
    url: variantUrl,
  });
  expect(await lookup(`${source}-v666000111222333`, `${productUrl}?variant=666000111222333`)).toMatchObject({
    price: 24.99,
    stockStatus: "in_stock",
    url: `${productUrl}?variant=666000111222333`,
  });
  for (const [model, hint] of [
    [`${source}-v404`, `${productUrl}?variant=404`],
    [variantKey, productUrl],
    [variantKey, `${productUrl}?variant=666000111222333`],
    [variantKey, `${productUrl}?variant=${variantId}&x=1`],
    [source, variantUrl],
  ] as const) {
    expect(await lookup(model, hint)).toBeNull();
  }
  expect(
    await createStoreDetailLookup(async () => response(detail, "EUR"))(
      variantKey,
      variantUrl,
    ),
  ).toMatchObject({
    price: 19.99,
    currency: "EUR",
    stockStatus: "out_of_stock",
    url: variantUrl,
  });
  expect(
    await createStoreDetailLookup(async () => response(detail, "XYZ"))(
      variantKey,
      variantUrl,
    ),
  ).toBeNull();
  expect(
    await createStoreDetailLookup(async () =>
      response({ ...detail, id: 987654322 }),
    )(variantKey, variantUrl),
  ).toBeNull();
});

it("keeps EUR parent and variant prices in EUR", () => {
  const now = Date.now();
  const item = {
    title: "Wireless Headphones",
    host: "www.jlab.com",
    url: productUrl,
    store: {
      trackingKey: source,
      available: true,
      price: { min: 19.99, max: 24.99, currency: "EUR" },
      fetchedAt: now,
    },
  };
  const link = storeVariantLink(
    item,
    {
      id: variantId,
      title: "Black",
      price: 19.99,
      currency: "EUR",
      available: true,
    },
    now,
  );
  expect(link?.store).toMatchObject({
    price: { min: 19.99, max: 19.99, currency: "EUR" },
    trackingKey: variantKey,
  });
  expect(link?.store?.usd).toBeUndefined();
  expect(buildStoreProduct(link!)).toMatchObject({
    listings: [
      expect.objectContaining({
        distributorId: "retail-jlab",
        price: 19.99,
        currency: "EUR",
      }),
    ],
  });
});

it("loads bounded variant options in the store currency and skips malformed records", async () => {
  let fetched = "";
  const lookup = createStoreOptionsLookup(async (target) => {
    fetched = target;
    return response(detail);
  });
  const options = await lookup(source, productUrl);
  expect(fetched).toBe(`${productUrl}.js`);
  expect(options).toMatchObject({
    fetchedAt: expect.any(Number),
    currency: "USD",
    variants: [
      {
        id: variantId,
        title: "Black",
        sku: "JB-1",
        price: 19.99,
        currency: "USD",
        available: false,
        weightKg: 0.454,
      },
      {
        id: "666000111222333",
        title: "White",
        sku: "JB-2",
        price: 24.99,
        currency: "USD",
        available: true,
        weightKg: 0.458,
      },
    ],
  });
  expect(await lookup(variantKey, variantUrl)).toBeNull();
  expect(await lookup(source, "https://evil.example/products/wireless")).toBeNull();
  expect(
    await createStoreOptionsLookup(async () => response(detail, "EUR"))(
      source,
      productUrl,
    ),
  ).toMatchObject({
    currency: "EUR",
    variants: [{ currency: "EUR" }, { currency: "EUR" }],
  });
  expect(
    await createStoreOptionsLookup(async () => response(detail, "XYZ"))(
      source,
      productUrl,
    ),
  ).toBeNull();
  expect(
    await createStoreOptionsLookup(async () =>
      response({ ...detail, handle: "other" }),
    )(source, productUrl),
  ).toBeNull();
  expect(
    await createStoreOptionsLookup(async () =>
      response({ ...detail, variants: [] }),
    )(source, productUrl),
  ).toBeNull();
});
