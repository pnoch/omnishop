import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PRICE_SNAPSHOT_TTL_MS, isPlausiblePrice } from "../shared/const";
import type { SearchOffer } from "../shared/web-discovery";
import {
  cachedOffersToListings,
  mergeListingsByDistributor,
} from "../lib/live-prices";
import { discoverListings } from "../lib/listing-discovery";
import { rediscoverProduct } from "../lib/manual-add";
import type { DistributorListing, Product } from "../lib/types";

type LoadOffers = (id: string) => Promise<SearchOffer[]>;
type Phase = "loading" | "ready" | "finding" | "saving";

function fresh(rows: DistributorListing[], id: string, now = Date.now()) {
  return rows.filter((row) => {
    const age = now - Date.parse(row.lastChecked);
    return (
      row.productId === id &&
      isPlausiblePrice(row.price) &&
      age >= 0 &&
      age < PRICE_SNAPSHOT_TTL_MS
    );
  });
}

function delay(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(finish, ms);
    function finish() {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    }
    signal.addEventListener("abort", finish);
  });
}

export function useOfferPreview(
  id: string | undefined,
  loadOffers: LoadOffers | undefined,
  seeds?: DistributorListing[],
) {
  const session = useRef<{
    id: string;
    controller: AbortController;
    phase: Phase;
    rows: DistributorListing[];
  } | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [preview, setPreview] = useState<DistributorListing[]>([]);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const current: NonNullable<typeof session.current> = {
      id,
      controller,
      phase: loadOffers ? "loading" : "ready",
      rows: [],
    };
    session.current = current;
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setProgress(null);
      setPreview(current.rows);
      setPhase(current.phase);
    });
    if (loadOffers) {
      void loadOffers(id)
        .catch(() => [])
        .then((offers) => {
          if (controller.signal.aborted) return;
          current.rows = cachedOffersToListings(offers, id);
          setPreview(current.rows);
          current.phase = "ready";
          setPhase("ready");
        });
    }
    return () => {
      session.current = null;
      controller.abort();
    };
  }, [id, loadOffers]);

  const listings = useMemo(
    () =>
      id
        ? mergeListingsByDistributor(fresh(seeds ?? [], id), fresh(preview, id))
        : [],
    [id, seeds, preview],
  );

  useEffect(() => {
    if (!listings.length) return;
    const expiry =
      Math.min(...listings.map((row) => Date.parse(row.lastChecked))) +
      PRICE_SNAPSHOT_TTL_MS;
    const timer = setTimeout(
      () => setPreview((rows) => [...rows]),
      Math.max(0, expiry - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [listings]);

  async function find(product: Product) {
    const current = session.current;
    if (!current || current.id !== product.id || current.phase !== "ready")
      return;
    const { signal } = current.controller;
    current.phase = "finding";
    setPhase("finding");
    let active = true;
    let pending: DistributorListing[] = [];
    function publish(rows: DistributorListing[]) {
      if (!current || !active || signal.aborted || !rows.length) return;
      pending = mergeListingsByDistributor(pending, fresh(rows, product.id));
      current.rows = mergeListingsByDistributor(current.rows, pending);
      setPreview(current.rows);
    }
    let polling: Promise<void> | undefined;
    function poll() {
      if (!loadOffers || signal.aborted) return;
      polling ??= loadOffers(product.id)
        .catch(() => [])
        .then((offers) => {
          publish(cachedOffersToListings(offers, product.id));
        })
        .finally(() => {
          polling = undefined;
        });
      return polling;
    }
    const timer = loadOffers ? setInterval(poll, 2500) : undefined;
    const stop = () => clearInterval(timer);
    signal.addEventListener("abort", stop);
    try {
      void poll();
      const { timedOut } = await rediscoverProduct({
        productId: product.id,
        modelNumber: product.modelNumber,
        completedDistributorIds: product.discovery?.completedDistributorIds,
        storage: { updateProductListings: async (_, rows) => publish(rows) },
        discover: (model, options) => {
          const controller = new AbortController();
          const abort = () => controller.abort();
          signal.addEventListener("abort", abort);
          options.signal?.addEventListener("abort", abort);
          return discoverListings(model, {
            ...options,
            signal: controller.signal,
          }).finally(() => {
            signal.removeEventListener("abort", abort);
            options.signal?.removeEventListener("abort", abort);
          });
        },
        onProgress: (done, total) => {
          if (!signal.aborted) setProgress({ done, total });
        },
      });
      stop();
      await poll();
      for (
        let i = 0;
        loadOffers && !signal.aborted && !pending.length && i < 5;
        i++
      ) {
        await delay(2000, signal);
        await poll();
      }
      if (!signal.aborted)
        return { found: fresh(pending, product.id).length, timedOut };
    } catch (error) {
      if (!signal.aborted) throw error;
    } finally {
      active = false;
      stop();
      signal.removeEventListener("abort", stop);
      if (!signal.aborted) {
        current.phase = "ready";
        setPhase("ready");
        setProgress(null);
      }
    }
  }

  async function save(
    product: Product,
    write: (value: Product) => Promise<unknown>,
    onSaved: () => Promise<unknown>,
  ) {
    const current = session.current;
    if (!current || current.id !== product.id || current.phase !== "ready")
      return;
    current.phase = "saving";
    setPhase("saving");
    try {
      await write({
        ...product,
        isWatched: true,
        addedAt: new Date().toISOString(),
        tags: product.tags ?? [],
        listings: fresh(
          mergeListingsByDistributor(listings, current.rows),
          product.id,
        ),
      });
      if (!current.controller.signal.aborted) await onSaved();
    } catch (error) {
      if (!current.controller.signal.aborted) throw error;
    } finally {
      if (!current.controller.signal.aborted) {
        current.phase = "ready";
        setPhase("ready");
      }
    }
  }

  return { listings, phase, progress, find, save };
}
