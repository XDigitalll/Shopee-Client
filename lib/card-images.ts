import type { CatalogProduct } from "@/lib/catalog";
import type { Product } from "@/lib/types";

/** Most photos a product card lets the customer swipe through (the rest are on the product page). */
export const CARD_MAX_IMAGES = 5;

type GalleryImage = { thumbnailUrl?: string | null; originalUrl?: string | null; primaryImage?: boolean | null; displayOrder?: number | null };

/** Main photo first, then the gallery order; thumbnails preferred (lighter), no repeats. */
function orderedUrls(gallery: GalleryImage[] = [], extra: (string | null | undefined)[] = []) {
  const sorted = [...gallery].sort(
    (a, b) => Number(Boolean(b.primaryImage)) - Number(Boolean(a.primaryImage)) || (a.displayOrder ?? 0) - (b.displayOrder ?? 0),
  );
  const urls = [...sorted.map((img) => img.thumbnailUrl || img.originalUrl), ...extra].filter(Boolean) as string[];
  return Array.from(new Set(urls)).slice(0, CARD_MAX_IMAGES);
}

/** Photos for a store product card (GET /products returns the whole gallery). */
export function storeCardImages(product: Product): string[] {
  const urls = orderedUrls(product.gallery, [product.primaryThumbnailUrl, product.primaryImageUrl, ...(product.images ?? [])]);
  // A gallery thumbnail and its original are the same photo: keep only one per gallery entry.
  return product.gallery?.length ? urls.filter((url) => !product.gallery!.some((img) => img.originalUrl === url && img.thumbnailUrl && img.thumbnailUrl !== url)) : urls;
}

/** Photos for an "Escolhas da ShopeeMz" card (GET /catalog/products returns all images). */
export function catalogCardImages(product: CatalogProduct): string[] {
  return orderedUrls(product.images);
}
