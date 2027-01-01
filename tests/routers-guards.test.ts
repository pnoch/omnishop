import { beforeEach, describe, expect, it, vi } from "vitest";
import { appRouter } from "../server/routers";
import type { TrpcContext } from "../server/_core/context";
import { clearRateLimitsForTests } from "../server/rate-limit";
vi.hoisted(()=>vi.stubEnv('SPEND_BUDGET_PRODUCTS_SEARCHWEB','0'));

vi.mock("../server/db", () => ({
  getDb: vi.fn(async () => null),
  deleteUserById: vi.fn(async () => {}),
}));
vi.mock("../server/devices", () => ({
  assertDeviceAccess: vi.fn(async () => {}),
}));
vi.mock("../server/product-parse", () => ({
  parseProductText: vi.fn(async () => ({
    name: "Widget",
    modelNumber: "W1",
    brand: "B",
    category: "C",
    description: "",
  })),
}));
vi.mock("../server/fx", () => ({
  getFxRates: vi.fn(async () => ({ USD: 1, EUR: 0.9 })),
}));

function ctx(overrides: Partial<TrpcContext> = {}): TrpcContext {
  return {
    user: null,
    req: {
      protocol: "https",
      hostname: "localhost",
      headers: {},
      ip: "10.0.0.1",
      socket: { remoteAddress: "10.0.0.1" },
    } as unknown as TrpcContext["req"],
    res: { clearCookie: () => {} } as unknown as TrpcContext["res"],
    deviceId: null,
    ...overrides,
  };
}

function authedCtx(userId = 1, deviceId: string | null = "dev-1"): TrpcContext {
  return ctx({
    user: {
      id: userId,
      openId: `open-${userId}`,
      name: "Name",
      email: "n@x.com",
      loginMethod: "email",
      role: "user",
      emailVerified: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date("2026-01-02T03:04:05.000Z"),
    } as TrpcContext["user"],
    deviceId,
  });
}

beforeEach(() => {
  clearRateLimitsForTests();
});

it("restricts store searches to known categories and rate limits anonymous requests", async () => {
  const caller = appRouter.createCaller(ctx()).products;
  // @ts-expect-error Exercise untyped requests with an arbitrary destination.
  await expect(caller.searchStores({ category: "https://example.org" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  const stub = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 503 }));
  try {
    for (let i = 0; i < 10; i++)
      expect(await caller.searchStores({ category: "robot vacuum" })).toEqual([]);
    await expect(caller.searchStores({ category: "robot vacuum" })).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  } finally {
    stub.mockRestore();
  }
});

