import { SharedProductCard } from "@/components/products/shared-product-card";
import { catalogEstimatedDeliveryTime, catalogImage, type CatalogProduct } from "@/lib/catalog";
import { catalogWeightNote } from "@/lib/catalog-weight";
import { catalogCardImages } from "@/lib/card-images";
import { MADE_TO_ORDER } from "@/lib/shopping-paths";

export function CatalogCard({ product }: { product: CatalogProduct }) {
  const merchandisingBadge = product.newProduct ? "Novo" : product.bestSeller ? "Mais vendido" : product.recommended ? "Recomendado" : null;
  return (
    <SharedProductCard
      href={`/catalogo/${product.slug}`}
      name={product.name}
      imageUrl={catalogImage(product)}
      imageUrls={catalogCardImages(product)}
      price={Number(product.finalPrice)}
      priceLabel={product.pricingMode === "QUOTE_REQUIRED" ? "Preço sob consulta" : null}
      priceNote={catalogWeightNote(product)}
      badges={[MADE_TO_ORDER.label, ...(merchandisingBadge ? [merchandisingBadge] : [])]}
      availability={`Prazo estimado: ${catalogEstimatedDeliveryTime(product)}`}
      actionLabel={product.pricingMode === "QUOTE_REQUIRED" ? "Solicitar cotação" : "Ver produto"}
    />
  );
}
