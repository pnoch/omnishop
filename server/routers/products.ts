import { z } from "zod";
import { router, publicProcedure } from "../_core/trpc";
import { checkRateLimit } from "../rate-limit";
import { parseProductText } from "../product-parse";
import { resolveMarketplaceLink } from "../marketplace-resolver";
import { MAX_MARKETPLACE_URL_LENGTH } from "../../shared/const";
import { tryConsumeBudget } from "../spend-budget";
import { searchEbay } from "../ebay-search";
import { searchRrr } from "../rrr-search";
import { searchWeb, recentOffers } from '../web-discovery';
import { PRODUCT_CATALOG } from '../../shared/src/catalog';
import { webQuery } from '../../shared/web-discovery';
import { EBAY_SEARCH_QUERY_MAX } from "../../shared/ebay-search";
import { RRR_SEARCH_MAX } from "../../shared/rrr-search";
import {
  mergeStoreResults,
  storeCategories,
} from "../../shared/store-search";
import { fetchStoreOptions, searchStores } from "../store-search";

export const productsRouter = router({
  searchStores: publicProcedure
    .input(
      z.union([
        z.object({ category: z.enum(storeCategories) }),
        z.object({
          categories: z.array(z.enum(storeCategories)).min(1).max(3),
        }),
      ]),
    )
    .query(async ({ ctx, input }) => {
      checkRateLimit(ctx, "products.searchStores", 10, 60_000);
      if ("category" in input) return searchStores(input.category);
      const unique = [...new Set(input.categories)];
      return mergeStoreResults(
        await Promise.all(unique.map((category) => searchStores(category))),
      );
    }),
  storeOptions: publicProcedure
    .input(
      z.object({
        modelNumber: z.string().trim().min(1).max(191),
        url: z.string().trim().min(1).max(2048).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      checkRateLimit(ctx, "products.storeOptions", 30, 60_000);
      if (!input.modelNumber.startsWith("retail-")) return null;
      return fetchStoreOptions(input.modelNumber, input.url);
    }),
  cachedOffers: publicProcedure
    .input(z.object({productId:z.string().transform(id=>PRODUCT_CATALOG.find(p=>p.id===id)).refine(p=>!!p)}))
    .query(({ctx,input})=>{
      checkRateLimit(ctx,'products.cachedOffers',30,60_000);
      return input.productId ? recentOffers(input.productId) : [];
    }),
  searchWeb: publicProcedure
    .input(z.object({query:z.string().transform(webQuery).pipe(z.string())}))
    .mutation(({ctx,input})=>{
      checkRateLimit(ctx,'products.searchWeb',5,60_000);
      return searchWeb(input.query);
    }),
  searchEbay: publicProcedure
    .input(
      z.object({
        query: z.string().trim().min(2).max(EBAY_SEARCH_QUERY_MAX),
        force: z.boolean().optional(),
        usedParts: z.boolean().optional(),
        partCondition: z.enum(["used","refurbished","both"]).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      checkRateLimit(ctx, "products.searchEbay", 10, 60_000);
      return searchEbay(input.query, {
        force: input.force,
        usedParts: input.usedParts,
        partCondition: input.partCondition,
      });
    }),
  searchRrr: publicProcedure
    .input(
      z.object({
        partNumber: z.string().trim().min(2).max(RRR_SEARCH_MAX),
        force: z.boolean().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      checkRateLimit(ctx, "products.searchRrr", 10, 60_000);
      return searchRrr(input.partNumber, { force: input.force });
    }),
  resolveMarketplace: publicProcedure
    .input(z.object({ url: z.string().min(1).max(MAX_MARKETPLACE_URL_LENGTH) }))
    .query(async ({ ctx, input }) => {
      checkRateLimit(ctx, "products.resolveMarketplace", 10, 60_000);
      if (!tryConsumeBudget("products.parseUrl"))
        return { kind: "error", reason: "network" } as const;
      return resolveMarketplaceLink(input.url);
    }),
  parse: publicProcedure
    .input(z.object({ raw: z.string().min(1).max(2000) }))
    .query(async ({ ctx, input }) => {
      checkRateLimit(ctx, "products.parse", 10, 60_000);
      return { product: await parseProductText(input.raw) };
    }),
});
