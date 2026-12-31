import photos from "../assets/images/shopping-photos.json";

// MikroTik product page images, keyed by catalog ID so similar variants never share a photo.
const catalogPhotos = new Map<string, string>(Object.entries(photos));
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
