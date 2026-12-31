import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { ArrowRight, Heart } from "lucide-react";
import { PRODUCT_CATALOG } from "@shared/catalog";
import { formatPrice } from "@shared/currency";
import { convertPrice, getDisplayPrice } from "../../../../lib/currency";
import { activeProducts } from "../../../../lib/acquired";
import {
  computeLocalDrops,
  formatDropPct,
} from "../../../../lib/price-leaderboard";
import { shoppingPhoto } from "../../../../lib/shopping-photos";
import type { Product } from "../../../../lib/types";
import { storage } from "../../storage";
import { useToast } from "../../hooks/use-toast";
import { ProductImage } from "../ProductImage";

type Item = (typeof PRODUCT_CATALOG)[number];
const catalog = new Map(PRODUCT_CATALOG.map((item) => [item.id, item]));
const action =
  "text-sm font-semibold text-brand-600 dark:text-brand-300 hover:underline";
const searchFor = (item: Item) =>
  `/search?q=${encodeURIComponent(item.modelNumber)}`;

function Photo({ item, hero = false }: { item: Item; hero?: boolean }) {
  const src = shoppingPhoto(item.id);
  return src ? (
    <img
      alt=""
      src={src}
      className={`object-contain w-full h-full drop-shadow-lg ${hero ? "drop-shadow-2xl" : "p-4"}`}
    />
  ) : (
    <ProductImage productId={item.id} size={hero ? 132 : 80} />
  );
}

function Feature({
  products,
  currency,
  discovery,
}: {
  products: Product[];
  currency: string;
  discovery: Item;
}) {
  const drop = useMemo(() => {
    const available = activeProducts(products).map((product) => ({
      ...product,
      listings: (product.listings ?? []).filter(
        (listing) =>
          listing.stockStatus === "in_stock" &&
          listing.price > 0 &&
          !listing.priceHistory?.some(
            (point) => point.priceSource === "manual",
          ),
      ),
    }));
    return computeLocalDrops(available, "7d", currency).find((candidate) => {
      const listing = available
        .find((product) => product.id === candidate.productId)
        ?.listings.find((row) => row.distributorId === candidate.distributorId);
      return (
        listing &&
        convertPrice(listing.price, listing.currency, currency) ===
          candidate.currentPrice
      );
    });
  }, [products, currency]);
  const item =
    products.find((product) => product.id === drop?.productId) ?? discovery;
  return (
    <Link
      to={drop ? `/product/${item.id}` : searchFor(item)}
      className="relative isolate flex flex-col sm:flex-row items-center overflow-hidden rounded-3xl bg-emerald-950 bg-linear-to-br from-emerald-950 via-teal-900 to-gray-950 text-white p-6 sm:px-10 sm:py-8 hover:shadow-lg"
    >
      <div
        aria-hidden="true"
        className="absolute -z-10 inset-y-0 left-1/3 w-1/2 -skew-x-[35deg] bg-linear-to-r from-transparent via-teal-300/15 to-transparent border-x border-white/5"
      />
      <div className="w-full sm:w-1/2 min-w-0 space-y-3">
        <p className="uppercase text-xs font-bold tracking-widest text-emerald-200">
          {drop
            ? `Price drop ${formatDropPct(drop.dropPct)} · 7 days`
            : "Featured product"}
        </p>
        <h2 className="font-bold tracking-tight text-2xl md:text-3xl xl:text-4xl wrap-anywhere">
          {item.name}
        </h2>
        <p className="text-sm text-teal-50">
          {drop
            ? `${formatPrice(drop.currentPrice, currency)} at ${drop.distributorName} · Before shipping`
            : item.category}
        </p>
        <span className="inline-flex items-center gap-3 rounded-full bg-white text-gray-950 font-semibold text-sm px-5 py-3 mt-2">
          Compare offers <ArrowRight className="size-4" />
        </span>
      </div>
      <div className="flex items-center justify-center w-full sm:w-1/2 h-32 sm:h-48 sm:pl-6">
        <Photo item={item} hero />
      </div>
    </Link>
  );
}

