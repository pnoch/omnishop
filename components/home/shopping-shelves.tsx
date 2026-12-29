import { useCallback, useMemo, useState } from "react";
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { PRODUCT_CATALOG } from "@shared/catalog";
import { formatPrice } from "@shared/currency";
import { useColors } from "@/hooks/use-colors";
import { useAuth } from "@/hooks/use-auth";
import { useEntitlements } from "@/hooks/use-entitlements";
import { addCatalogProduct } from "@/lib/add-product";
import { activeProducts } from "@/lib/acquired";
import { showAlert } from "@/lib/alert";
import { selectBestListing } from "@/lib/currency";
import {
  computeLocalDropGroups,
  formatDropPct,
  type PriceDrop,
} from "@/lib/price-leaderboard";
import { shoppingPhoto } from "@/lib/shopping-photos";
import { getRecentProductIds } from "@/lib/storage";
import type { Product } from "@/lib/types";
import { PaywallScreen } from "@/components/paywall/paywall-screen";
import { Heading } from "@/components/ui/heading";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { ProductImageFallback } from "@/components/ui/product-image-fallback";

type Item = (typeof PRODUCT_CATALOG)[number];
const sections = ["For you", "Deals", "Recent", "Saved"] as const;
const catalog = new Map(PRODUCT_CATALOG.map((item) => [item.id, item]));
const picks = [
  "mikrotik-crs804-4ddq-hrm",
  "mikrotik-hap-ax3",
  "mikrotik-crs326-24s",
  "mikrotik-rb5009",
  "mikrotik-hex-s",
  "mikrotik-hap-ax2",
  "mikrotik-crs326-4c",
  "mikrotik-crs326-in-r2",
].flatMap((id) => catalog.get(id) ?? []);

function Photo({ item, size }: { item: Item; size: number }) {
  const uri = shoppingPhoto(item.id) || item.imageUrl;
  const [failed, setFailed] = useState<string>();
  if (!uri || uri === failed)
    return <ProductImageFallback size={Math.min(size, 60)} marginRight={0} />;
  return (
    <Image
      source={{ uri }}
      resizeMode="contain"
      style={{ width: "100%", height: size }}
      onError={() => setFailed(uri)}
    />
  );
}

function Feature({
  item,
  drop,
  open,
}: {
  item: Item;
  drop?: PriceDrop;
  open: () => void;
}) {
  const colors = useColors();
  const { width, fontScale } = useWindowDimensions();
  const wide = width >= 660;
  const price = drop && formatPrice(drop.currentPrice, drop.currency);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={open}
      style={{
        overflow: "hidden",
        borderRadius: 25,
        backgroundColor: colors.hero,
        minHeight: wide ? 242 : 204,
        justifyContent: "center",
      }}
    >
      <View
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: "rgba(0,0,0,0.78)",
        }}
      />
      {[0, 1, 2].map((i) => (
        <View
          key={i}
          style={{
            position: "absolute",
            top: "-70%",
            height: "260%",
            width: "35%",
            left: `${31 + i * 14}%`,
            transform: [{ rotate: `${23 + i * 8}deg` }],
            borderRadius: 200,
            backgroundColor: colors.success + "14",
          }}
        />
      ))}
      <View
        style={{
          position: "absolute",
          right: wide ? "3%" : "-14%",
          width: wide ? "48%" : "61%",
          alignItems: "center",
        }}
      >
        <Photo item={item} size={wide ? 225 : 175} />
      </View>
      <View
        style={{
          paddingLeft: wide ? 30 : 18,
          paddingVertical: 22,
          width: fontScale > 1.3 ? "60%" : "54%",
          alignItems: "flex-start",
        }}
      >
        <Text
          style={{
            fontSize: 11,
            fontWeight: "800",
            letterSpacing: 1,
            color: "white",
          }}
        >
          {drop ? `PRICE DROP  ${formatDropPct(drop.dropPct)}` : "FEATURED"}
        </Text>
        <Text
          style={{
            fontSize: wide ? 32 : 23,
            fontWeight: "800",
            letterSpacing: -0.7,
            color: "white",
            marginTop: 10,
          }}
        >
          {item.id === "mikrotik-crs804-4ddq-hrm"
            ? "MikroTik\nCRS804 DDQ"
            : item.name}
        </Text>
        <Text style={{ color: "white", fontSize: 13, marginTop: 6 }}>
          {drop ? `${price} · ${drop.distributorName}` : item.category}
        </Text>
        <View
          style={{
            backgroundColor: "white",
            borderRadius: 24,
            paddingHorizontal: 12,
            paddingVertical: 9,
            marginTop: 16,
            maxWidth: "100%",
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Text
            style={{
              fontWeight: "700",
              fontSize: 12,
              flexShrink: 1,
              color: "black",
            }}
          >
            Compare offers
          </Text>
          <IconSymbol name="chevron.right" size={15} color="black" />
        </View>
      </View>
    </Pressable>
  );
}

