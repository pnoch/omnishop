import { useEffect, useState } from "react";
import { WebDiscoveryPanel } from './WebDiscovery';
import type { PartsIntent } from "@shared/shopping-query";
import { convertPrice, formatPrice } from "@shared/currency";
import {
  alternatePartsQueries,
  regionalSearchLinks,
  orderEbayOffers,
  partFields,
  partQuery,
  usedPartsUrl,
  usedOffers,
  type PartMode,
  type EbaySearchResult,
  type EbaySearchListing,
} from "../../../../shared/ebay-search";
import { parseMarketplaceUrl } from "../../../../shared/marketplace-url";
import {
  rrrSearchUrl,
  compareRrrOffers,
  rrrCodeMatchLabel,
  rrrCodes,
  type RrrSearchListing,
  type RrrSearchResult,
} from "../../../../shared/rrr-search";
import { matchesPartCode } from "../../../../shared/search-match";
import { buildMarketplaceProduct } from "../../../../lib/marketplace";
import { ebayOfferSummary } from "../../../../lib/group-summary";
import { externalLinkHandler } from "../../lib/open-external";
import { createTRPCClient } from "../../lib/trpc";
import { storage } from "../../storage";
import {
  recentVehicleSearchLabel,
  savedVehicleLabel,
  vehicleFromValues,
  type RecentVehicleSearch,
  type SavedVehicle,
} from "../../../../lib/saved-vehicles";

const field = "block w-full min-w-0 border rounded-lg p-2 bg-transparent";
const button = "border rounded-lg px-3 py-2 font-medium disabled:opacity-50";

