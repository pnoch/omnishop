import { expect, it, vi } from "vitest";
import { shoppingPhoto } from "../lib/shopping-photos";
import { findBestDeal } from "../lib/best-deal";
import { buildStoreProduct } from "../lib/store-product";
import {
  createStoreSearch,
  createStoreDetailLookup,
} from "../server/store-search";
import {
  mergeStoreResults,
  matchesStoreCategory,
  storeCategoriesFor,
  storeCategory,
  storeSearchParams,
  storeSearchRequest,
  matchingStoreLinks,
  isStoreAccessoryTitle,
  storeHosts,
  storeSource,
} from "../shared/store-search";

it("reuses only a validated store thumbnail in Saved and detail", () => {
  const key = "retail-baseus-usb-c-cable-1234567890123";
  const photo = "https://cdn.shopify.com/s/files/1/cable.jpg?width=180";
  expect(shoppingPhoto(key, photo)).toBe(photo);
  expect(
    shoppingPhoto(key, photo.replace("com/", "com.example.org/")),
  ).toBeUndefined();
  expect(shoppingPhoto("custom-item", photo)).toBeUndefined();
});

const row = {
  id: 1234567890123,
  title: "100W USB-C Cable",
  handle: "cable",
  available: true,
  price_min: "12.00",
  price_max: "18.50",
  image: "https://cdn.shopify.com/s/files/1/cable.jpg",
  url: "https://other.example/abc",
};
it("routes additional retail searches and preserves exact retailer product identity", async () => {
  expect(storeCategory("USB C hubs")).toBe("USB-C hub");
  expect(storeCategory("wireless headphones")).toBe("headphones");
  expect(storeCategory("coffee grinders")).toBe("coffee grinder");
  const [item] = await createStoreSearch(async () => response([row]))(
    "USB-C cable",
  );
  expect(item.store?.trackingKey).toBe(
    "retail-baseus-usb-c-cable-1234567890123",
  );
});
it.each([
  ["wireless keyboards", "wireless keyboard"],
  ["USB C adapters", "USB-C adapter"],
  ["french presses", "french press"],
  ["drip kettles", "drip kettle"],
  ["pour over", "pour over"],
  ["gaming headsets", "gaming headset"],
  ["microphones", "microphone"],
  ["pressure cookers", "pressure cooker"],
  ["cordless vacuums", "cordless vacuum"],
  ["monitor stands", "monitor stand"],
])("routes expanded retail category %s", (query, category) => {
  expect(storeCategory(query)).toBe(category);
});
it("accepts charging pads as wireless chargers without changing the requested category", async () => {
  const pad = {
    ...row,
    id: 7777777777777,
    title: "Qi2 Wireless Charging Pad",
    handle: "wireless-charging-pad",
    price_min: "39.99",
    price_max: "39.99",
    image: undefined,
  };
  const links = await createStoreSearch(async (url: string) =>
    new URL(url).hostname === "satechi.net"
      ? response([pad])
      : new Response(null, { status: 503 }),
  )("wireless charger");
  expect(links).toHaveLength(1);
  expect(links[0]?.store?.trackingKey).toBe(
    "retail-satechi-wireless-charger-7777777777777",
  );
});
it("routes added categories and expands verified allowlisted stores", () => {
  expect(storeCategory("USB-C charger")).toBe("USB-C charger");
  expect(storeCategory("fast USB C charger")).toBe("USB-C charger");
  expect(storeCategory("coffee scale")).toBe("coffee scale");
  expect(storeCategory("coffee mill")).toBe("coffee grinder");
  expect(storeCategory("food dehydrator")).toBe("food dehydrator");
  expect(storeCategory("bluetooth speaker")).toBe("speaker");
  expect(storeCategory("portable speaker")).toBe("speaker");
  expect(storeCategory("travel mug")).toBe("travel mug");
  expect(storeHosts.speaker).toContain("www.tribit.com");
  expect(storeHosts.speaker).toContain("www.jlab.com");
  expect(storeHosts["wireless keyboard"]).toContain("satechi.net");
  expect(storeHosts["wireless keyboard"]).toContain("www.melgeek.com");
  expect(storeHosts["wireless mouse"]).toContain("satechi.net");
  expect(storeHosts["mechanical keyboard"]).toContain("www.melgeek.com");
  expect(storeHosts["USB-C cable"]).toContain("www.ugreen.com");
  expect(storeHosts["USB-C charger"]).toContain("www.ugreen.com");
  expect(storeHosts["USB-C hub"]).toContain("www.ugreen.com");
  expect(storeHosts["power bank"]).toContain("www.ugreen.com");
  expect(storeHosts["docking station"]).toContain("www.ugreen.com");
  expect(storeHosts["wireless charger"]).toContain("www.ugreen.com");
  expect(storeHosts["USB-C hub"]).toContain("www.baseus.com");
  expect(storeHosts["docking station"]).toContain("www.baseus.com");
  expect(storeHosts["docking station"]).toContain("satechi.net");
  expect(storeHosts["USB-C charger"]).toContain("www.spigen.com");
  expect(storeHosts["wireless charger"]).toContain("www.spigen.com");
  expect(storeHosts["coffee grinder"]).toContain("www.hario-usa.com");
  expect(storeHosts["pour over"]).toContain("fellowproducts.com");
  expect(storeHosts["electric kettle"]).toContain("www.hario-usa.com");
  expect(storeHosts["coffee maker"]).toContain("www.hario.co.uk");
  expect(storeHosts["drip kettle"]).toContain("www.hario.co.uk");
  expect(storeHosts["wireless keyboard"]).toContain("www.keychron.uk");
  expect(storeHosts["mechanical keyboard"]).toContain("www.keychron.uk");
  expect(storeHosts["power bank"]).toContain("uk.baseus.com");
  expect(storeHosts["power bank"]).toContain("eu.baseus.com");
  expect(storeHosts["robot vacuum"]).toContain("uk.roborock.com");
  expect(storeHosts["robot vacuum"]).toContain("ca.roborock.com");
  expect(storeHosts["wireless keyboard"]).toContain("keychron.com.au");
  expect(storeHosts["wireless mouse"]).toContain("keychron.com.au");
  expect(storeHosts["power bank"]).toContain("baseus.com.au");
  expect(storeHosts["docking station"]).toContain("baseus.com.au");
  expect(storeHosts["USB-C adapter"]).toContain("baseus.com.au");
  expect(storeHosts["USB-C cable"]).toContain("ugreen.com.sg");
  expect(storeHosts["USB-C cable"]).toContain("spigen.com.sg");
  expect(storeHosts["USB-C charger"]).toContain("ugreen.com.sg");
  expect(storeHosts["USB-C charger"]).toContain("spigen.com.sg");
  expect(storeHosts["power bank"]).toContain("ugreen.com.sg");
  expect(storeHosts["docking station"]).toContain("ugreen.com.sg");
  expect(storeHosts["travel mug"]).toEqual(["fellowproducts.com"]);
  expect(storeCategory("air purifiers")).toBe("air purifier");
  expect(storeCategory("portable power station")).toBe("power station");
  expect(storeCategory("powerstrip")).toBe("power strip");
  expect(storeCategory("external SSD")).toBe("portable SSD");
  expect(storeCategory("portable monitors")).toBe("portable monitor");
  expect(storeCategory("travel router")).toBe("travel router");
  expect(storeHosts["air purifier"]).toEqual([
    "levoit.com",
    "levoit.co.uk",
    "levoit.ca",
  ]);
  expect(storeHosts["power station"]).toContain("us.ecoflow.com");
  expect(storeHosts["power station"]).toContain("ca.ecoflow.com");
  expect(storeHosts["power station"]).toContain("uk.ecoflow.com");
  expect(storeHosts["power station"]).toContain("eu.ecoflow.com");
  expect(storeHosts["power station"]).toContain("au.ecoflow.com");
  expect(storeHosts["power station"]).toContain("ca.jackery.com");
  expect(storeHosts["power station"]).toContain("au.jackery.com");
  expect(storeHosts["power strip"]).toEqual([
    "www.baseus.com",
    "baseus.com.au",
    "ugreen.com.sg",
  ]);
  expect(storeHosts["portable SSD"]).toEqual(["sabrent.com"]);
  expect(storeHosts["portable monitor"]).toEqual([
    "www.arzopa.com",
    "ca.arzopa.com",
  ]);
  expect(storeHosts["travel router"]).toEqual(["www.gl-inet.com"]);
  expect(storeSearchRequest("Levoit Core 300S").models).toContain(
    "levoit-core-300s",
  );
  expect(storeSearchRequest("Beryl AX").models).toContain("gl-inet-beryl-ax");
  expect(storeSearchRequest("Sabrent Rocket nano").models).toContain(
    "sabrent-rocket-nano",
  );
  expect(isStoreAccessoryTitle("Arzopa 14\" Portable Monitor Sleeve Bag")).toBe(
    true,
  );
  expect(isStoreAccessoryTitle("Thunderbolt 3 to M.2 NVMe SSD Enclosure")).toBe(
    true,
  );
  expect(storeCategory("electric toothbrush")).toBe("toothbrush");
  expect(storeCategory("dash cam")).toBe("dash camera");
  expect(storeCategory("monitor")).toBe("monitor");
  expect(storeCategory("portable monitor")).toBe("portable monitor");
  expect(storeCategory("monitor stand")).toBe("monitor stand");
  expect(storeSearchRequest("portable monitor").categories).toEqual([
    "portable monitor",
  ]);
  expect(storeCategory("humidifier")).toBe("humidifier");
  expect(storeCategory("blender")).toBe("blender");
  expect(storeCategory("smartwatch")).toBe("smartwatch");
  expect(storeHosts.earbuds).toContain("uk.soundcore.com");
  expect(storeHosts.earbuds).toContain("au.soundcore.com");
  expect(storeHosts.headphones).toContain("eu.soundcore.com");
  expect(storeHosts.speaker).toContain("ca.soundcore.com");
  expect(storeHosts["air fryer"]).toContain("instantpot.com");
  expect(storeHosts["pressure cooker"]).toContain("instantpot.com");
  expect(storeHosts.humidifier).toEqual([
    "levoit.com",
    "levoit.co.uk",
    "levoit.ca",
  ]);
  expect(storeHosts.toothbrush).toEqual(["burstoralcare.com"]);
  expect(storeHosts["water flosser"]).toEqual(["burstoralcare.com"]);
  expect(storeHosts.blender).toEqual(["www.blendtec.com"]);
  expect(storeHosts["dash camera"]).toEqual(["www.viofo.com"]);
  expect(storeHosts.smartwatch).toEqual(["kospet.com"]);
  expect(storeHosts.monitor).toEqual(["www.arzopa.com", "ca.arzopa.com"]);
  expect(storeSearchRequest("Soundcore Q30").models).toContain("soundcore-q30");
  expect(storeSearchRequest("KOSPET TANK T3").models).toContain(
    "kospet-tank-t3",
  );
  expect(storeSearchRequest("Instant Pot Duo 6QT").models).toContain(
    "instantpot-duo-6qt",
  );
  expect(isStoreAccessoryTitle("Water Flosser Tip Refill")).toBe(true);
  expect(isStoreAccessoryTitle("Total Blender Extended Warranty - 3 year")).toBe(
    true,
  );
  expect(
    isStoreAccessoryTitle("GPS Module for VIOFO A119M Pro Car Dash Camera"),
  ).toBe(true);
  expect(isStoreAccessoryTitle("Water Flosser Charging Cord")).toBe(true);
  expect(isStoreAccessoryTitle("Kids Standard Water Flosser Tip")).toBe(true);
  expect(isStoreAccessoryTitle("UV Toothbrush Sanitizer")).toBe(true);
  expect(isStoreAccessoryTitle("Summer Deal Mystery Box | Speaker")).toBe(true);
  expect(storeSource("retail-soundcore-uk-headphones-1")).toMatchObject({
    host: "uk.soundcore.com",
    countryCode: "GB",
    currency: "GBP",
  });
  expect(storeSource("retail-soundcore-ca-headphones-1")).toMatchObject({
    host: "ca.soundcore.com",
    countryCode: "CA",
    currency: "CAD",
  });
  expect(storeSource("retail-soundcore-au-speaker-1")).toMatchObject({
    host: "au.soundcore.com",
    countryCode: "AU",
    currency: "AUD",
  });
  expect(storeSource("retail-instantpot-pressure-cooker-1")).toMatchObject({
    host: "instantpot.com",
    countryCode: "US",
    currency: "USD",
  });
  expect(isStoreAccessoryTitle("Clara French Press Enhanced Filtration Mesh")).toBe(
    true,
  );
});
it("preserves regional power, purifier and monitor storefront identities", async () => {
  const stationRow = {
    ...row,
    id: 1400000000006,
    title: "EcoFlow RIVER 2 Pro Portable Power Station",
    handle: "river-2-pro",
    price_min: "499.00",
    price_max: "989.00",
  };
  const [station] = await createStoreSearch(async (url: string) =>
    new URL(url).hostname === "ca.ecoflow.com"
      ? response([stationRow], "CAD")
      : new Response(null, { status: 503 }),
  )("power station");
  expect(station?.store).toMatchObject({
    price: { min: 499, max: 989, currency: "CAD" },
    trackingKey: "retail-ecoflow-ca-power-station-1400000000006",
  });
  expect(buildStoreProduct(station!)?.listings[0]).toMatchObject({
    distributorId: "retail-ecoflow-ca",
    currency: "CAD",
  });
  const purifierRow = {
    ...row,
    id: 1400000000007,
    title: "Levoit Core 300S-P Smart Air Purifier",
    handle: "core-300s",
    price_min: "199.99",
    price_max: "199.99",
  };
  const [purifier] = await createStoreSearch(async (url: string) =>
    new URL(url).hostname === "levoit.ca"
      ? response([purifierRow], "CAD")
      : new Response(null, { status: 503 }),
  )("air purifier");
  expect(purifier?.store?.trackingKey).toBe(
    "retail-levoit-ca-air-purifier-1400000000007",
  );
  expect(storeSource(purifier!.store!.trackingKey!)).toMatchObject({
    host: "levoit.ca",
    country: "Canada",
    currency: "CAD",
  });
  expect(storeSource("retail-levoit-uk-air-purifier-1")).toMatchObject({
    host: "levoit.co.uk",
    country: "United Kingdom",
    currency: "GBP",
  });
  expect(storeSource("retail-ecoflow-au-power-station-1")).toMatchObject({
    host: "au.ecoflow.com",
    country: "Australia",
    currency: "AUD",
  });
  expect(storeSource("retail-ecoflow-eu-power-station-1")).toMatchObject({
    host: "eu.ecoflow.com",
    country: "Europe",
    currency: "EUR",
  });
});
it("uses verified category queries for storefronts that spell power strip together", async () => {
  const queries = new Map<string, string>();
  const stripRow = {
    ...row,
    id: 1400000000008,
    title: "Baseus PowerCombo Mini Power Strip AC+1U+3C 67W",
    handle: "powercombo-mini",
    price_min: "29.99",
    price_max: "29.99",
  };
  const [strip] = await createStoreSearch(async (url: string) => {
    const target = new URL(url);
    queries.set(target.hostname, target.searchParams.get("q") ?? "");
    return target.hostname === "www.baseus.com"
      ? response([stripRow], "USD")
      : new Response(null, { status: 503 });
  })("power strip");
  expect(queries.get("www.baseus.com")).toBe("powerstrip");
  expect(queries.get("baseus.com.au")).toBe("powerstrip");
  expect(queries.get("ugreen.com.sg")).toBe("power strip");
  expect(strip?.store?.trackingKey).toBe(
    "retail-baseus-power-strip-1400000000008",
  );
});
it("looks up added models on their verified storefronts", async () => {
  const requested = new Map<string, string>();
  const search = createStoreSearch(async (url: string) => {
    const target = new URL(url);
    requested.set(target.hostname, target.searchParams.get("q") ?? "");
    if (target.hostname === "sabrent.com")
      return response([
        {
          ...row,
          id: 1400000000009,
          title: "Rocket nano V2 External SSD",
          handle: "rocket-nano-v2",
          price_min: "399.99",
          price_max: "399.99",
        },
      ]);
    if (target.hostname === "www.gl-inet.com")
      return response([
        {
          ...row,
          id: 1400000000010,
          title: "Beryl AX (GL-MT3000) Pocket-sized Wi-Fi 6 Travel Router",
          handle: "gl-mt3000",
          price_min: "98.99",
          price_max: "98.99",
        },
      ]);
    return new Response(null, { status: 503 });
  });
  const [ssd] = await search.model("sabrent-rocket-nano");
  expect(ssd?.store?.trackingKey).toBe(
    "retail-sabrent-portable-ssd-1400000000009",
  );
  expect(requested.get("sabrent.com")).toBe("Rocket nano");
  const [router] = await search.model("gl-inet-beryl-ax");
  expect(router?.store?.trackingKey).toBe(
    "retail-gl-inet-travel-router-1400000000010",
  );
  expect(requested.get("www.gl-inet.com")).toBe("Beryl AX");
});
it("keeps regional storefront prices in their native currency", async () => {
  const regionalRow = {
    ...row,
    id: 1400000000003,
    title: "Hario V60 Drip Kettle AIR",
    handle: "v60-drip-kettle-air",
    price_min: "42.00",
    price_max: "42.00",
  };
  const search = createStoreSearch(async (url: string) =>
    new URL(url).hostname === "www.hario.co.uk"
      ? response([regionalRow], "GBP")
      : new Response(null, { status: 503 }),
  );
  const [item] = await search("drip kettle");
  expect(item?.store).toMatchObject({
    price: { min: 42, max: 42, currency: "GBP" },
    available: true,
    trackingKey: "retail-hario-uk-drip-kettle-1400000000003",
  });
  expect(item?.store?.usd).toBeUndefined();
  expect(storeSource("retail-hario-uk-drip-kettle-1400000000003")?.host).toBe(
    "www.hario.co.uk",
  );
  expect(buildStoreProduct(item!)?.listings[0]).toMatchObject({
    distributorId: "retail-hario-uk",
    price: 42,
    currency: "GBP",
  });
});

