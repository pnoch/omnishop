import { useMemo, useEffect, useState, useCallback } from "react";
import {
  Text,
  TouchableOpacity,
  View,
  Animated,
  Image,
  useWindowDimensions,
} from "react-native";
import { useColors } from "@/hooks/use-colors";
import { DistributorListing } from "@/lib/types";
import { formatPrice } from "@shared/currency";
import { convertPrice, getDisplayPrice, selectBestListing } from "@/lib/currency";
import {
  formatLastRefreshed,
  getLastRefreshedColor,
} from "@/lib/last-refreshed";
import { IconSymbol } from "@/components/ui/icon-symbol";
import type { Product } from "@/lib/types";

// ─── ProductInfoCard ─────────────────────────────────────────────────────────

interface ProductInfoCardProps {
  product: Product;
  listings: DistributorListing[];
  visibleListings: DistributorListing[];
  lastUpdatedAt?: string;
  displayCurrency: string;
  productImage: string | null;
  /** Original source used if the thumbnail cannot load. */
  productImageFallback?: string | null;
  onEditDetails?: () => void;
}

export function ProductInfoCard({
  product,
  listings,
  visibleListings,
  lastUpdatedAt,
  displayCurrency,
  productImage,
  productImageFallback,
  onEditDetails,
}: ProductInfoCardProps) {
  const colors = useColors();
  const { width: windowWidth } = useWindowDimensions();
  const compactHero = windowWidth < 600;
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [imageErrorFor, setImageErrorFor] = useState<string | null>(null);
  const [fallbackFor, setFallbackFor] = useState<string | null>(null);
  const usingFallback =
    fallbackFor != null &&
    fallbackFor === productImage &&
    Boolean(productImageFallback);
  const imageSrc = usingFallback ? productImageFallback : productImage;
  const imageError = productImage != null && imageErrorFor === productImage;
  const imageOpacity = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    imageOpacity.setValue(0);
    // The fallback is keyed by the thumbnail URL, so a new image naturally
    // stops matching it; no synchronous state reset is needed here.
    if (productImage) {
      Animated.timing(imageOpacity, {
        toValue: 1,
        duration: 420,
        useNativeDriver: true,
      }).start();
    }
  }, [product.id, productImage, imageOpacity]);
  const handleImageError = useCallback(() => {
    // A failed thumbnail should not hide an image that the original source can
    // still serve; fall back once, then show the placeholder.
    if (
      !usingFallback &&
      productImageFallback &&
      productImageFallback !== productImage
    ) {
      setFallbackFor(productImage);
      return;
    }
    setImageErrorFor(productImage ?? null);
  }, [productImage, productImageFallback, usingFallback]);

  const primary22 = useMemo(() => colors.primary + "22", [colors.primary]);

  const inStockCount = useMemo(
    () => listings.filter((l) => l.stockStatus === "in_stock").length,
    [listings],
  );

  const displayBest = useMemo(
    () => getDisplayPrice(visibleListings, displayCurrency),
    [visibleListings, displayCurrency],
  );
  const bestPriceDisplay = useMemo(
    () =>
      displayBest
        ? formatPrice(displayBest.price, displayCurrency)
        : "Price unavailable",
    [displayBest, displayCurrency],
  );

  const lastRefreshedData = useMemo(() => {
    const d = lastUpdatedAt ? new Date(lastUpdatedAt) : null;
    const refreshTime =
      lastUpdatedAt && d && !isNaN(d.getTime())
        ? d.toISOString()
        : product.lastRefreshed;
    const refreshColor = getLastRefreshedColor(refreshTime);
    const colorMap = {
      green: colors.successText,
      yellow: colors.warningText,
      red: colors.errorText,
      gray: colors.muted,
    };
    return { refreshTime, refreshColor, colorMap };
  }, [
    lastUpdatedAt,
    product.lastRefreshed,
    colors.successText,
    colors.warningText,
    colors.errorText,
    colors.muted,
  ]);

  const currencyConverterData = useMemo(() => {
    const best = selectBestListing(visibleListings, {
      currency: displayCurrency,
      stock: "in_stock",
    });
    if (!best || best.listing.currency === displayCurrency) return null;
    return { bestListing: best.listing, convertedPrice: best.price };
  }, [displayCurrency, visibleListings]);

  return (
    <View
      style={{
        marginHorizontal: 16,
        backgroundColor: colors.surface,
        borderRadius: 24,
        padding: 16,
        borderWidth: 1,
        borderColor: colors.border,
        marginBottom: 16,
        overflow: "hidden",
      }}
    >
      {productImage && !imageError ? (
        <Animated.View
          style={{
            opacity: imageOpacity,
            marginHorizontal: -16,
            marginTop: -16,
            marginBottom: 14,
          }}
        >
          <Image
            source={{ uri: imageSrc! }}
            accessibilityLabel={`${product.name} image`}
            onError={handleImageError}
            style={
              compactHero
                ? {
                    width: "100%",
                    height: 180,
                    backgroundColor: colors.border + "33",
                  }
                : {
                    width: "100%",
                    aspectRatio: 16 / 9,
                    maxHeight: 360,
                    backgroundColor: colors.border + "33",
                  }
            }
            resizeMode="contain"
          />
        </Animated.View>
      ) : (
        <View
          style={{
            marginHorizontal: -16,
            marginTop: -16,
            marginBottom: 14,
            height: 56,
            flexDirection: "row",
            gap: 8,
            backgroundColor: colors.border + "33",
            alignItems: "center",
            justifyContent: "center",
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
          }}
        >
          <IconSymbol name="photo" size={18} color={colors.muted} />
          <Text
            style={{ color: colors.muted, fontSize: 12 }}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            No image yet
          </Text>
        </View>
      )}
      <Text style={{ color: colors.muted, fontSize: 12 }}>
        {displayBest?.orderable
          ? "Best price before shipping"
          : "Lowest listed price before shipping"}
      </Text>
      <Text
        style={{
          color: colors.foreground,
          fontSize: 24,
          fontWeight: "700",
          marginVertical: 4,
        }}
      >
        {bestPriceDisplay}
      </Text>
      <Text style={{ color: colors.muted, fontSize: 13 }}>
        {inStockCount} in stock · {listings.length} distributors
      </Text>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ expanded: detailsOpen }}
        onPress={() => setDetailsOpen((v) => !v)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          minHeight: 44,
        }}
      >
        <Text style={{ color: colors.primaryText, fontWeight: "600" }}>
          Product details
        </Text>
        <IconSymbol
          name={detailsOpen ? "chevron.up" : "chevron.down"}
          size={16}
          color={colors.primaryText}
        />
      </TouchableOpacity>
      {detailsOpen && (
        <>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 10,
            }}
          >
            <View
              style={{
                backgroundColor: primary22,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 5,
              }}
            >
              <Text
                style={{
                  color: colors.primaryText,
                  fontWeight: "600",
                  fontSize: 13,
                }}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {product.brand}
              </Text>
            </View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                flexShrink: 1,
                marginLeft: 8,
              }}
            >
              <Text
                style={{ color: colors.muted, fontSize: 13, flexShrink: 1 }}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {product.category}
              </Text>
              {onEditDetails && (
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={onEditDetails}
                  hitSlop={8}
                  style={{ padding: 2 }}
                  accessibilityLabel="Edit product details"
                  accessibilityRole="button"
                >
                  <IconSymbol name="pencil" size={14} color={colors.muted} />
                </TouchableOpacity>
              )}
            </View>
          </View>
          <Text
            style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}
            numberOfLines={4}
            ellipsizeMode="tail"
          >
            {product.description || "No description available."}
          </Text>
          <View
            style={{
              marginTop: 12,
              borderRadius: 10,
              overflow: "hidden",
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            {[
              { label: "Brand", value: product.brand },
              ...(product.id.startsWith("retail-") ? [] : [{ label: "Model", value: product.modelNumber }]),
              ...(product.retailVariant
                ? [{
                    label: "Variant",
                    value: product.retailVariant.sku
                      ? `${product.retailVariant.title} · ${product.retailVariant.sku}`
                      : product.retailVariant.title,
                  }]
                : []),
              { label: "Category", value: product.category },
              ...(product.imageUrl
                ? [{ label: "Image", value: "Available" }]
                : []),
            ].map((row, idx) => (
              <View
                key={row.label}
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  backgroundColor:
                    idx % 2 === 0 ? colors.background : colors.surface,
                }}
              >
                <Text
                  style={{
                    color: colors.muted,
                    fontSize: 12,
                    fontWeight: "600",
                  }}
                >
                  {row.label}
                </Text>
                <Text
                  style={{
                    color: colors.foreground,
                    fontSize: 13,
                    fontWeight: "600",
                    flexShrink: 1,
                    marginLeft: 8,
                  }}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {row.value}
                </Text>
              </View>
            ))}
          </View>
        </>
      )}
      {/* Last Refreshed Indicator */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          paddingTop: 10,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        }}
      >
        <IconSymbol
          name="arrow.clockwise"
          size={14}
          color={lastRefreshedData.colorMap[lastRefreshedData.refreshColor]}
        />
        <Text
          style={{
            color: lastRefreshedData.colorMap[lastRefreshedData.refreshColor],
            fontSize: 12,
            fontWeight: "500",
          }}
        >
          Last refreshed: {formatLastRefreshed(lastRefreshedData.refreshTime)}
        </Text>
      </View>
      {/* Currency Converter Widget — shows best in-stock price in user's preferred currency */}
      {currencyConverterData && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            flexWrap: "wrap",
            marginTop: 10,
            paddingTop: 10,
            borderTopWidth: 1,
            borderTopColor: colors.border,
          }}
        >
          <IconSymbol
            name="arrow.left.arrow.right"
            size={14}
            color={colors.muted}
          />
          <Text style={{ color: colors.muted, fontSize: 12 }}>
            Best in-stock price in
          </Text>
          <View
            style={{
              backgroundColor: primary22,
              borderRadius: 8,
              paddingHorizontal: 7,
              paddingVertical: 2,
            }}
          >
            <Text
              style={{
                color: colors.primaryText,
                fontSize: 12,
                fontWeight: "700",
              }}
            >
              {displayCurrency}
            </Text>
          </View>
          <View style={{ flex: 1, alignItems: "flex-end" }}>
            <Text
              style={{
                color: colors.foreground,
                fontWeight: "700",
                fontSize: 14,
              }}
            >
              {formatPrice(
                currencyConverterData.convertedPrice,
                displayCurrency,
              )}
            </Text>
            {currencyConverterData.bestListing.currency !== displayCurrency &&
              (() => {
                const rate = convertPrice(
                  1,
                  currencyConverterData.bestListing.currency,
                  displayCurrency,
                );
                return rate !== null ? (
                  <Text
                    style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}
                  >
                    1 {currencyConverterData.bestListing.currency} ={" "}
                    {rate.toFixed(4)} {displayCurrency}
                  </Text>
                ) : null;
              })()}
          </View>
        </View>
      )}
    </View>
  );
}
