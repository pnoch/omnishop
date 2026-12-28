import { MapPin } from "lucide-react";
import { useState } from "react";
import { COUNTRIES, getCountry } from "@shared/countries";
import { validForwarders } from "../../../../lib/delivery-routes";
import type { AppSettings } from "../../../../lib/types";
import { SettingsToggleRow } from "./SettingsToggleRow";

/**
 * Destination and tax preferences for the landed-cost pages (Plan order,
 * Sourcing). Without these the desktop could not configure the destination its
 * own pages require, so their "Open settings" link was a dead end.
 */
export function LandedCostSection({
  settings,
  update,
}: {
  settings: AppSettings;
  update: (partial: Partial<AppSettings>) => Promise<void> | void;
}) {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
      <div className="flex items-center gap-3 mb-4">
        <MapPin className="w-5 h-5 text-brand-600 dark:text-brand-300" />
        <h2 className="text-lg font-semibold">Landed cost</h2>
      </div>

      <label
        htmlFor="ship-to-country"
        className="block text-sm font-medium mb-1"
      >
        Ship to country
      </label>
      <select
        id="ship-to-country"
        value={settings.shipToCountry ?? ""}
        onChange={(e) => update({ shipToCountry: e.target.value || undefined })}
        className="w-full max-w-xs px-4 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm shadow-sm dark:shadow-none focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-all"
        aria-label="Ship to country"
      >
        <option value="">Use shipping region</option>
        {COUNTRIES.map((country) => (
          <option key={country.code} value={country.code}>
            {country.name}
          </option>
        ))}
      </select>
      <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
        Used for shipping and duty estimates in Plan order and Sourcing.
      </p>

      {settings.shipToCountry && (
        <WarehouseSettings
          key={settings.shipToCountry}
          home={settings.shipToCountry}
          settings={settings}
          update={update}
        />
      )}
      <div className="mt-4 space-y-1">
        <SettingsToggleRow
          label="Tax exempt"
          description="Business with a VAT/EORI number: omit tax from landed cost."
          checked={settings.taxExempt === true}
          onChange={(checked) => update({ taxExempt: checked })}
          ariaLabel="Tax exempt"
        />
        <SettingsToggleRow
          label="Include import estimate"
          description="Add destination duty/VAT to displayed totals."
          checked={settings.includeImportEstimate === true}
          onChange={(checked) => update({ includeImportEstimate: checked })}
          ariaLabel="Include import estimate"
        />
      </div>
    </div>
  );
}

function WarehouseSettings({
  home,
  settings,
  update,
}: {
  home: string;
  settings: AppSettings;
  update: (partial: Partial<AppSettings>) => Promise<void> | void;
}) {
  const [rows, setRows] = useState(() =>
    validForwarders(home, settings.forwardersByDestination?.[home]),
  );
  const [message, setMessage] = useState("");
  const field = "rounded border p-2 bg-white dark:bg-gray-800 text-sm";
  return (
    <form
      className="mt-4 space-y-3"
      onChange={() => setMessage("")}
      onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const amount = (name: string) =>
          data.get(name) ? Number(data.get(name)) : undefined;
        const next = rows.map((f) => ({
          ...f,
          flat: amount(`${f.country}-flat`),
          perKg: amount(`${f.country}-perKg`),
        }));
        try {
          await update({
            forwardersByDestination: {
              ...settings.forwardersByDestination,
              [home]: next,
            },
          });
          setMessage("Saved");
        } catch {
          setMessage("Could not save forwarding countries");
        }
      }}
    >
      <p className="text-sm">
        Forwarding countries · Flat and per-kg charges add together. Leave both
        blank for a manual quote.
      </p>
      <select
        aria-label="Add warehouse country"
        className={field}
        value=""
        onChange={(e) =>
          setRows([
            ...rows,
            { country: e.target.value, currency: settings.displayCurrency },
          ])
        }
      >
        <option value="" disabled>
          Add warehouse country
        </option>
        {COUNTRIES.filter(
          (c) => c.code !== home && !rows.some((f) => f.country === c.code),
        ).map((c) => (
          <option key={c.code} value={c.code}>
            {c.name}
          </option>
        ))}
      </select>
      {rows.map((f) => {
        const name = getCountry(f.country)?.name;
        return (
          <div
            className="flex flex-wrap items-end gap-3 text-sm"
            key={f.country}
          >
            <span>
              {name} ({f.currency})
            </span>
            {(["flat", "perKg"] as const).map((key) => {
              const label = key === "flat" ? "flat fee" : "per kg";
              return (
                <label key={key}>
                  {label}
                  <input
                    className={`${field} block w-28`}
                    aria-label={`${name} ${label}`}
                    name={`${f.country}-${key}`}
                    type="number"
                    step="any"
                    min="0"
                    defaultValue={f[key]}
                  />
                </label>
              );
            })}
            <button
              type="button"
              className={field}
              onClick={() => setRows(rows.filter((r) => r !== f))}
            >
              Remove {f.country}
            </button>
          </div>
        );
      })}
      <button type="submit" className={`${field} ml-2`}>
        Save forwarding countries
      </button>
      <span role="status" className="ml-2 text-sm">
        {message}
      </span>
    </form>
  );
}