it("keeps Asia-Pacific storefront prices in AUD and SGD", async () => {
  const auRow = {
    ...row,
    id: 1400000000004,
    title: "Keychron J2 QMK Wireless Mechanical Keyboard",
    handle: "keychron-j2",
    price_min: "99.00",
    price_max: "99.00",
  };
  const searchAu = createStoreSearch(async (url: string) =>
    new URL(url).hostname === "keychron.com.au"
      ? response([auRow], "AUD")
      : new Response(null, { status: 503 }),
  );
  const [au] = await searchAu("wireless keyboard");
  expect(au?.store).toMatchObject({
    price: { min: 99, max: 99, currency: "AUD" },
    trackingKey: "retail-keychron-au-wireless-keyboard-1400000000004",
  });
  const sgRow = {
    ...row,
    id: 1400000000005,
    title: "100W USB-C Cable",
    handle: "cable-sg",
    price_min: "39.99",
    price_max: "39.99",
  };
  const sg = await createStoreSearch(async (url: string) =>
    new URL(url).hostname === "ugreen.com.sg"
      ? response([sgRow], "SGD")
      : new Response(null, { status: 503 }),
  )("USB-C cable");
  expect(sg[0]?.store).toMatchObject({
    price: { min: 39.99, max: 39.99, currency: "SGD" },
    trackingKey: "retail-ugreen-sg-usb-c-cable-1400000000005",
  });
  expect(buildStoreProduct(sg[0]!)?.listings[0]).toMatchObject({
    distributorId: "retail-ugreen-sg",
    price: 39.99,
    currency: "SGD",
  });
});