it("limits variant option lookups and ignores non-retail identities", async () => {
  const caller = appRouter.createCaller(ctx()).products;
  const stub = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 503 }));
  try {
    expect(await caller.storeOptions({ modelNumber: "CRS326" })).toBeNull();
    await expect(
      caller.storeOptions({ modelNumber: "retail-jlab-headphones-987654321", url: "x".repeat(2049) }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    for (let i = 0; i < 29; i++)
      expect(
        await caller.storeOptions({
          modelNumber: "retail-jlab-headphones-987654321",
          url: "https://www.jlab.com/products/wireless",
        }),
      ).toBeNull();
    await expect(
      caller.storeOptions({
        modelNumber: "retail-jlab-headphones-987654321",
        url: "https://www.jlab.com/products/wireless",
      }),
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  } finally {
    stub.mockRestore();
  }
});

it("accepts up to three store categories in one request and validates the list", async () => {
  const caller = appRouter.createCaller(ctx()).products;
  // @ts-expect-error Exercise untyped requests with an arbitrary destination.
  await expect(caller.searchStores({ categories: ["https://example.org"] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  await expect(caller.searchStores({ categories: ["coffee maker", "coffee grinder", "wireless mouse", "earbuds"] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  const stub = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 503 }));
  try {
    expect(
      await caller.searchStores({
        categories: ["coffee maker", "wireless keyboard", "wireless mouse"],
      }),
    ).toEqual([]);
  } finally {
    stub.mockRestore();
  }
});

it("accepts known store models in one request and validates the list", async () => {
  const caller = appRouter.createCaller(ctx()).products;
  // @ts-expect-error Exercise an untyped model identifier.
  await expect(caller.searchStores({ models: ["https://example.org"] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  await expect(caller.searchStores({ models: ["keychron-k8", "keychron-k2", "keychron-q1", "keychron-v1"] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  await expect(caller.searchStores({})).rejects.toMatchObject({ code: "BAD_REQUEST" });
  const stub = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 503 }));
  try {
    expect(await caller.searchStores({ models: ["keychron-k8"] })).toEqual([]);
  } finally {
    stub.mockRestore();
  }
});

describe('products.searchWeb',()=>{
  it('compares only recent exact in-stock distributor offers even without Brave',async()=>{
    const {setCachedPrice,clearPriceCacheForTests}=await import('../server/price-cache');
    const model='CRS326-24S+2Q+RM';
    const item={price:199,currency:'EUR',url:'https://www.getic.com/product/switch',stockStatus:'in_stock' as const,fetchedAt:Date.now()};
    try{
      await setCachedPrice('getic-gr',model,item);
      await setCachedPrice('linitx-uk',model,{...item,url:'https://linitx.com/p',currency:'GBP',fetchedAt:Date.now()-3600001});
      await setCachedPrice('server2u-my',model,{...item,url:'https://server2u.com.evil.org/p',currency:'MYR'});
      await setCachedPrice('getic-gr','CRS326-24G-2S+RM',{...item,price:99});
      await setCachedPrice('balticnetworks-us',model,{...item,url:'https://www.balticnetworks.com/products/p',currency:'USD',stockStatus:'out_of_stock'});
      await setCachedPrice('nasstore-eu',model,{...item,url:'https://nasstore.eu/product/p',fetchedAt:Date.now()+60000});
      const family=await appRouter.createCaller(ctx()).products.searchWeb({query:'CRS326'});
      expect(family.offers).toBeUndefined();
      const result=await appRouter.createCaller(ctx()).products.searchWeb({query:model});
      const caller=appRouter.createCaller(ctx());
      await expect(caller.products.cachedOffers({productId:'not-a-product'})).rejects.toMatchObject({code:'BAD_REQUEST'});
      expect(await caller.products.cachedOffers({productId:'mikrotik-crs326-24s'})).toEqual(result.offers);
      expect(result.offers?.map(x=>x.price)).toEqual([199]);
      expect(result.offers?.[0]).toMatchObject({productId:'mikrotik-crs326-24s',distributorId:'getic-gr'});
    }finally{clearPriceCacheForTests()}
  });
  it('rejects URLs, likely VINs and oversized requests before provider access',async()=>{
    const caller=appRouter.createCaller(ctx());
    for(const query of ['https://example.com','parts YV1AB123456789012','x'.repeat(201)]){
      await expect(caller.products.searchWeb({query})).rejects.toMatchObject({code:'BAD_REQUEST'});
    }
  });
  it('allows guest searches with bounded requests and no API access by default',async()=>{
    const caller=appRouter.createCaller(ctx());
    for(let i=0;i<5;i++)expect(await caller.products.searchWeb({query:'Volvo ERAD'})).toMatchObject({kind:'disabled'});
    await expect(caller.products.searchWeb({query:'Volvo ERAD'})).rejects.toMatchObject({code:'TOO_MANY_REQUESTS'});
  });
});

describe("auth.me", () => {
  it("returns null for a signed-out caller", async () => {
    expect(await appRouter.createCaller(ctx()).auth.me()).toBeNull();
  });

  it("maps the authenticated user without leaking secrets", async () => {
    const me = await appRouter.createCaller(authedCtx(7)).auth.me();
    expect(me).toEqual({
      id: 7,
      openId: "open-7",
      name: "Name",
      email: "n@x.com",
      loginMethod: "email",
      lastSignedIn: "2026-01-02T03:04:05.000Z",
      emailVerified: true,
    });
    expect(me).not.toHaveProperty("passwordHash");
    expect(me).not.toHaveProperty("role");
  });

  it("reports a missing lastSignedIn as null", async () => {
    const caller = appRouter.createCaller(
      ctx({
        user: {
          id: 8,
          openId: "open-8",
          lastSignedIn: null,
        } as unknown as TrpcContext["user"],
      }),
    );
    expect((await caller.auth.me())?.lastSignedIn).toBeNull();
  });
});

describe("device-scoped router guards", () => {
  it("rejects notifications.uploadConfig without a device id", async () => {
    const caller = appRouter.createCaller(authedCtx(1, null));
    await expect(
      caller.notifications.uploadConfig({
        alerts: [],
        stockWatches: [],
        dateReminders: [],
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST", message: "Missing device id" });
  });

  it("rejects notifications.pull without a device id", async () => {
    const caller = appRouter.createCaller(authedCtx(1, null));
    await expect(caller.notifications.pull({})).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Missing device id",
    });
  });

  it("rejects registerPushToken without a device id", async () => {
    const caller = appRouter.createCaller(authedCtx(1, null));
    await expect(
      caller.notifications.registerPushToken({ token: "t", platform: "ios" }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Missing device id",
    });
  });

  it("rejects a malformed web push subscription", async () => {
    const caller = appRouter.createCaller(authedCtx());
    await expect(
      caller.notifications.registerPushToken({
        token: "not-json",
        platform: "web",
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Invalid web push subscription",
    });
  });

  it("rejects a web push subscription to a non-push endpoint", async () => {
    const caller = appRouter.createCaller(authedCtx());
    await expect(
      caller.notifications.registerPushToken({
        token: JSON.stringify({ endpoint: "http://169.254.169.254/latest/" }),
        platform: "web",
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Unsupported push endpoint",
    });
  });
});

describe("public data routers", () => {
  it("serves FX rates", async () => {
    const res = await appRouter.createCaller(ctx()).fx.get();
    expect(res).toEqual({ USD: 1, EUR: 0.9 });
  });

  it("parses a product from raw text", async () => {
    const res = await appRouter
      .createCaller(ctx())
      .products.parse({ raw: "MikroTik CRS804" });
    expect(res.product).toMatchObject({ name: "Widget", modelNumber: "W1" });
  });
});

describe("destructive + validation guards", () => {
  it("deletes the account only when confirmed", async () => {
    const res = await appRouter
      .createCaller(authedCtx(1))
      .auth.deleteAccount({ confirm: "DELETE" });
    expect(res).toEqual({ success: true });
    await expect(
      appRouter
        .createCaller(authedCtx(2))
        .auth.deleteAccount({ confirm: "nope" as never }),
    ).rejects.toBeTruthy();
  });

  it("rejects unserializable sync data at validation", async () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    await expect(
      appRouter.createCaller(authedCtx(1)).sync.push({
        items: [
          {
            collection: "watchlist",
            id: "p1",
            data: circular,
            updatedAt: 1,
            deletedAt: null,
          },
        ],
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
