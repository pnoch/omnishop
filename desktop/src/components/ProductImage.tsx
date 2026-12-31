import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getApiBaseUrl } from "../lib/api-base";
import { shoppingPhoto } from '../../../lib/shopping-photos';

const imageCache = new Map<string, string | null>();

export function ProductImage({
  productId,
  storeImage,
  sourceUrls,
  size = 48,
}: {
  productId: string;
  storeImage?: string;
  sourceUrls?: string[];
  size?: number;
}) {
  const sourceKey = sourceUrls?.join("|") ?? "";
  const knownPhoto = shoppingPhoto(productId, storeImage);
  const [image, setImage] = useState<{ productId: string; url: string | null } | null>(null);
  const imageUrl = knownPhoto ?? (
    image?.productId === productId
      ? image.url
      : (imageCache.get(productId) ?? null));
  const [loadingProductId, setLoadingProductId] = useState<string | null>(() =>
    imageCache.has(productId) ? null : productId,
  );
  const loading = !imageUrl && loadingProductId === productId && !!getApiBaseUrl() && !(productId.startsWith("retail-") && !sourceKey);
  const [errorFor, setErrorFor] = useState<string | null>(null);
  const imgError = errorFor === productId;
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const imgLoaded = loadedFor === productId;

  const [prevProductId, setPrevProductId] = useState(productId);
  if (productId !== prevProductId) {
    setPrevProductId(productId);
    setImage(null);
    setErrorFor(null);
    setLoadedFor(null);
    setLoadingProductId(imageCache.has(productId) ? null : productId);
  }

  // Product detail renders at 96 px; request 2x there so high-DPI displays
  // stay sharp. List rows are 36–48 px and use 96.
  const thumbWidth = size >= 64 ? 192 : 96;

  useEffect(() => {
    if (
      knownPhoto ||
      imageCache.has(productId) ||
      (productId.startsWith("retail-") && !sourceKey)
    )
      return;
    let active = true;
    const base = getApiBaseUrl();
    if (!base) return;
    invoke<{ imageUrl?: string; thumbnailUrl?: string }>("fetch_product_image", {
      apiBaseUrl: base,
      productId,
      thumbWidth,
      ...(sourceKey ? { sourceUrls: sourceKey.split("|") } : {}),
    })
      .then((res) => {
        const raw = res?.thumbnailUrl ?? res?.imageUrl ?? null;
        const url =
          raw && raw.startsWith("/")
            ? `${base.replace(/\/+$/, "")}${raw}`
            : raw;
        imageCache.set(productId, url);
        if (active) {
          setImage({ productId, url });
          setLoadingProductId(null);
        }
      })
      .catch(() => {
        imageCache.set(productId, null);
        if (active) setLoadingProductId(null);
      });
    return () => {
      active = false;
    };
  }, [knownPhoto, productId, sourceKey, thumbWidth]);

  if (loading) {
    return (
      <div
        aria-hidden="true"
        style={{
          width: size,
          height: size,
          borderRadius: 8,
          marginRight: 10,
        }}
        className="shrink-0 skeleton-shimmer rounded-lg"
      />
    );
  }

  if (!imageUrl || imgError) {
    return (
      <div
        aria-hidden="true"
        style={{
          width: size,
          height: size,
          borderRadius: 8,
          marginRight: 10,
        }}
        className="shrink-0 bg-gray-100 dark:bg-gray-700 flex items-center justify-center rounded-lg border border-gray-200 dark:border-gray-600"
        title="No image"
      >
        <span className="text-[10px] text-gray-600 dark:text-gray-300 text-center leading-none">No image</span>
      </div>
    );
  }

  return (
    <div
      style={{ width: size, height: size, marginRight: 10 }}
      className="shrink-0 relative overflow-hidden rounded-lg bg-gray-100 dark:bg-gray-700"
    >
      {!imgLoaded && <div className="absolute inset-0 skeleton-shimmer rounded-lg" aria-hidden="true" />}
      <img
        src={imageUrl}
        alt={productId}
        onLoad={() => setLoadedFor(productId)}
        onError={() => setErrorFor(productId)}
        style={{
          width: size,
          height: size,
          borderRadius: 8,
          objectFit: "cover",
          opacity: imgLoaded ? 1 : 0,
          transition: "opacity 220ms ease",
        }}
        className="shrink-0"
        loading="lazy"
      />
    </div>
  );
}
