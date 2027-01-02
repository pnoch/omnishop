import { Text, TextInput, View } from "react-native";
import { useColors } from "@/hooks/use-colors";
import type { GroupedSearch } from "@/hooks/use-grouped-search";
import { priceFilterStatus } from "@/lib/search-filters";
import { PillFilterRow } from "./pill-filter-row";

export function ExtendedSearchFilters({
  search,
}: {
  search: GroupedSearch;
}) {
  const c = useColors();
  const currency = search.home.displayCurrency || "USD";
  const price = priceFilterStatus(search.filters);
  const { conditions, countries, sources } = search.filterOptions;
  const conditionLabel =
    conditions.find((option) => option.value === search.filters.condition)
      ?.label ?? null;
  const countryLabel =
    countries.find((option) => option.value === search.filters.country)?.label ??
    null;
  const sourceLabel =
    sources.find((option) => option.value === search.filters.source)?.label ??
    null;
  const shippingOptions = [
    { value: "free", label: "Free shipping" },
    { value: "known", label: "Shipping known" },
  ] as const;
  const shippingLabel =
    shippingOptions.find((option) => option.value === search.filters.shipping)
      ?.label ?? null;
  const inputStyle = {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    color: c.foreground,
    backgroundColor: c.surface,
  };
  return (
    <View style={{ gap: 2 }}>
      <View style={{ paddingHorizontal: 16, marginBottom: 8, gap: 4 }}>
        <Text
          style={{
            color: c.muted,
            fontSize: 11,
            fontWeight: "700",
            textTransform: "uppercase",
            letterSpacing: 0.6,
          }}
        >
          Price ({currency})
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TextInput
            accessibilityLabel={`Minimum price (${currency})`}
            value={search.filters.minPrice}
            onChangeText={(minPrice) => search.updateFilters({ minPrice })}
            keyboardType="decimal-pad"
            placeholder="Minimum"
            placeholderTextColor={c.muted}
            style={inputStyle}
          />
          <TextInput
            accessibilityLabel={`Maximum price (${currency})`}
            value={search.filters.maxPrice}
            onChangeText={(maxPrice) => search.updateFilters({ maxPrice })}
            keyboardType="decimal-pad"
            placeholder="Maximum"
            placeholderTextColor={c.muted}
            style={inputStyle}
          />
        </View>
        {price.error !== "" && (
          <Text
            accessibilityRole="alert"
            style={{ color: c.error, fontSize: 12 }}
          >
            {price.error}
          </Text>
        )}
      </View>
      <PillFilterRow
        label="Availability"
        options={["Available only"]}
        selected={search.filters.availableOnly ? "Available only" : null}
        onSelect={(value) =>
          search.updateFilters({ availableOnly: value !== null })
        }
        colors={c}
      />
      {conditions.length > 0 && (
        <PillFilterRow
          label="Condition"
          options={conditions.map((option) => option.label)}
          selected={conditionLabel}
          onSelect={(label) => {
            const value = conditions.find((option) => option.label === label)
              ?.value;
            search.updateFilters({
              condition:
                value === "new" ||
                value === "used" ||
                value === "refurbished"
                  ? value
                  : "any",
            });
          }}
          colors={c}
        />
      )}
      <PillFilterRow
        label="Shipping"
        options={shippingOptions.map((option) => option.label)}
        selected={shippingLabel}
        onSelect={(label) => {
          const value = shippingOptions.find(
            (option) => option.label === label,
          )?.value;
          search.updateFilters({
            shipping:
              value === "free" || value === "known" ? value : "any",
          });
        }}
        colors={c}
      />
      {countries.length > 0 && (
        <PillFilterRow
          label="Country"
          options={countries.map((option) => option.label)}
          selected={countryLabel}
          onSelect={(label) =>
            search.updateFilters({
              country:
                countries.find((option) => option.label === label)?.value ??
                null,
            })
          }
          colors={c}
        />
      )}
      {sources.length > 1 && (
        <PillFilterRow
          label="Source"
          options={sources.map((option) => option.label)}
          selected={sourceLabel}
          onSelect={(label) =>
            search.updateFilters({
              source:
                sources.find((option) => option.label === label)?.value ?? null,
            })
          }
          colors={c}
        />
      )}
    </View>
  );
}