export function UsedParts({
  onAdded,
  initial,
  onSubmit,
}: {
  onSubmit?:(text:string,intent:PartsIntent)=>void;
  onAdded: () => void;
  initial?: PartsIntent | null;
}) {
  const [mode, setMode] = useState<PartMode>(initial?.mode ?? "oem");
  const [values, setValues] = useState<Record<string, string>>(
    initial?.values ?? {},
  );
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<EbaySearchResult>();
  const [review, setReview] = useState<EbaySearchListing>();
  const [rrrResult, setRrrResult] = useState<RrrSearchResult>();
  const [rrrReview, setRrrReview] = useState<RrrSearchListing>();
  const [rrrMessage, setRrrMessage] = useState("");
  const [costs, setCosts] = useState<Record<string, string>>({});
  const [sort, setSort] = useState(false);
  const [lowest, setLowest] = useState(false);
  const [message, setMessage] = useState("");
  const [vehicles, setVehicles] = useState<SavedVehicle[]>([]);
  const [recentVehicles, setRecentVehicles] = useState<RecentVehicleSearch[]>(
    [],
  );
  const [vehicleMessage, setVehicleMessage] = useState("");
  const [displayCurrency, setDisplayCurrency] = useState("USD");
  const [shipToCountry, setShipToCountry] = useState<string | undefined>();
  const { query, error } = partQuery(mode, values);
  const vehicleDraft = vehicleFromValues(values);
  const vehicleSaved =
    !!vehicleDraft && vehicles.some((v) => v.id === vehicleDraft.id);
  useEffect(() => {
    let active = true;
    void Promise.resolve()
      .then(() => storage.getSavedVehicles())
      .then((saved) => {
        if (active && Array.isArray(saved)) setVehicles(saved);
      })
      .catch(() => {});
    void Promise.resolve()
      .then(() => storage.getSettings?.())
      .then((settings) => {
        if (!active || !settings) return;
        setDisplayCurrency(settings.displayCurrency || "USD");
        setShipToCountry(settings.shipToCountry);
      })
      .catch(() => {});
    void Promise.resolve()
      .then(() => storage.getRecentVehicleSearches?.())
      .then((saved) => {
        if (active && Array.isArray(saved)) setRecentVehicles(saved);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const reset = () => {
    setSubmitted(false);
    setResult(undefined);
    setReview(undefined);
    setRrrResult(undefined);
    setCosts({});
    setSort(false);
    setRrrReview(undefined);
    setRrrMessage("");
    setMessage("");
  };
  async function search() {
    reset();
    setSubmitted(true);
    if (!query || busy) return;
    if (mode === "vehicle") {
      void Promise.resolve()
        .then(() => storage.recordRecentVehicleSearch?.(values))
        .then((saved) => {
          if (Array.isArray(saved)) setRecentVehicles(saved);
        })
        .catch(() => {});
    }
    if(onSubmit)return onSubmit(query,{mode,values});
    setBusy(true);
    const client = createTRPCClient();
    const ebayRequest = client.products.searchEbay
      .query({
        query,
        usedParts: true,
        ...(shipToCountry ? { shipToCountry } : {}),
      })
      .then((value) => setResult(usedOffers(value)))
      .catch(() => setMessage("Search unavailable. Try the eBay link."));
    const rrrRequest =
      mode === "oem"
        ? client.products.searchRrr
            .query({ partNumber: query })
            .then((value) => setRrrResult(value))
            .catch(() =>
              setRrrMessage("RRR search unavailable. Try the RRR link."),
            )
        : Promise.resolve();
    await Promise.all([ebayRequest, rrrRequest]);
    setBusy(false);
  }
  async function save(data: FormData) {
    if (!query || !review || busy) return;
    setBusy(true);
    try {
      const parsed = parseMarketplaceUrl(review.url);
      if (
        parsed.kind !== "product" ||
        parsed.identity.platform !== "ebay" ||
        parsed.identity.itemId !== review.itemId
      )
        throw new Error("Invalid eBay listing");
      const product = buildMarketplaceProduct({
        identity: parsed.identity,
        name: review.title,
        partSearch: query,
        variant: `Used · ${query}`,
        seller: String(data.get("seller") ?? ""),
        price: String(data.get("price") ?? ""),
      });
      if (await storage.addToWatchlist(product)) onAdded();
      else setMessage("Already tracked");
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : "Could not save this listing",
      );
    } finally {
      setBusy(false);
    }
  }
  async function saveRrr(data: FormData) {
    if (!query || !rrrReview || busy) return;
    setBusy(true);
    try {
      const parsed = parseMarketplaceUrl(rrrReview.url);
      if (
        parsed.kind !== "product" ||
        parsed.identity.platform !== "rrr" ||
        parsed.identity.itemId !== rrrReview.itemId
      )
        throw new Error("Invalid RRR listing");
      const product = buildMarketplaceProduct({
        identity: parsed.identity,
        name: rrrReview.title,
        partSearch: rrrReview.partNumber ?? query,
        variant: `Used · ${rrrReview.partNumber ?? query}`,
        seller: String(data.get("seller") ?? ""),
        price: String(data.get("price") ?? ""),
      });
      if (await storage.addToWatchlist(product)) onAdded();
      else setRrrMessage("Already tracked");
    } catch (e) {
      setRrrMessage(
        e instanceof Error ? e.message : "Could not save this RRR listing",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3 text-sm">
      <h2 className="font-semibold text-lg">Used car parts</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <fieldset disabled={busy} className="flex flex-wrap items-end gap-3">
          {(["oem", "vehicle"] as const).map((key) => (
            <button
              type="button"
              key={key}
              className={`${button} aria-pressed:border-brand-500`}
              aria-pressed={mode === key}
              onClick={() => {
                reset();
                setMode(key);
              }}
            >
              {key === "oem" ? "By part number" : "By vehicle"}
            </button>
          ))}
          {mode === "vehicle" && vehicles.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 basis-full">
              <span>Saved vehicles</span>
              {vehicles.map((vehicle) => {
                const label = savedVehicleLabel(vehicle);
                return (
                  <span
                    key={vehicle.id}
                    className="inline-flex items-center border rounded-lg"
                  >
                    <button
                      type="button"
                      className="px-2 py-1 underline"
                      aria-label={`Use saved vehicle ${label}`}
                      onClick={() => {
                        reset();
                        setValues({
                          ...values,
                          Year: vehicle.year,
                          Make: vehicle.make,
                          Model: vehicle.model,
                        });
                        setVehicleMessage(`Using ${label}`);
                      }}
                    >
                      {label}
                    </button>
                    <button
                      type="button"
                      className="px-2 py-1"
                      aria-label={`Remove saved vehicle ${label}`}
                      onClick={() => {
                        void storage.removeSavedVehicle(vehicle.id).then((saved) => {
                          setVehicles(saved);
                          setVehicleMessage(`${label} removed`);
                        });
                      }}
                    >
                      ×
                    </button>
                  </span>
                );
              })}
            </div>
          )}
          {mode === "vehicle" && recentVehicles.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 basis-full">
              <span>Recent vehicle searches</span>
              {recentVehicles.map((recent) => {
                const label = recentVehicleSearchLabel(recent);
                return (
                  <span
                    key={recent.id}
                    className="inline-flex items-center border rounded-lg"
                  >
                    <button
                      type="button"
                      className="px-2 py-1 underline"
                      aria-label={`Use recent search ${label}`}
                      onClick={() => {
                        reset();
                        setValues({
                          ...values,
                          Year: recent.year,
                          Make: recent.make,
                          Model: recent.model,
                          "Part name": recent.partName,
                        });
                        setVehicleMessage(`Using ${label}`);
                      }}
                    >
                      {label}
                    </button>
                    <button
                      type="button"
                      className="px-2 py-1"
                      aria-label={`Remove recent search ${label}`}
                      onClick={() => {
                        void Promise.resolve()
                          .then(() =>
                            storage.removeRecentVehicleSearch?.(recent.id),
                          )
                          .then((saved) => {
                            if (Array.isArray(saved)) setRecentVehicles(saved);
                            setVehicleMessage(`${label} removed`);
                          })
                          .catch(() => {});
                      }}
                    >
                      ×
                    </button>
                  </span>
                );
              })}
            </div>
          )}
          {partFields[mode].map((key) => (
            <label key={key} className="flex-1 min-w-32">
              {key}
              <input
                className={field}
                aria-label={key}
                value={values[key] ?? ""}
                onChange={(e) => {
                  reset();
                  setValues({ ...values, [key]: e.target.value });
                }}
              />
            </label>
          ))}
          {mode === "vehicle" && vehicleDraft && !vehicleSaved && (
            <button
              className={button}
              type="button"
              aria-label="Save vehicle"
              onClick={() => {
                void storage
                  .addSavedVehicle({
                    Year: vehicleDraft.year,
                    Make: vehicleDraft.make,
                    Model: vehicleDraft.model,
                  })
                  .then((saved) => {
                    setVehicles(saved);
                    setVehicleMessage("Vehicle saved for quick reuse");
                  });
              }}
            >
              Save vehicle
            </button>
          )}
          <button className={button} type="submit">
            Search used parts
          </button>
        </fieldset>
      </form>
      {vehicleMessage && <p role="status">{vehicleMessage}</p>}
      <p>
        Fitment unverified. Confirm the OEM number, trim, side and condition
        with the seller. Prices are updated manually.
      </p>
      {submitted && query && (
        <div className="flex flex-wrap gap-3">
          {alternatePartsQueries(query).map((term) => (
            <a
              key={term}
              className="underline"
              href={usedPartsUrl(term)}
              onClick={externalLinkHandler(usedPartsUrl(term))}
            >
              {term} ↗
            </a>
          ))}
          {regionalSearchLinks(query, true).map((link) => (
            <a
              key={link.url}
              className="underline"
              href={link.url}
              onClick={externalLinkHandler(link.url)}
            >
              {link.label} ↗
            </a>
          ))}
        </div>
      )}
      {submitted && error && <p role="alert">{error}</p>}
      {submitted && query && <WebDiscoveryPanel query={`used ${query}`}/>}
      {submitted && query && (
        <a
          className="block underline"
          href={usedPartsUrl(query)}
          onClick={externalLinkHandler(usedPartsUrl(query))}
        >
          Open used parts on eBay ↗
        </a>
      )}
      <p role="status">
        {busy
          ? "Working…"
          : message ||
            (result?.kind === "empty"
              ? "No used parts found."
              : result?.kind === "unavailable"
                ? "Search unavailable. Try the eBay link."
                : "")}
      </p>
      {submitted && query && mode === "vehicle" && (
        <div className="space-y-1">
          <p>
            RRR live search accepts exact OEM part numbers. To browse by
            vehicle, choose the year, make and model on RRR, then confirm
            fitment with the dismantler.
          </p>
          <a
            className="block underline"
            href="https://rrr.lt/en"
            onClick={externalLinkHandler("https://rrr.lt/en")}
          >
            Open RRR by vehicle ↗
          </a>
        </div>
      )}
      {submitted && query && mode === "oem" && (
        <div className="space-y-3 border-t pt-3">
          <div className="flex flex-wrap items-baseline gap-3">
            <h3 className="font-semibold">RRR used parts</h3>
            <a
              className="underline"
              href={rrrSearchUrl(query)}
              onClick={externalLinkHandler(rrrSearchUrl(query))}
            >
              Open RRR used-parts search ↗
            </a>
          </div>
          <p className="text-xs">
            European dismantlers. Listed prices may include VAT; confirm
            shipping, import charges and fitment before tracking.
          </p>
          <p role="status">
            {busy
              ? "Working…"
              : rrrMessage ||
                (rrrResult?.kind === "empty"
                  ? "No used RRR listings matched this part number."
                  : rrrResult?.kind === "unavailable"
                    ? "RRR search unavailable. Try the RRR link."
                    : "")}
          </p>
          {rrrResult?.kind === "results" && (
            <>
              <p className="text-xs">
                Enter shipping, forwarding and import charges together in EUR.
                Use 0 only if confirmed. Estimates apply to this search only.
              </p>
              <button
                className={button}
                type="button"
                onClick={() => setSort(!sort)}
              >
                {sort ? "Restore listing order" : "Sort by delivered estimate"}
              </button>
            </>
          )}
          {rrrResult?.kind === "results" &&
            compareRrrOffers(rrrResult.listings, costs, sort).map(
              ({ item, total }) => (
                <article
                  key={item.itemId}
                  className="rounded-lg border p-3 space-y-2"
                >
                  <a
                    className="underline"
                    href={item.url}
                    onClick={externalLinkHandler(item.url)}
                  >
                    {item.title}
                  </a>
                  {item.fitment && (
                    <p className="text-xs">Donor vehicle: {item.fitment}</p>
                  )}
                  <p>
                    {item.condition} · {item.seller ?? "Check seller"} ·{" "}
                    {item.sellerCountryName ?? item.sellerCountry ?? "Europe"} ·{" "}
                    {formatPrice(item.price, item.currency)}
                  </p>
                  <p className="text-xs">
                    {rrrCodes(item)}
                    {item.warrantyDays
                      ? ` · ${item.warrantyDays}-day warranty`
                      : ""}
                    {` · ${item.availability === "instant" ? "Ready to ship" : "Check availability"}`}
                  </p>
                  <p className="text-xs">
                    {rrrCodeMatchLabel(item, query)} · Fitment unverified
                  </p>
                  {item.currency === "EUR" && (
                    <>
                      <label className="block text-sm">
                        Extra costs in EUR
                        <input
                          className={field}
                          inputMode="decimal"
                          aria-label={`Extra costs in EUR for ${item.title}, ${item.seller ?? item.itemId}`}
                          value={costs[item.itemId] ?? ""}
                          onChange={(event) =>
                            setCosts({
                              ...costs,
                              [item.itemId]: event.target.value,
                            })
                          }
                        />
                      </label>
                      <p>
                        {total !== null
                          ? `Delivered estimate: ${formatPrice(total, "EUR")}`
                          : costs[item.itemId]
                            ? "Enter a valid amount with up to two decimals."
                            : "Delivery cost unknown"}
                      </p>
                    </>
                  )}
                  {rrrReview === item ? (
                    <form
                      className="flex flex-wrap gap-2 items-end"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void saveRrr(new FormData(e.currentTarget));
                      }}
                    >
                      <label>
                        Seller
                        <input
                          className={field}
                          required
                          aria-label="RRR seller"
                          name="seller"
                          defaultValue={item.seller ?? ""}
                        />
                      </label>
                      <label>
                        Confirm price (EUR)
                        <input
                          className={field}
                          required
                          aria-label="Confirm RRR price (EUR)"
                          name="price"
                          defaultValue={item.price}
                        />
                      </label>
                      <button disabled={busy} className={button} type="submit">
                        Add to watchlist
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      className={button}
                      disabled={busy}
                      onClick={() => {
                        setRrrMessage("");
                        setRrrReview(item);
                      }}
                    >
                      Review RRR listing
                    </button>
                  )}
                </article>
              ),
            )}
        </div>
      )}
      {result?.kind === "results" && (
        <>
          {!!result.unavailableMarkets?.length && (
            <p>Unavailable: {result.unavailableMarkets.join(", ")}</p>
          )}
          <button
            className={button}
            type="button"
            onClick={() => setLowest(!lowest)}
          >
            {lowest
              ? "Restore relevance"
              : shipToCountry
                ? "Sort by delivered total"
                : "Lowest item price"}
          </button>
          {lowest && (
            <p>
              {shipToCountry
                ? `Loaded offers only. Item + seller shipping to ${shipToCountry} before import charges. Unknown shipping last.`
                : "Loaded offers only. Approximate USD order of item prices before shipping and taxes. Unknown prices last."}
            </p>
          )}
        </>
      )}
      {result?.kind === "results" &&
        (lowest
          ? orderEbayOffers(
              result.listings,
              displayCurrency,
              convertPrice,
              { destination: shipToCountry },
            )
          : result.listings
        ).map((item) => {
          const offer = ebayOfferSummary(item, {
            displayCurrency,
            shipToCountry,
          });
          return (
          <article
            key={item.itemId}
            className="rounded-lg border p-3 space-y-2"
          >
            <a
              className="underline"
              href={item.regionalUrl ?? item.url}
              onClick={externalLinkHandler(item.regionalUrl ?? item.url)}
            >
              {item.title}
            </a>
            {mode === "oem" && query && (
              <p className="text-xs">
                {matchesPartCode(query, item.title)
                  ? "OEM code in title · Fitment unverified"
                  : "Possible match · Check OEM code"}
              </p>
            )}
            <p>
              {item.market && `eBay ${item.market} · `}
              {item.country && `Item in ${item.country} · `}
              {item.condition} · {item.seller || "Check seller"} ·{" "}
              {item.price != null && item.currency
                ? formatPrice(item.price, item.currency)
                : "Check price"}
            </p>
            <p>{offer.shipping}</p>
            {offer.delivered !== "" && <p>{offer.delivered}</p>}
            {review === item ? (
              <form
                className="flex flex-wrap gap-2 items-end"
                onSubmit={(e) => {
                  e.preventDefault();
                  void save(new FormData(e.currentTarget));
                }}
              >
                <label>
                  Seller
                  <input
                    className={field}
                    required
                    aria-label="Seller"
                    name="seller"
                    defaultValue={item.seller ?? ""}
                  />
                </label>
                <label>
                  Confirm price (USD)
                  <input
                    className={field}
                    required
                    aria-label="Confirm price (USD)"
                    name="price"
                    defaultValue={
                      item.currency === "USD" ? (item.price ?? "") : ""
                    }
                  />
                </label>
                <button disabled={busy} className={button} type="submit">
                  Add to watchlist
                </button>
              </form>
            ) : (
              <button
                type="button"
                className={button}
                disabled={busy}
                onClick={() => {
                  setMessage("");
                  setReview(item);
                }}
              >
                Review listing
              </button>
            )}
          </article>
          );
        })}
    </section>
  );
}
