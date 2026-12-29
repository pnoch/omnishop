import photos from "../assets/images/shopping-photos.json";

// MikroTik product page images, keyed by catalog ID so similar variants never share a photo.
const catalogPhotos = new Map<string, string>(Object.entries(photos));
export function shoppingPhoto(productId: string) {
  return catalogPhotos.get(productId);
}
