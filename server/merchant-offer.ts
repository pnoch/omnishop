import { load } from "cheerio";
import { z } from "zod";
import { isPlausiblePrice } from "../shared/const";
import {
  fetchPinned,
  readCapped,
  resolvePublicAddresses,
} from "./product-parse";

export function balticProductUrl(url: string) {
  return /^https:\/\/www\.balticnetworks\.com\/products\/[a-z0-9-]+$/.test(url);
}

const product = z.object({
  "@type": z.literal("Product"),
  sku: z.string(),
  name: z.string(),
  offers: z.object({
    "@type": z.literal("Offer"),
    price: z.union([z.number(), z.string().regex(/^\d+(?:\.\d{1,2})?$/)]),
    priceCurrency: z.literal("USD"),
    availability: z.string().regex(/^https?:\/\/schema\.org\/InStock$/),
    url: z.string(),
    priceValidUntil: z.iso.date().optional(),
    itemCondition: z
      .string()
      .regex(/^https?:\/\/schema\.org\/NewCondition$/)
      .optional(),
  }),
});

export function parseBalticOffer(
  html: string,
  url: string,
  model: string,
  now: number,
) {
  const $ = load(html);
  const products: unknown[] = [];
  for (const script of $('script[type="application/ld+json"]')) {
    const text = $(script).text();
    if (text.length > 100000) return null;
    try {
      const data: unknown = JSON.parse(text);
      if (
        typeof data === "object" &&
        data &&
        "@type" in data &&
        data["@type"] === "Product"
      )
        products.push(data);
    } catch {
      return null;
    }
  }
  if (products.length !== 1) return null;
  const parsed = product.safeParse(products[0]);
  if (!parsed.success) return null;
  const { sku, name, offers } = parsed.data;
  if (
    sku.toLowerCase() !== model.toLowerCase() ||
    !name.toLowerCase().split(/\s+/).includes(model.toLowerCase())
  )
    return null;
  const price = Number(offers.price);
  if (
    !isPlausiblePrice(price) ||
    (offers.priceValidUntil &&
      offers.priceValidUntil < new Date(now).toISOString().slice(0, 10))
  )
    return null;
  if (
    offers.url !== url &&
    !(
      offers.url.startsWith(url + "?") &&
      /^\?variant=\d+$/.test(offers.url.slice(url.length))
    )
  )
    return null;
  return {
    price,
    currency: offers.priceCurrency,
    stockStatus: "in_stock" as const,
    url: offers.url,
    fetchedAt: now,
    distributorId: "balticnetworks-us",
    modelNumber: model,
  };
}

let nextCheck = 0;
export async function checkBalticOffer(url: string, model: string) {
  if (!balticProductUrl(url) || Date.now() < nextCheck) return null;
  nextCheck = Date.now() + 3000;
  const signal = AbortSignal.timeout(2400);
  const pinned = await resolvePublicAddresses("www.balticnetworks.com");
  if (!pinned || signal.aborted) return null;
  const response = await fetchPinned(
    url,
    { signal, redirect: "error", headers: { Accept: "text/html" } },
    pinned,
  );
  if (
    response.status !== 200 ||
    !response.headers.get("content-type")?.startsWith("text/html")
  ) {
    if (response.status === 403 || response.status === 429)
      nextCheck = Date.now() + 120000;
    await response.body?.cancel();
    return null;
  }
  const html = await readCapped(response, 1600000);
  return html ? parseBalticOffer(html, url, model, Date.now()) : null;
}
