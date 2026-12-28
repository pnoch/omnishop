import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { getCountry } from "@shared/countries";
import { getDistributorById } from "@shared/distributors";
import { formatPrice } from "@shared/currency";
import { useColors } from "@/hooks/use-colors";
import {
  compareRoutes,
  billedWeight,
  dimensionFields,
  dimensionLabels,
  emptyDimensions,
  deliveryFilters,
  parseAmount,
  validForwarders,
  type DeliveryFilter,
} from "@/lib/delivery-routes";
import type { Destination, LandedCostOptions } from "@/lib/landed-cost";
import type {
  DistributorListing,
  Forwarder,
  ParcelEstimate,
} from "@/lib/types";

export function DeliveryFilters({
  home,
  onChange,
}: {
  home: Destination;
  onChange: (filter: DeliveryFilter) => void;
}) {
  const colors = useColors();
  const router = useRouter();
  const configured =
    validForwarders(home.countryCode, home.forwarders).length > 0;
  return (
    <View style={{ paddingHorizontal: 16, marginBottom: 12, gap: 6 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {(["all", "direct", "forwarding"] as const).map((key) => {
          const active = (home.deliveryFilter ?? "all") === key;
          return (
            <Pressable
              key={key}
              accessibilityLabel={`Delivery: ${deliveryFilters[key]}`}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onChange(key)}
              style={{
                minHeight: 44,
                justifyContent: "center",
                paddingHorizontal: 10,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: active ? colors.primary : colors.border,
                backgroundColor: active
                  ? colors.primary + "18"
                  : colors.surface,
              }}
            >
              <Text
                style={{
                  color: active ? colors.primaryText : colors.foreground,
                  fontWeight: "600",
                  fontSize: 13,
                }}
              >
                {deliveryFilters[key]}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={{ color: colors.muted, fontSize: 12 }}>
        Delivery filters use available shipping estimates. Confirm with the
        store.
      </Text>
      {!configured && (
        <Pressable
          accessibilityRole="button"
          style={{ minHeight: 44, justifyContent: "center" }}
          onPress={() => router.push("/settings?section=shipping")}
        >
          <Text style={{ color: colors.primaryText }}>
            Add forwarding countries
          </Text>
        </Pressable>
      )}
    </View>
  );
}

export function DeliveryRoutes({
  isTracked,
  destination,
  forwarders,
  listings,
  options,
  parcel = { weight: "", quotes: {} },
  editParcel,
  saveParcel,
}: {
  destination: Destination;
  isTracked: boolean;
  forwarders: Forwarder[];
  listings: DistributorListing[];
  options: LandedCostOptions;
  parcel?: ParcelEstimate;
  editParcel: (parcel: ParcelEstimate) => void;
  saveParcel: (parcel: ParcelEstimate) => Promise<void>;
}) {
  const colors = useColors();
  const [expanded, setExpanded] = useState(false);
  const { weight, quotes, sellerQuotes = {} } = parcel;
  const dimensions = parcel.dimensions ?? emptyDimensions;
  const kg = billedWeight(parcel);
  const hasDimensions = [
    dimensions.length,
    dimensions.width,
    dimensions.height,
  ].some((v) => v.trim());
  const [status, setStatus] = useState("");
  const [editingOrder, setEditingOrder] = useState<string[] | null>(null);
  const save = async () => {
    if (
      ((weight.trim() || hasDimensions) && !kg) ||
      (parcel.deliveredTarget?.trim() &&
        !parseAmount(parcel.deliveredTarget)) ||
      Object.values(sellerQuotes).some(
        (value) => value.trim() && parseAmount(value) === null,
      ) ||
      routes.some(
        (f) =>
          quotes[f.country]?.trim() && parseAmount(quotes[f.country]) === null,
      )
    ) {
      setStatus(
        "Check the weight, dimensions, quotes and target. Use positive sizes and a positive divisor.",
      );
      return;
    }
    setStatus("Saving…");
    try {
      await saveParcel(parcel);
      setStatus("Saved for this product");
    } catch {
      setStatus("Could not save. Try again.");
    }
  };
  const routes = validForwarders(destination.countryCode, forwarders);
  const sellers = listings.flatMap((listing) => {
    const distributor = getDistributorById(listing.distributorId);
    return distributor ? [{ listing, distributor }] : [];
  });
  const rows = compareRoutes(
    sellers,
    destination,
    options,
    routes,
    weight,
    quotes,
    sellerQuotes,
    parcel.dimensions,
  );
  const best = rows[0];
  // Keep the active input in place while its quote changes the ranking.
  const displayedRows = editingOrder
    ? [...rows].sort(
        (a, b) =>
          editingOrder.indexOf(a.quoteKey) - editingOrder.indexOf(b.quoteKey),
      )
    : rows;
  const price = (amount: number) => formatPrice(amount, destination.currency);
  const routeName = (via: string | null) =>
    via ? `Via ${getCountry(via)?.name}` : "Direct";
  const input = {
    color: colors.foreground,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 44,
    paddingHorizontal: 12,
  };
  const note = { color: colors.muted, fontSize: 13, lineHeight: 19 };
  return (
    <View
      style={{
        marginHorizontal: 16,
        marginBottom: 14,
        paddingHorizontal: 14,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        borderRadius: 14,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Compare delivery routes"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((v) => !v)}
        style={{ paddingVertical: 14, gap: 5 }}
      >
        <Text style={{ color: colors.primaryText, fontWeight: "700" }}>
          {expanded ? "Hide delivery routes" : "Compare delivery routes"} ·{" "}
          {getCountry(destination.countryCode)?.name}
        </Text>
        <Text style={note}>
          {best?.total != null
            ? `Lowest estimate: ${price(best.total)} · ${routeName(best.via)} · ${best.seller}${best.backOrder ? " (back order)" : ""}`
            : "No complete estimate yet"}
        </Text>
        {rows.some((row) => row.total === null) && (
          <Text style={note}>Some routes need more information.</Text>
        )}
      </Pressable>
      {expanded && (
        <View style={{ gap: 8, paddingBottom: 14 }}>
          <Text style={note}>
            One parcel.{" "}
            {options.taxExempt
              ? "Tax and duty excluded."
              : options.includeImportEstimate
                ? "Includes estimated imports at each applicable border."
                : "Import duty and import VAT excluded."}{" "}
            Confirm shipping and customs fees before ordering.
          </Text>
          {routes.some((f) => f.perKg) && (
            <>
              <Text style={{ color: colors.foreground }}>
                Actual parcel weight (kg)
              </Text>
              <TextInput
                accessibilityLabel="Actual parcel weight (kg)"
                keyboardType="decimal-pad"
                style={input}
                value={weight}
                onChangeText={(weight) => {
                  setStatus("");
                  editParcel({ ...parcel, weight });
                }}
              />
              <Text style={note}>
                Optional box size in cm. The larger of actual weight and volume
                divided by the carrier divisor sets the charge. Confirm the
                divisor with your forwarder.
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {dimensionFields.map((field) => (
                  <View key={field} style={{ flexGrow: 1, flexBasis: 125 }}>
                    <Text style={note}>{dimensionLabels[field]}</Text>
                    <TextInput
                      accessibilityLabel={dimensionLabels[field]}
                      keyboardType="decimal-pad"
                      style={input}
                      value={dimensions[field]}
                      onChangeText={(text) => {
                        setStatus("");
                        editParcel({
                          ...parcel,
                          dimensions: { ...dimensions, [field]: text },
                        });
                      }}
                    />
                  </View>
                ))}
              </View>
              {hasDimensions && (
                <Text style={note}>
                  {kg
                    ? `Billed weight: ${Number(kg.toFixed(4))} kg`
                    : "Enter actual weight, all three dimensions and the divisor."}
                </Text>
              )}
            </>
          )}
          <Text style={note}>
            Enter seller shipping to your address or warehouse. Use 0 for free
            shipping or clear the field to restore the estimate. A forwarding
            quote replaces only the forwarding fee.
          </Text>
          {routes.map((f) => {
            const name = getCountry(f.country)?.name;
            const rates = [
              f.flat != null ? formatPrice(f.flat, f.currency) : null,
              f.perKg != null ? `${formatPrice(f.perKg, f.currency)}/kg` : null,
            ]
              .filter(Boolean)
              .join(" + ");
            return (
              <View key={f.country} style={{ gap: 4 }}>
                <Text style={{ color: colors.foreground }}>
                  {name} · {rates || "No saved fee"}
                </Text>
                <TextInput
                  accessibilityLabel={`${name} forwarding quote`}
                  placeholder={`Quote (${destination.currency})`}
                  placeholderTextColor={colors.muted}
                  keyboardType="decimal-pad"
                  style={input}
                  value={quotes[f.country] ?? ""}
                  onChangeText={(text) => {
                    setStatus("");
                    editParcel({
                      ...parcel,
                      weight,
                      quotes: { ...quotes, [f.country]: text },
                    });
                  }}
                />
              </View>
            );
          })}
          {isTracked ? (
            <>
              <Text style={{ color: colors.foreground }}>
                Delivered price alert ({destination.currency})
              </Text>
              <TextInput
                accessibilityLabel="Delivered price alert"
                style={input}
                keyboardType="decimal-pad"
                placeholder="Target total"
                placeholderTextColor={colors.muted}
                value={parcel.deliveredTarget ?? ""}
                onChangeText={(text) => {
                  setStatus("");
                  editParcel({ ...parcel, deliveredTarget: text });
                }}
              />
              <Text style={note}>
                Save to check all in-stock routes for this destination and
                currency during local price checks. Up to one alert per UTC day.
                Enable notifications and price alerts in Settings. Clear and
                save to turn off.
              </Text>
            </>
          ) : (
            <Text style={note}>
              Add to your watchlist to set a delivered price alert.
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            disabled={status === "Saving…"}
            onPress={() => void save()}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text style={{ color: colors.primaryText, fontWeight: "600" }}>
              Save for Sourcing and Plan order
            </Text>
          </Pressable>
          {!!status && <Text style={note}>{status}</Text>}
          {!rows.length && (
            <Text style={note}>No orderable offers in this region.</Text>
          )}
          {displayedRows.map(
            ({
              via,
              seller,
              backOrder,
              total,
              cost,
              fee,
              reason,
              onwardTax,
              quoteKey,
              blocked,
              quoted,
            }) => (
              <View
                key={quoteKey}
                style={{
                  borderTopWidth: 1,
                  borderColor: colors.border,
                  paddingTop: 10,
                  gap: 3,
                }}
              >
                <Text style={{ color: colors.foreground, fontWeight: "600" }}>
                  {routeName(via)} · {seller}
                  {backOrder ? " (back order)" : ""}
                </Text>
                <Text style={{ color: colors.foreground, fontWeight: "700" }}>
                  {total == null ? reason : price(total)}
                </Text>
                {cost && (
                  <Text style={note}>
                    Item {price(cost.price)} ·{" "}
                    {quoted ? "Quoted shipping" : "Shipping"}{" "}
                    {price(cost.shipping)}
                    {via && typeof fee === "number"
                      ? ` · Forwarding ${price(fee)}`
                      : ""}
                    {cost.storeTax + cost.importEstimate + (onwardTax ?? 0) > 0
                      ? ` · Tax and duty ${price(cost.storeTax + cost.importEstimate + (onwardTax ?? 0))}`
                      : ""}
                  </Text>
                )}
                {!blocked && (
                  <TextInput
                    accessibilityLabel={`Seller shipping for ${seller} to ${via ?? destination.countryCode}`}
                    onFocus={() =>
                      setEditingOrder(rows.map((row) => row.quoteKey))
                    }
                    onBlur={() => setEditingOrder(null)}
                    placeholder={`Seller shipping to ${via ?? destination.countryCode} (${destination.currency})`}
                    placeholderTextColor={colors.muted}
                    keyboardType="decimal-pad"
                    style={input}
                    value={sellerQuotes[quoteKey] ?? ""}
                    onChangeText={(value) => {
                      setStatus("");
                      editParcel({
                        ...parcel,
                        sellerQuotes: { ...sellerQuotes, [quoteKey]: value },
                      });
                    }}
                  />
                )}
              </View>
            ),
          )}
        </View>
      )}
    </View>
  );
}