it("rejects placeholder storefront price ranges above the store feed cap", async () => {
  const [item] = await createStoreSearch(async () =>
    response([
      {
        ...row,
        id: 1400000000020,
        title: "Soundcore speaker",
        price_min: "89.99",
        price_max: "9999999.99",
      },
    ]),
  )("speaker");
  expect(item).toBeUndefined();
});

it("accepts large Shopify product feeds within the bounded feed cap", async () => {
  const [item] = await createStoreSearch(async () =>
    response([{ ...row, body: "x".repeat(600_000) }]),
  )("USB-C cable");
  expect(item?.title).toBe("100W USB-C Cable");
  expect(item?.store?.usd).toEqual({ min: 12, max: 18.5 });
});

it("routes new storefronts into their categories and exact model identities", async () => {
  const ugreenRow = {
    ...row,
    id: 1400000000001,
    title: "UGREEN Nexode 65W Charger with Retractable USB-C Cable",
    handle: "nexode-65w",
    price_min: "49.99",
    price_max: "59.99",
  };
  const ugreen = createStoreSearch(async (url: string) =>
    new URL(url).hostname === "www.ugreen.com"
      ? response([ugreenRow])
      : new Response(null, { status: 503 }),
  );
  const [charger] = await ugreen.model("ugreen-nexode-65w");
  expect(charger).toMatchObject({
    title: ugreenRow.title,
    url: "https://www.ugreen.com/products/nexode-65w",
    store: { usd: { min: 49.99, max: 59.99 } },
  });
  expect(charger?.store?.trackingKey).toBe(
    "retail-ugreen-usb-c-charger-1400000000001",
  );
  const tribitRow = {
    ...row,
    id: 1400000000002,
    title: "TRIBIT StormBox Blast 2 Portable Bluetooth Speaker",
    handle: "stormbox-blast-2",
    price_min: "299.99",
    price_max: "299.99",
  };
  const speakers = await createStoreSearch(async (url: string) =>
    new URL(url).hostname === "www.tribit.com"
      ? response([tribitRow])
      : new Response(null, { status: 503 }),
  )("speaker");
  expect(speakers).toHaveLength(1);
  expect(speakers[0]?.store?.trackingKey).toBe(
    "retail-tribit-speaker-1400000000002",
  );
  expect(
    (await ugreen.model("tribit-stormbox-blast-2")).length,
  ).toBe(0);
});

