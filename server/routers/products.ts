import { z } from "zod";
import { router, publicProcedure } from "../_core/trpc";
import { checkRateLimit } from "../rate-limit";
import { parseProductText } from "../product-parse";
import { resolveMarketplaceLink } from "../marketplace-resolver";
import { MAX_MARKETPLACE_URL_LENGTH } from "../../shared/const";
import { tryConsumeBudget } from "../spend-budget";
import { searchEbay } from "../ebay-search";
import { searchRrr } from "../rrr-search";
import { EBAY_SEARCH_QUERY_MAX } from "../../shared/ebay-search";
import { RRR_SEARCH_MAX } from "../../shared/rrr-search";

export const productsRouter = router({
  searchEbay: publicProcedure
    .input(
      z.object({
        query: z.string().trim().min(2).max(EBAY_SEARCH_QUERY_MAX),
        force: z.boolean().optional(),
        usedParts: z.boolean().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      checkRateLimit(ctx, "products.searchEbay", 10, 60_000);
      return searchEbay(input.query, {
        force: input.force,
        usedParts: input.usedParts,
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
