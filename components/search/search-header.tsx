import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { CURRENCIES } from "@shared/currency";
import { getCountry } from "@shared/countries";
import { CountryPicker } from "@/components/ui/country-picker";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { useColors } from "@/hooks/use-colors";
import type { GroupedSearch } from "@/hooks/use-grouped-search";

export function ShoppingPreferences({ search }: { search: GroupedSearch }) {
  const c = useColors();
  const [picker, setPicker] = useState<"country" | "currency" | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const { shipToCountry, displayCurrency = "USD" } = search.preferences;
  const name = getCountry(shipToCountry ?? "")?.name ?? "Choose country";
  async function apply(country: string | undefined, currency: string) {
    setPicker(null);
    setError(false);
    setSaving(true);
    try {
      await search.setPreferences({
        shipToCountry: country,
        displayCurrency: currency,
      });
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }
  const button = {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 44,
  } as const;
  return (
    <>
      <View
        style={{
          ...button,
          justifyContent: "space-between",
          marginHorizontal: 16,
        }}
      >
        <Pressable
          style={{ ...button, flexShrink: 1 }}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel={`Ship to: ${name}`}
          onPress={() => setPicker("country")}
        >
          <IconSymbol name="location.fill" size={16} color={c.muted} />
          <Text style={{ color: c.foreground, fontSize: 13, flexShrink: 1 }}>
            Ship to <Text style={{ fontWeight: "700" }}>{name}</Text>
          </Text>
          <IconSymbol name="chevron.down" size={14} color={c.muted} />
        </Pressable>
        <Pressable
          style={button}
          disabled={saving}
          accessibilityRole="button"
          accessibilityState={{ expanded: picker === "currency" }}
          accessibilityLabel={`Display currency: ${displayCurrency}`}
          onPress={() => setPicker(picker === "currency" ? null : "currency")}
        >
          <Text
            style={{ color: c.foreground, fontSize: 13, fontWeight: "700" }}
          >
            {displayCurrency}
          </Text>
          <IconSymbol name="chevron.down" size={14} color={c.muted} />
        </Pressable>
      </View>
      {error && (
        <Text
          accessibilityRole="alert"
          style={{ marginHorizontal: 16, color: c.errorText }}
        >
          Could not save shopping preferences. Try again.
        </Text>
      )}
      {picker === "country" && (
        <CountryPicker
          visible
          value={shipToCountry}
          onClose={() => setPicker(null)}
          onSelect={(code) => void apply(code, displayCurrency)}
        />
      )}
      {picker === "currency" && (
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 6,
            paddingHorizontal: 16,
          }}
        >
          {CURRENCIES.map((code) => (
            <Pressable
              key={code}
              accessibilityRole="button"
              accessibilityLabel={`Use ${code}`}
              accessibilityState={{ selected: displayCurrency === code }}
              onPress={() => void apply(shipToCountry, code)}
              style={{
                minHeight: 44,
                minWidth: 54,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 16,
                backgroundColor:
                  displayCurrency === code ? c.foreground : c.surface,
              }}
            >
              <Text
                style={{
                  color: displayCurrency === code ? c.surface : c.foreground,
                }}
              >
                {code}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </>
  );
}