it("keeps accessory and comparison mentions out of exact model matches", async () => {
  const aiden = [
    "Aiden Precision Coffee Maker",
    "Aiden Precision Coffee Maker Shower Head",
    "Aiden Precision Coffee Maker, Thermal Carafe Lid",
    "Aiden Precision Coffee Maker Thermal Carafe + Lid",
    "Aiden Precision Coffee Maker Removable Water Tank",
  ].map((title, index) => ({
    ...row,
    id: 1200000000000 + index,
    title,
    handle: `aiden-${index}`,
  }));
  const roborock = [
    "Roborock S8 Robot Vacuum with Sonic Mop",
    "Roborock Saros 10 Robot Vacuum (Upgraded from S8 MaxV Ultra)",
  ].map((title, index) => ({
    ...row,
    id: 1300000000000 + index,
    title,
    handle: `roborock-${index}`,
  }));
  const fetcher = vi.fn(async (url: string) =>
    response(new URL(url).hostname === "fellowproducts.com" ? aiden : roborock),
  );
  const search = createStoreSearch(fetcher);
  expect((await search.model("fellow-aiden")).map((item) => item.title)).toEqual(
    ["Aiden Precision Coffee Maker"],
  );
  expect((await search.model("roborock-s8")).map((item) => item.title)).toEqual(
    ["Roborock S8 Robot Vacuum with Sonic Mop"],
  );
  const aidenLinks = aiden.map((item, index) => ({
    title: item.title,
    host: "fellowproducts.com",
    url: `https://fellowproducts.com/products/aiden-${index}`,
  }));
  expect(
    matchingStoreLinks(aidenLinks, "Fellow Aiden").map((item) => item.title),
  ).toEqual(["Aiden Precision Coffee Maker"]);
  const roborockLinks = roborock.map((item, index) => ({
    title: item.title,
    host: "us.roborock.com",
    url: `https://us.roborock.com/products/roborock-${index}`,
  }));
  expect(
    matchingStoreLinks(roborockLinks, "Roborock S8").map((item) => item.title),
  ).toEqual(["Roborock S8 Robot Vacuum with Sonic Mop"]);
  const jlabLinks = [
    "Epic Air ANC True Wireless Earbuds",
    "Epic Open Sport Air Conduction Wireless Earbuds",
  ].map((title, index) => ({
    title,
    host: "www.jlab.com",
    url: `https://www.jlab.com/products/epic-${index}`,
  }));
  expect(
    matchingStoreLinks(jlabLinks, "JLab Epic Air").map((item) => item.title),
  ).toEqual(["Epic Air ANC True Wireless Earbuds"]);
});

