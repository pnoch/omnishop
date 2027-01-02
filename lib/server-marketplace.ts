import { MAX_MARKETPLACE_URL_LENGTH } from "../shared/const";
import type { MarketplaceResolution } from "../shared/marketplace-url";
import { createTRPCClient } from "./trpc";
import { withTimeout } from "./with-timeout";
import {
  EBAY_SEARCH_QUERY_MAX,
  type EbaySearchResult,
  type PartCondition,
} from "../shared/ebay-search";
import { RRR_SEARCH_MAX, type RrrSearchResult } from "../shared/rrr-search";
import { isServerConfigured } from "@/constants/oauth";
import type {
  StoreOptions,
  WebDiscovery,
} from "../shared/web-discovery";
import {
  storeSearchParams,
  type StoreCategory,
  type StoreModelId,
} from "../shared/store-search";

export async function fetchStoreLinks(
  categories: StoreCategory | StoreCategory[],
  models: StoreModelId[] = [],
) {
  if (!isServerConfigured()) return [];
  const params = storeSearchParams(
    Array.isArray(categories) ? categories : [categories],
    models,
  );
  if (!params) return [];
  return createTRPCClient().products.searchStores.query(params);
}

export async function fetchStoreOptions(
  modelNumber: string,
  url?: string,
): Promise<StoreOptions | null> {
  if (!isServerConfigured()) return null;
  try {
    return await createTRPCClient().products.storeOptions.query({
      modelNumber,
      ...(url ? { url } : {}),
    });
  } catch {
    return null;
  }
}

export async function fetchWebDiscovery(query: string): Promise<WebDiscovery> {
  if (!isServerConfigured()) return { kind: "disabled" };
  return createTRPCClient().products.searchWeb.mutate({ query });
}

export async function fetchEbaySearch(
  query: string,
  options?: {
    force?: boolean;
    usedParts?: boolean;
    partCondition?: PartCondition;
    shipToCountry?: string;
  },
): Promise<EbaySearchResult> {
  const trimmed = query.trim();
  if (trimmed.length < 2 || trimmed.length > EBAY_SEARCH_QUERY_MAX)
    return { kind: "unavailable", reason: "unreadable" };
  if (!isServerConfigured())
    return { kind: "unavailable", reason: "not_configured" };
  try {
    return (
      (await withTimeout(
        createTRPCClient().products.searchEbay.query({
          query: trimmed,
          ...(options?.usedParts ? { usedParts: true } : {}),
          ...(options?.partCondition
            ? { partCondition: options.partCondition }
            : {}),
          ...(options?.shipToCountry
            ? { shipToCountry: options.shipToCountry }
            : {}),
          ...(options?.force ? { force: true } : {}),
        }),
        45000,
      )) ?? { kind: "unavailable", reason: "network" }
    );
  } catch {
    return { kind: "unavailable", reason: "network" };
  }
}

export async function fetchRrrSearch(
  partNumber: string,
  options?: { force?: boolean },
): Promise<RrrSearchResult> {
  const trimmed = partNumber.trim();
  if (trimmed.length < 2 || trimmed.length > RRR_SEARCH_MAX)
    return { kind: "unavailable", reason: "unreadable" };
  if (!isServerConfigured())
    return { kind: "unavailable", reason: "not_configured" };
  try {
    return (
      (await withTimeout(
        createTRPCClient().products.searchRrr.query({
          partNumber: trimmed,
          ...(options?.force ? { force: true } : {}),
        }),
        60000,
      )) ?? { kind: "unavailable", reason: "network" }
    );
  } catch {
    return { kind: "unavailable", reason: "network" };
  }
}

export async function fetchMarketplaceResolution(
  url: string,
): Promise<MarketplaceResolution> {
  if (url.trim().length > MAX_MARKETPLACE_URL_LENGTH)
    return { kind: "blocked", reason: "url" };
  try {
    const result = await withTimeout(
      createTRPCClient().products.resolveMarketplace.query({ url: url.trim() }),
      8000,
    );
    return result ?? { kind: "error", reason: "network" };
  } catch {
    return { kind: "error", reason: "network" };
  }
}