function Title({
  title,
  action,
  onPress,
}: {
  title: string;
  action: string;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        marginTop: 12,
        marginBottom: 6,
        gap: 8,
      }}
    >
      <Heading
        style={{
          fontSize: 20,
          fontWeight: "700",
          letterSpacing: -0.6,
          color: colors.foreground,
          flex: 1,
        }}
      >
        {title}
      </Heading>
      <Pressable
        accessibilityRole="button"
        style={{ minHeight: 44, justifyContent: "center" }}
        onPress={onPress}
      >
        <Text
          style={{ color: colors.primaryText, fontSize: 13, fontWeight: "600" }}
        >
          {action}
        </Text>
      </Pressable>
    </View>
  );
}

export function ShoppingShelves({
  watchlist,
  currency,
  reload,
  onViewProduct,
}: {
  watchlist: Product[];
  currency: string;
  reload: () => Promise<void>;
  onViewProduct: (id: string) => void;
}) {
  const colors = useColors();
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const { user } = useAuth();
  const { isPro } = useEntitlements();
  const [section, setSection] = useState<(typeof sections)[number]>("For you");
  const [paywall, setPaywall] = useState(false);
  const [saving, setSaving] = useState<string>();
  const [history, setHistory] = useState<{ profile: string; ids: string[] }>({
    profile: "",
    ids: [],
  });
  const profileId = user?.id == null ? "guest" : String(user.id);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void getRecentProductIds()
        .then((next) => {
          if (active) setHistory({ profile: profileId, ids: next });
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [profileId]),
  );
  const ids = history.profile === profileId ? history.ids : [];
  const saved = useMemo(
    () => new Map(watchlist.map((item) => [item.id, item])),
    [watchlist],
  );
  const recent = ids.flatMap((id) => saved.get(id) ?? catalog.get(id) ?? []);
  const deals = useMemo(
    () =>
      computeLocalDropGroups(
        activeProducts(watchlist).map((product) => ({
          ...product,
          listings: (product.listings ?? []).filter(
            (listing) =>
              listing.stockStatus === "in_stock" &&
              listing.price > 0 &&
              listing.priceHistory?.every(
                (point) => point.priceSource !== "manual",
              ),
          ),
        })),
        "7d",
        currency,
      ),
    [watchlist, currency],
  );
  const drop = deals[0]?.best;
  const feature = (drop && saved.get(drop.productId)) || picks[0];
  const suggestions = picks.filter(
    (item) =>
      item.id !== feature.id &&
      !saved.has(item.id) &&
      !ids.includes(item.id),
  );
  const forYou = section === "For you";
  const browse = () => router.push("/(tabs)/discover");
  const open = (item: Item) =>
    saved.has(item.id)
      ? onViewProduct(item.id)
      : router.push({ pathname: "/search", params: { q: item.modelNumber } });
  const save = async (item: Item) => {
    if (saved.has(item.id)) return onViewProduct(item.id);
    if (saving) return;
    setSaving(item.id);
    try {
      const result = await addCatalogProduct(item, { tags: [], isPro });
      if (result.status === "paywall") return setPaywall(true);
      if (Platform.OS !== "web")
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      await reload();
    } catch {
      showAlert("Couldn’t save product", "Please try again.");
    } finally {
      setSaving(undefined);
    }
  };
  const columns =
    fontScale > 1.4 ? 1 : width >= 1100 ? 4 : width >= 600 ? 3 : 2;
  const card = (item: Item, compact = false) => {
    const product = saved.get(item.id);
    const best =
      product && selectBestListing(product.listings ?? [], { currency });
    const price = best
      ? `${best.listing.priceSource === "manual" ? "Manual" : "From"} ${formatPrice(best.price, currency)}`
      : undefined;
    return (
      <View
        key={item.id}
        style={{
          width: compact ? 96 : `${100 / columns}%`,
          paddingHorizontal: compact ? 0 : 6,
          marginBottom: compact ? 0 : 18,
        }}
      >
        <Pressable
          accessibilityLabel={`${product ? "View" : "Compare"} ${item.name}`}
          accessibilityRole="button"
          onPress={() => open(item)}
        >
          <View
            style={{
              borderRadius: compact ? 16 : 21,
              backgroundColor: colors.foreground + "0B",
              padding: compact ? 8 : 12,
              alignItems: "center",
              justifyContent: "center",
              height: compact ? 80 : width < 360 ? 142 : 169,
            }}
          >
            <Photo item={item} size={compact ? 64 : width < 360 ? 114 : 140} />
          </View>
          {!compact && (
            <Text
              style={{ fontSize: 12, color: colors.foreground, marginTop: 10 }}
            >
              {item.brand} · {item.category}
            </Text>
          )}
          <Text
            style={{
              color: colors.foreground,
              fontSize: compact ? 12 : 15,
              fontWeight: "700",
              marginTop: compact ? 7 : 3,
            }}
            numberOfLines={compact ? 1 : 2}
          >
            {item.name.replace(`${item.brand} `, "")}
          </Text>
          {price ? (
            <Text
              style={{
                color: colors.foreground,
                fontSize: compact ? 11 : 16,
                fontWeight: "700",
                marginTop: 3,
              }}
            >
              {price}
            </Text>
          ) : (
            !compact && (
              <Text
                style={{
                  color: colors.primaryText,
                  fontWeight: "600",
                  marginTop: 5,
                  fontSize: 13,
                }}
              >
                {product ? "View details" : "Compare offers"}
              </Text>
            )
          )}
        </Pressable>
        {!compact && (
          <Pressable
            accessibilityRole="button"
            disabled={!!saving && !product}
            accessibilityState={{ busy: saving === item.id }}
            accessibilityLabel={
              product
                ? `Open saved ${item.name}`
                : `Add ${item.name} to watchlist`
            }
            onPress={() => void save(item)}
            style={{ position: "absolute", top: 2, right: 8, padding: 5 }}
          >
            <View
              style={{
                borderRadius: 20,
                padding: 9,
                backgroundColor: colors.surface,
              }}
            >
              <IconSymbol
                name={saving === item.id ? "clock" : "heart.fill"}
                color={product ? colors.primaryText : colors.muted}
                size={18}
              />
            </View>
          </Pressable>
        )}
      </View>
    );
  };
  const grid = (items: Item[]) => (
    <View
      style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 }}
    >
      {items.map((item) => card(item))}
    </View>
  );
  return (
    <View style={{ paddingHorizontal: 16 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          flexWrap: "wrap",
          marginBottom: 10,
        }}
      >
        {sections.map((name) => (
          <Pressable
            key={name}
            accessibilityRole="tab"
            accessibilityState={{ selected: section === name }}
            onPress={() => setSection(name)}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text
              style={{
                color: section === name ? colors.surface : colors.foreground,
                backgroundColor:
                  section === name ? colors.foreground : "transparent",
                borderRadius: 20,
                overflow: "hidden",
                fontSize: 13,
                fontWeight: "600",
                paddingHorizontal: width < 360 ? 9 : 13,
                paddingVertical: 11,
              }}
            >
              {name}
            </Text>
          </Pressable>
        ))}
      </View>
      {forYou && (
        <>
          <Feature item={feature} drop={drop} open={() => open(feature)} />
          <Title
            title={recent.length ? "Recently viewed" : "Explore switches"}
            action={recent.length ? "See all" : "Browse"}
            onPress={recent.length ? () => setSection("Recent") : browse}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginRight: -16 }}
            contentContainerStyle={{ gap: 10, paddingRight: 16 }}
          >
            {(recent.length
              ? recent
              : suggestions.filter((item) => item.category.includes("Switch"))
            ).map((item) => card(item, true))}
          </ScrollView>
          <Title title="More for you" action="Browse all" onPress={browse} />
          {grid(
            recent.length
              ? suggestions
              : suggestions.filter((item) => !item.category.includes("Switch")),
          )}
        </>
      )}
      {section === "Recent" && (
        <>
          <Title title="Recently viewed" action="Browse all" onPress={browse} />
          {recent.length ? (
            grid(recent)
          ) : (
            <Text style={{ color: colors.foreground }}>
              Products you open will appear here.
            </Text>
          )}
        </>
      )}
      {section === "Saved" && (
        <>
          <Title
            title="Your watchlist"
            action="Open watchlist"
            onPress={() => router.push("/(tabs)/watchlist")}
          />
          {watchlist.length ? (
            grid(watchlist.slice(0, 12))
          ) : (
            <Text style={{ color: colors.foreground }}>
              Tap a heart to save a product.
            </Text>
          )}
        </>
      )}
      {section === "Deals" && (
        <>
          <Title
            title="Price drops this week"
            action="All drops"
            onPress={() => router.push("/(tabs)/drops")}
          />
          {deals.length ? (
            grid(deals.flatMap((group) => saved.get(group.productId) ?? []))
          ) : (
            <Text style={{ color: colors.foreground }}>
              No recent drops on your saved products.
            </Text>
          )}
        </>
      )}
      {paywall && <PaywallScreen visible onClose={() => setPaywall(false)} />}
    </View>
  );
}