it("keeps variant words and mixed category results scoped to the requested model", () => {
  const jlab = [
    "GO Air POP True Wireless Earbuds",
    "GO Air Sport True Wireless Earbuds",
  ].map((title, index) => ({
    title,
    host: "www.jlab.com",
    url: `https://www.jlab.com/products/go-air-${index}`,
  }));
  expect(
    matchingStoreLinks(jlab, "JLab Go Air Pop").map((item) => item.title),
  ).toEqual(["GO Air POP True Wireless Earbuds"]);
  const keychron = [
    "Keychron K8 Wireless Mechanical Keyboard (UK ISO Layout)",
    "Keychron K8 Wireless Mechanical Keyboard",
  ].map((title, index) => ({
    title,
    host: "www.keychron.com",
    url: `https://www.keychron.com/products/k8-${index}`,
  }));
  expect(
    matchingStoreLinks(keychron, "Keychron K8 UK ISO").map(
      (item) => item.title,
    ),
  ).toEqual(["Keychron K8 Wireless Mechanical Keyboard (UK ISO Layout)"]);
  const mixed = [
    {
      title: "Keychron K8 Pro Wireless Mechanical Keyboard",
      host: "www.keychron.com",
      url: "https://www.keychron.com/products/k8-pro",
    },
    {
      title: "Keychron M3 Wireless Mouse",
      host: "www.keychron.com",
      url: "https://www.keychron.com/products/m3",
    },
  ];
  expect(
    matchingStoreLinks(
      mixed,
      "Keychron K8 Pro and wireless mouse",
      false,
      false,
      ["wireless mouse"],
      ["keychron-k8"],
    ).map((item) => item.title),
  ).toEqual([
    "Keychron K8 Pro Wireless Mechanical Keyboard",
    "Keychron M3 Wireless Mouse",
  ]);
});

