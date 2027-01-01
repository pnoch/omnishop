import { Pressable, Text, View } from "react-native";
import { useColors } from "@/hooks/use-colors";
import { useRetailVariants } from "@/hooks/use-retail-variants";
import { fetchStoreOptions } from "@/lib/server-marketplace";
import type { Product } from "@/lib/types";
import { formatPrice } from "@shared/currency";

export function RetailVariantPicker({
  product,
  onTrack,
}: {
  product: Product;
  onTrack: (product: Product) => void;
}) {
  const colors = useColors();
  const picker = useRetailVariants(product, fetchStoreOptions);
  if (!product.id.startsWith("retail-") || !picker.available) return null;
  const sameAsCurrent = picker.selectedProduct?.id === product.id;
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
        accessibilityLabel={`Choose variant for ${product.name}`}
        accessibilityState={{ expanded: picker.open }}
        onPress={() => void picker.toggle()}
        style={{ paddingVertical: 14, gap: 4 }}
      >
        <Text style={{ color: colors.primaryText, fontWeight: "700" }}>
          {picker.open ? "Hide variants" : "Choose variant"}
        </Text>
        <Text style={{ color: colors.muted, fontSize: 13 }}>
          {product.retailVariant
            ? `Tracking ${product.retailVariant.title}`
            : "Compare exact options and track one as its own product."}
        </Text>
      </Pressable>
      {picker.open && (
        <View style={{ gap: 6, paddingBottom: 14 }}>
          {picker.loading && (
            <Text style={{ color: colors.muted }}>Loading variants…</Text>
          )}
          {picker.error && (
            <Text accessibilityRole="alert" style={{ color: colors.error }}>
              {picker.error}
            </Text>
          )}
          {picker.options?.variants.map((row) => {
            const selected = row.id === picker.selectedId;
            const currency =
              row.currency ??
              picker.options?.currency ??
              product.listings?.[0]?.currency ??
              "USD";
            return (
              <Pressable
                key={row.id}
                accessibilityRole="button"
                accessibilityState={{ selected, disabled: picker.loading }}
                accessibilityLabel={`${selected ? "Selected variant" : "Select variant"} ${row.title}, ${formatPrice(row.price, currency)} ${currency}, ${row.available ? "in stock" : "sold out"}`}
                onPress={() => picker.select(row.id)}
                style={{
                  minHeight: 44,
                  minWidth: 0,
                  justifyContent: "center",
                  borderWidth: 1,
                  borderColor: selected ? colors.primary : colors.border,
                  backgroundColor: selected ? colors.background : colors.surface,
                  borderRadius: 8,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                }}
              >
                <Text
                  style={{
                    color: colors.foreground,
                    fontWeight: selected ? "700" : "500",
                  }}
                >
                  {row.title}
                  {row.sku ? ` · ${row.sku}` : ""}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 13 }}>
                  {formatPrice(row.price, currency)} {currency} ·{" "}
                  {row.available ? "In stock" : "Sold out"}
                </Text>
              </Pressable>
            );
          })}
          {picker.selectedProduct && (
            <Pressable
              accessibilityRole="button"
              disabled={sameAsCurrent}
              accessibilityLabel={
                sameAsCurrent
                  ? "Current variant"
                  : `Track variant ${picker.variant?.title ?? ""}`
              }
              onPress={() => onTrack(picker.selectedProduct!)}
              style={{
                minHeight: 44,
                justifyContent: "center",
                opacity: sameAsCurrent ? 0.6 : 1,
              }}
            >
              <Text style={{ color: colors.primaryText, fontWeight: "700" }}>
                {sameAsCurrent ? "Current variant" : "Track this variant"}
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}
