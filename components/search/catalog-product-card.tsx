import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  Text,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import { formatPrice } from "@shared/currency";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { useColors } from "@/hooks/use-colors";
import type { GroupedSearch } from "@/hooks/use-grouped-search";
import type { CatalogItem, ProductGroup } from "@/lib/grouped-search";
import { compareSearchOffers } from "@/lib/search-offers";
import { shoppingPhoto } from "@/lib/shopping-photos";
import { ProductImage } from "./product-image";
import { useComparisonOptional } from "@/components/compare/comparison-context";
import { comparisonItemFromGroup } from "@/lib/product-comparison";

type CatalogGroup = Extract<ProductGroup, { kind: "catalog" }>;
type ResultRow =
  | { kind: "grid"; id: string; cards: CatalogGroup[] }
  | Exclude<ProductGroup, CatalogGroup>;

export function resultRows(groups: ProductGroup[], columns: number) {
  const rows: ResultRow[] = [];
  for (const group of groups) {
    const previous = rows.at(-1);
    if (group.kind !== "catalog") rows.push(group);
    else if (previous?.kind === "grid" && previous.cards.length < columns)
      previous.cards.push(group);
    else rows.push({ kind: "grid", id: `grid:${group.id}`, cards: [group] });
  }
  return rows;
}

export function CatalogProductCard({
  group,
  search,
  single,
  isTracked,
  isAdding,
  onAdd,
  onTagPress,
  onOpen,
}: {
  group: CatalogGroup;
  search: GroupedSearch;
  single: boolean;
  isTracked: boolean;
  isAdding: boolean;
  onAdd: (item: CatalogItem) => void;
  onTagPress: (item: CatalogItem) => void;
  onOpen: (item: CatalogItem) => void;
}) {
  const c = useColors();
  const comparison = useComparisonOptional();
  const compared = !!comparison && comparison.selectedIds.has(group.id);
  const { product: p, id } = group;
  const photo = shoppingPhoto(id);
  const rows = compareSearchOffers(group.offers, search.home);
  const first = rows[0];
  const delivered = first && Number.isFinite(first.total);
  const price = delivered ? first.total : first?.item;
  const currency = search.home.displayCurrency || "USD";
  const open = !!search.expanded[id];
  const toggle = () => search.expand(id);
  const label = open
    ? "Hide offers"
    : rows.length
      ? `Compare ${rows.length} seller${rows.length === 1 ? "" : "s"}`
      : "Check prices";
  const action = {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: c.surface,
    alignItems: "center",
    justifyContent: "center",
  } as const;
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`View sellers for ${p.name}`}
          onPress={toggle}
          style={{
            height: single ? 220 : 164,
            borderRadius: 20,
            backgroundColor: c.border + "80",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          {photo ? (
            <Image
              resizeMode="contain"
              source={{ uri: photo }}
              style={{ width: "92%", height: "86%" }}
            />
          ) : (
            <ProductImage
              productId={id}
              size={single ? 176 : 108}
              marginRight={0}
            />
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            isTracked ? `Open saved ${p.name}` : `Add ${p.name} to watchlist`
          }
          disabled={isAdding}
          onPress={() => (isTracked ? onOpen(p) : onAdd(p))}
          style={{ ...action, position: "absolute", top: 6, right: 6 }}
        >
          {isAdding ? (
            <ActivityIndicator color={c.primaryText} />
          ) : isTracked ? (
            <IconSymbol name="heart.fill" size={21} color={c.primaryText} />
          ) : (
            <Text style={{ color: c.foreground, fontSize: 25 }}>♡</Text>
          )}
        </Pressable>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${p.name}`}
        onPress={() => onOpen(p)}
        style={{ paddingVertical: 8, gap: 3 }}
      >
        <Text style={{ color: c.muted, fontSize: 12 }}>
          {p.brand} · {p.category}
        </Text>
        <Text
          style={{
            color: c.foreground,
            fontSize: single ? 20 : 15,
            fontWeight: "700",
          }}
        >
          {p.modelNumber}
        </Text>
        {!p.name.includes(p.modelNumber) && (
          <Text style={{ color: c.foreground, fontSize: 13 }}>{p.name}</Text>
        )}
      </Pressable>
      <View style={{ marginTop: "auto", gap: 3 }}>
        {Number.isFinite(price) ? (
          <>
            <Text
              style={{
                color: c.foreground,
                fontSize: single ? 19 : 16,
                fontWeight: "800",
              }}
            >
              {delivered ? "Est." : "From"} {formatPrice(price, currency)}
            </Text>
            <Text style={{ color: c.muted, fontSize: 12 }}>
              {delivered
                ? `With shipping · ${search.home.includeImportEstimate ? "import estimate enabled" : "before duties"}`
                : search.home.shipToCountry
                  ? "Before shipping · delivery unknown"
                  : "Before shipping"}
            </Text>
          </>
        ) : (
          <Text style={{ color: c.muted, fontSize: 13 }}>
            {isAdding
              ? "Checking distributor prices…"
              : search.cache[id] === "loading"
                ? "Checking prices…"
                : first
                  ? "See seller prices"
                  : "No recent price"}
          </Text>
        )}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            marginTop: 4,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${open ? "Hide" : "Compare"} offers for ${p.modelNumber}`}
            accessibilityState={{ expanded: open }}
            onPress={toggle}
            style={{
              flex: 1,
              minHeight: 46,
              justifyContent: "center",
              borderRadius: 24,
              backgroundColor: single ? c.primary : "transparent",
            }}
          >
            <Text
              style={{
                color: single ? "white" : c.primaryText,
                fontWeight: "700",
                textAlign: single ? "center" : "left",
                fontSize: single ? 15 : 13,
              }}
            >
              {label} {open ? "⌃" : "›"}
            </Text>
          </Pressable>
          {comparison && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                compared
                  ? `Remove ${p.name} from comparison`
                  : `Compare ${p.name}`
              }
              accessibilityState={{ selected: compared }}
              style={action}
              onPress={() => {
                const item = comparisonItemFromGroup(group, {
                  home: search.home,
                  budget: search.budget,
                  costs: search.costs,
                  code: search.code,
                });
                if (item) void comparison.toggle(item);
              }}
            >
              <IconSymbol
                name={compared ? "checkmark.circle.fill" : "plus.circle.fill"}
                size={18}
                color={compared ? c.primaryText : c.muted}
              />
            </Pressable>
          )}
          {!isTracked && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Add tags to ${p.name}`}
              style={action}
              onPress={() => {
                if (Platform.OS !== "web")
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onTagPress(p);
              }}
            >
              <IconSymbol name="tag.fill" size={17} color={c.muted} />
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}
