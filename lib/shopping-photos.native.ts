import { Image } from "react-native";
import { shoppingPhotoAssets } from "./shopping-photo-assets";

function assetUri(source: unknown) {
  if (typeof source === "string") return source;
  if (source && typeof source === "object" && "uri" in source) {
    const uri = (source as { uri?: unknown }).uri;
    if (typeof uri === "string") return uri;
  }
  if (typeof source === "number") return Image.resolveAssetSource(source)?.uri;
  return undefined;
}

// MikroTik product page images, keyed by catalog ID so similar variants never share a photo.
const catalogPhotos = new Map<string, string>();
for (const [id, source] of Object.entries(shoppingPhotoAssets)) {
  const uri = assetUri(source);
  if (uri) catalogPhotos.set(id, uri);
}

export function shoppingPhoto(productId: string, storeImage?: string) {
  if (
    productId.startsWith("retail-") &&
    storeImage &&
    /^https:\/\/cdn\.shopify\.com\/s\/files\/[\w/.-]+\.(?:jpg|jpeg|webp|png)\?width=180$/i.test(
      storeImage,
    )
  )
    return storeImage;
  return catalogPhotos.get(productId);
}
