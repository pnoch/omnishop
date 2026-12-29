import { useState } from "react";
import { MapPin } from "lucide-react";
import { COUNTRIES } from "@shared/countries";
import { CURRENCIES } from "@shared/currency";
import type { GroupedSearch } from "../../../../hooks/use-grouped-search";

export function SearchPreferences({ s }: { s: GroupedSearch }) {
  const [status, setStatus] = useState<"saving" | "error" | null>(null);
  const { shipToCountry, displayCurrency = "USD" } = s.preferences;
  async function change(country: string | undefined, currency: string) {
    setStatus("saving");
    try {
      await s.setPreferences({
        shipToCountry: country,
        displayCurrency: currency,
      });
      setStatus(null);
    } catch {
      setStatus("error");
    }
  }
  const style =
    "max-w-40 bg-white dark:bg-gray-900 font-semibold py-2 rounded-lg";
  return (
    <fieldset
      disabled={status === "saving"}
      className="flex flex-wrap items-center gap-3 text-sm"
    >
      <label className="flex items-center gap-1">
        <MapPin size={16} />
        Ship to
        <select
          className={style}
          aria-label="Ship to country"
          value={shipToCountry ?? ""}
          onChange={(e) =>
            void change(e.target.value || undefined, displayCurrency)
          }
        >
          <option value="">Choose country</option>
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <select
        className={style}
        aria-label="Display currency"
        value={displayCurrency}
        onChange={(e) => void change(shipToCountry, e.target.value)}
      >
        {CURRENCIES.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
      {status === "error" && (
        <span role="alert">
          Could not save shopping preferences. Try again.
        </span>
      )}
    </fieldset>
  );
}