function ProductTile({
  item,
  saved,
  currency,
  recent,
  showToast,
}: {
  item: Item;
  saved?: Product;
  currency: string;
  recent: boolean;
  showToast: (message: string) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const best = getDisplayPrice(saved?.listings ?? [], currency);
  const details = `/product/${item.id}`;
  const save = async () => {
    setSaving(true);
    setFailed(false);
    try {
      const added = await storage.addToWatchlist({
        ...item,
        addedAt: new Date().toISOString(),
        isWatched: true,
        listings: [],
      });
      showToast(
        added
          ? `Saved ${item.name} to your watchlist`
          : `${item.name} is already saved`,
      );
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };
  const heart =
    "absolute top-2 right-2 rounded-full bg-white dark:bg-gray-900 p-2.5 shadow-sm cursor-pointer hover:text-brand-500";
  return (
    <article className="relative min-w-0">
      <Link
        to={saved || recent ? details : searchFor(item)}
        className="block rounded-2xl group"
      >
        <div
          className={`flex justify-center items-center rounded-2xl bg-gray-100 dark:bg-gray-800 group-hover:ring-2 ring-brand-400 ${recent ? "h-28" : "h-36 sm:h-44"}`}
        >
          <Photo item={item} />
        </div>
        <p className="mt-3 text-xs text-gray-600 dark:text-gray-300 truncate">
          {item.brand} · {item.category}
        </p>
        <h3 className="font-semibold text-sm wrap-anywhere mt-1">
          {item.modelNumber || item.name}
        </h3>
        {best ? (
          <p className="font-bold mt-1">
            From {formatPrice(best.price, best.currency)}{" "}
            <span className="block text-xs font-normal text-gray-600 dark:text-gray-300">
              Before shipping
            </span>
          </p>
        ) : (
          <span className={action}>
            {saved
              ? "View details"
              : recent
                ? "View product"
                : "Compare offers →"}
          </span>
        )}
      </Link>
      {!recent &&
        (saved ? (
          <Link
            to={details}
            className={`${heart} text-brand-600 dark:text-brand-300`}
            aria-label={`Open saved ${item.name}`}
          >
            <Heart className="size-5 fill-current" />
          </Link>
        ) : (
          <button
            className={heart}
            disabled={saving}
            onClick={save}
            aria-label={`Save ${item.name} to watchlist`}
          >
            <Heart className="size-5" />
          </button>
        ))}
      {failed && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          Couldn&apos;t save. Try again.
        </p>
      )}
    </article>
  );
}

export function ShoppingShelves({
  section,
  products,
  currency,
  showRecent,
}: {
  section: "For you" | "Recent" | "Saved";
  products: Product[];
  currency: string;
  showRecent: () => void;
}) {
  const [ids, setIds] = useState<string[]>([]);
  const { toast, showToast } = useToast();
  useEffect(() => {
    let active = true;
    storage
      .getRecentProductIds()
      .then((next) => {
        if (active) setIds(next);
      })
      .catch(() => {
        if (active) setIds([]);
      });
    return () => {
      active = false;
    };
  }, [products]);

  const saved = new Map(products.map((item) => [item.id, item]));
  const recent = ids.flatMap((id) => saved.get(id) ?? catalog.get(id) ?? []);
  const favorite = recent[0] ?? products[0];
  const score = (item: Item) =>
    (shoppingPhoto(item.id) ? 4 : 0) +
    (item.category === favorite?.category ? 2 : 0) +
    (item.brand === favorite?.brand ? 1 : 0);
  const suggestions = PRODUCT_CATALOG.filter(
    (item) => !saved.has(item.id) && !ids.includes(item.id),
  ).sort((a, b) => score(b) - score(a));
  const discovery = suggestions[0] ?? PRODUCT_CATALOG[0];
  function shelf(title: string, items: Item[], isRecent = false) {
    return (
      <section aria-label={title}>
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="font-bold text-xl tracking-tight">{title}</h2>
          {isRecent ? (
            section === "For you" && (
              <button className={action} onClick={showRecent}>
                See all →
              </button>
            )
          ) : section === "Saved" ? (
            <Link className={action} to="/watchlist">
              Watchlist
            </Link>
          ) : (
            <Link className={action} to="/search?focus=1">
              Browse all →
            </Link>
          )}
        </div>
        {items.length ? (
          <div
            className={`grid gap-4 grid-cols-2 sm:grid-cols-3 ${isRecent ? "md:grid-cols-5 xl:grid-cols-6" : "md:grid-cols-4"}`}
          >
            {items.map((item) => (
              <ProductTile
                key={item.id}
                item={item}
                saved={saved.get(item.id)}
                currency={currency}
                recent={isRecent}
                showToast={showToast}
              />
            ))}
          </div>
        ) : (
          <p className="rounded-2xl bg-gray-100 dark:bg-gray-800 p-6">
            {isRecent
              ? "No recently viewed products."
              : "Your watchlist is empty."}{" "}
            <Link className={action} to="/search?focus=1">
              Browse products
            </Link>
          </p>
        )}
      </section>
    );
  }
  if (section === "Saved")
    return shelf("Saved products", products.slice(0, 12));
  if (section === "Recent") return shelf("Recently viewed", recent, true);
  return (
    <>
      {discovery && (
        <Feature
          products={products}
          currency={currency}
          discovery={discovery}
        />
      )}
      {recent.length > 0 && shelf("Recently viewed", recent.slice(0, 6), true)}
      {suggestions.length > 1 && shelf("More for you", suggestions.slice(1, 5))}
      {toast && (
        <p
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 bg-gray-950 text-white shadow-lg rounded-2xl px-5 py-3 text-sm"
        >
          {toast}
        </p>
      )}
    </>
  );
}