it("recognizes verified direct-store models without category words", async () => {
  expect(storeSearchRequest("Keychron K8")).toEqual({
    categories: [],
    models: ["keychron-k8"],
  });
  expect(storeSearchRequest("Keychron K1")).toEqual({
    categories: [],
    models: ["keychron-k1"],
  });
  expect(storeSearchRequest("Fellow Clara")).toEqual({
    categories: [],
    models: ["fellow-clara"],
  });
  expect(storeSearchRequest("Tribit StormBox Blast 2")).toEqual({
    categories: [],
    models: ["tribit-stormbox-blast-2"],
  });
  expect(storeSearchRequest("UGREEN Nexode 65W")).toEqual({
    categories: [],
    models: ["ugreen-nexode-65w"],
  });
  expect(storeSearchRequest("MelGeek O2")).toEqual({
    categories: [],
    models: ["melgeek-o2"],
  });
  expect(storeSearchRequest("Fellow Carter")).toEqual({
    categories: [],
    models: ["fellow-carter"],
  });
  expect(storeSearchRequest("Keychron J2")).toEqual({
    categories: [],
    models: ["keychron-j2"],
  });
  expect(storeSearchRequest("Keychron G6")).toEqual({
    categories: [],
    models: ["keychron-g6"],
  });
  expect(storeSearchRequest("Keychron K8 wireless keyboard")).toEqual({
    categories: ["wireless keyboard"],
    models: [],
  });
  expect(storeSearchRequest("Keychron K8 and wireless mouse")).toEqual({
    categories: ["wireless mouse"],
    models: ["keychron-k8"],
  });
  expect(storeSearchRequest("https://example.org/keychron k8")).toEqual({
    categories: [],
    models: [],
  });
  expect(storeSearchParams([], ["keychron-k8"])).toEqual({
    models: ["keychron-k8"],
  });
  expect(
    storeSearchParams(["wireless mouse"], ["keychron-m3"]),
  ).toEqual({ category: "wireless mouse" });
  expect(matchesStoreCategory("Ode Brew Grinder Gen 2", "coffee grinder")).toBe(
    true,
  );
  const fetcher = vi.fn(async (url: string) => {
    const target = new URL(url);
    expect(target.hostname).toBe("www.jlab.com");
    expect(target.searchParams.get("q")).toBe("JLab Go Air");
    return response([
      {
        ...row,
        id: 9912345678901,
        title: "GO Air POP True Wireless Earbuds",
        handle: "go-air-pop",
        price_min: "19.99",
        price_max: "19.99",
      },
    ]);
  });
  const search = createStoreSearch(fetcher);
  const results = await search.model("jlab-go-air");
  expect(results).toHaveLength(1);
  expect(results[0]?.store?.trackingKey).toBe(
    "retail-jlab-earbuds-9912345678901",
  );
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it("routes combined shopping queries to multiple direct-store categories", () => {
  expect(storeCategoriesFor("wireless keyboard and mouse")).toEqual([
    "wireless mouse",
    "wireless keyboard",
  ]);
  expect(storeCategoriesFor("coffee maker and grinder")).toEqual([
    "coffee maker",
    "coffee grinder",
  ]);
  expect(storeCategory("wireless keyboard and mouse")).toBe("wireless mouse");
  expect(storeSearchParams(["wireless mouse"])).toEqual({
    category: "wireless mouse",
  });
  expect(
    storeSearchParams([
      "wireless mouse",
      "wireless keyboard",
      "wireless mouse",
    ]),
  ).toEqual({ categories: ["wireless mouse", "wireless keyboard"] });
});

it("merges multi-category results, dedupes and handles combined queries", () => {
  const keyboard = {
    title: "Wireless Keyboard",
    host: "www.keychron.com",
    url: "https://www.keychron.com/products/k",
    store: {
      trackingKey: "retail-keychron-wireless-keyboard-1",
      available: true,
      usd: { min: 50, max: 50 },
    },
  };
  const mouse = {
    title: "Wireless Mouse",
    host: "www.keychron.com",
    url: "https://www.keychron.com/products/m",
    store: {
      trackingKey: "retail-keychron-wireless-mouse-2",
      available: true,
      usd: { min: 30, max: 30 },
    },
  };
  const merged = mergeStoreResults([[keyboard, mouse], [keyboard]]);
  expect(merged.map((row) => row.title)).toEqual([
    "Wireless Keyboard",
    "Wireless Mouse",
  ]);
  expect(
    matchingStoreLinks(
      merged,
      "wireless keyboard and mouse",
      false,
      false,
      ["wireless mouse", "wireless keyboard"],
    ).map((row) => row.title),
  ).toEqual(["Wireless Keyboard", "Wireless Mouse"]);
  expect(
    matchingStoreLinks(
      merged,
      "keychron wireless keyboard and mouse",
      false,
      false,
      ["wireless mouse", "wireless keyboard"],
    ).map((row) => row.title),
  ).toEqual(["Wireless Keyboard", "Wireless Mouse"]);
  expect(
    matchingStoreLinks(
      merged,
      "keychron wireless mouse",
      false,
      false,
      ["wireless mouse"],
    ).map((row) => row.title),
  ).toEqual(["Wireless Mouse"]);
});

it("matches the requested category even when a title fits another category", async () => {
  const keyboard = {
    ...row,
    id: 8888888888888,
    title: "Keychron K8 Wireless Mechanical Keyboard",
    handle: "wireless-keyboard",
    price_min: "59.99",
    price_max: "82.49",
    image: undefined,
  };
  const links = await createStoreSearch(async (url: string) =>
    new URL(url).hostname === "www.keychron.com"
      ? response([keyboard])
      : new Response(null, { status: 503 }),
  )("wireless keyboard");
  expect(links).toHaveLength(1);
  expect(links[0]?.store?.trackingKey).toBe(
    "retail-keychron-wireless-keyboard-8888888888888",
  );
  expect(storeHosts["USB-C cable"]).toContain("www.nativeunion.com");
  expect(storeHosts["wireless charger"]).toContain("satechi.net");
  expect(storeHosts["electric kettle"]).toContain("cosori.com");
});
it("saves only validated prices and never assumes the cheapest variant is available", async () => {
  const [item] = await createStoreSearch(async () => response([row]))(
    "USB-C cable",
  );
  expect(item.store?.trackingKey).toBeTruthy();
  const { buildStoreProduct, storeProductId } =
    await import("../lib/store-product");
  const saved = buildStoreProduct(item);
  expect(saved?.id).toEqual(storeProductId(item));
  expect(saved?.listings[0]).toMatchObject({
    price: 12,
    stockStatus: "unknown",
    distributorId: "retail-baseus",
  });
  expect(
    buildStoreProduct({ ...item, url: "https://evil.example/products/cable" }),
  ).toBeNull();
  for (const [available, currency, stock] of [
    [true, "USD", "in_stock"],
    [false, "USD", "out_of_stock"],
    [true, "CAD", "in_stock"],
    [true, "GBP", "in_stock"],
  ] as const) {
    const [next] = await createStoreSearch(async () =>
      response([{ ...row, available, price_max: "12.00" }], currency),
    )("USB-C cable");
    const product = buildStoreProduct(next);
    expect(product?.listings[0]?.stockStatus).toBe(stock);
    expect(product?.listings[0]?.currency).toBe(currency);
    expect(
      findBestDeal(product?.listings ?? [], "Asia-Pacific", "USD"),
    ).toBeNull();
  }
});
function response(products: unknown[], currency = "USD") {
  return Response.json(
    { resources: { results: { products } } },
    { headers: { "set-cookie": `cart_currency=${currency}; path=/` } },
  );
}
it("shares concurrent lookups, fixes the origin and skips malformed records and accessories", async () => {
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    expect(init.redirect).toBe("error");
    if (new URL(url).hostname !== "www.baseus.com")
      return new Response(null, { status: 429 });
    return response([
      null,
      row,
      { ...row, handle: "../bad" },
      { ...row, handle: "clip", title: "Clips for USB-C cable" },
      { ...row, handle: "tray", title: "USB-C Cable Tray" },
      { ...row, handle: "rack", title: "USB-C Cable Rack" },
      row,
    ]);
  });
  const search = createStoreSearch(fetcher);
  const [a, b] = await Promise.all([
    search("USB-C cable"),
    search("USB-C cable"),
  ]);
  expect(a).toEqual(b);
  expect(a).toHaveLength(1);
  expect(a[0]).toMatchObject({
    url: "https://www.baseus.com/products/cable",
    store: { available: true, usd: { min: 12, max: 18.5 } },
  });
  expect(await search("USB-C cable")).toEqual(a);
  expect(fetcher).toHaveBeenCalledTimes(storeHosts["USB-C cable"].length);
});
it("suppresses unconfirmed currency, non-Shopify images and invalid price ranges", async () => {
  for (const currency of ["XYZ", "USD"]) {
    const search = createStoreSearch(async () =>
      response(
        [
          {
            ...row,
            title: "Robot Vacuum",
            price_min: currency === "USD" ? "99.00" : "12.00",
            price_max: currency === "USD" ? "99.00" : "12.00",
            available: false,
            image: "https://other.example/a",
          },
        ],
        currency,
      ),
    );
    const links = await search("robot vacuum");
    expect(links[0]?.store?.available).toBe(false);
    expect(links[0]?.store?.price).toEqual(
      currency === "USD"
        ? { min: 99, max: 99, currency: "USD" }
        : undefined,
    );
    expect(links[0]?.store?.usd).toEqual(
      currency === "USD" ? { min: 99, max: 99 } : undefined,
    );
    expect(links[0]?.store?.image).toBeUndefined();
  }
});
it("matches variants literally, including wattage, without sending user text to shops", async () => {
  expect(storeCategory("100W USBC cables")).toBe("USB-C cable");
  expect(storeCategory("https://example.org/robot vacuum")).toBeUndefined();
  const items = await createStoreSearch(async () => response([row]))(
    "USB-C cable",
  );
  const visible = Math.min(items.length, 6);
  expect(matchingStoreLinks(items, "100W USB C cable")).toHaveLength(visible);
  expect(matchingStoreLinks(items, "10W USB-C cable")).toHaveLength(0);
  expect(matchingStoreLinks(items, "best 100W USB-C cable")).toHaveLength(visible);
  expect(
    matchingStoreLinks(items, "only show cheaper 10W cables"),
  ).toHaveLength(0);
  expect(
    matchingStoreLinks(items, "only show cheaper 100W cables"),
  ).toHaveLength(visible);
});
it("reads product-page fallback only for the same product and supported currency", async () => {
  const model = "retail-jlab-headphones-987654321";
  const url = "https://www.jlab.com/products/wireless";
  const detail = {
    id: 987654321,
    title: "Wireless Headphones",
    handle: "wireless",
    available: false,
    price_min: 2400,
    price_max: 2400,
  };
  let fetched = "";
  const lookup = createStoreDetailLookup(async (target) => {
    fetched = target;
    return Response.json(detail, {
      headers: { "Set-Cookie": "cart_currency=USD; path=/" },
    });
  });
  expect(await lookup(model, url)).toMatchObject({
    price: 24,
    currency: "USD",
    stockStatus: "out_of_stock",
    url,
  });
  expect(
    await createStoreDetailLookup(async () =>
      Response.json(detail, {
        headers: { "Set-Cookie": "cart_currency=EUR; path=/" },
      }),
    )(model, url),
  ).toMatchObject({
    price: 24,
    currency: "EUR",
    stockStatus: "out_of_stock",
    url,
  });
  expect(fetched).toBe(`${url}.js`);
  for (const [hint, body, currency] of [
    [url, { ...detail, id: 987654322 }, "USD"],
    [url, detail, "XYZ"],
    ["https://evil.example/products/wireless", detail, "USD"],
  ] as const) {
    const bad = createStoreDetailLookup(async () =>
      Response.json(body, {
        headers: { "Set-Cookie": `cart_currency=${currency}; path=/` },
      }),
    );
    expect(await bad(model, hint)).toBeNull();
  }
  const rejected = vi.fn(async () => new Response(null, { status: 429 }));
  expect(await createStoreDetailLookup(rejected)(model, url)).toBeNull();
  expect(rejected).toHaveBeenCalledTimes(1);
  const blocked = vi.fn(async () =>
    Response.json(detail, {
      headers: { "Set-Cookie": "cart_currency=USD; path=/" },
    }),
  );
  expect(
    await createStoreDetailLookup(blocked)(
      model,
      "https://evil.example/products/wireless",
    ),
  ).toBeNull();
  expect(blocked).not.toHaveBeenCalled();
});
it("filters sold-out listings only when the shopper asked for in-stock items", () => {
  const rows = [1, 2, 3].map((min) => ({
    title: "coffee maker",
    host: "fellowproducts.com",
    url: `https://fellowproducts.com/products/p${min}`,
    store: { available: min !== 1, usd: { min, max: min } },
  }));
  expect(
    matchingStoreLinks(rows, "coffee maker", false, true).map(
      (r) => r.store?.usd?.min,
    ),
  ).toEqual([2, 3]);
  expect(matchingStoreLinks(rows, "coffee maker").map((r) => r.store?.usd?.min)).toEqual([
    2, 3, 1,
  ]);
});
it("ranks the cheapest available item across the full feed before limiting results", () => {
  const rows = [3, 9, 5, 7, 6, 4, 2, 1].map((min) => ({
    title: "coffee maker",
    host: "fellowproducts.com",
    url: `https://fellowproducts.com/products/p${min}`,
    store: { available: min !== 1, usd: { min, max: min } },
  }));
  expect(
    matchingStoreLinks(rows, "coffee maker", true).map(
      (r) => r.store?.usd?.min,
    ),
  ).toEqual([2, 3, 4, 5, 6, 7]);
});
