// Peso nos produtos do catálogo com preço fixo. O backend diz, em cada produto, se o peso já está no preço
// (weightChargedOnArrival = false) ou se se paga quando chegar a Maputo (true). Sem essa indicação não se promete nada.

type CatalogWeight = { pricingMode?: string | null; weightChargedOnArrival?: boolean | null };

export const WEIGHT_ON_ARRIVAL_NOTE = "+ peso à chegada";

/** Linha curta para os cartões e a barra de compra; null se o peso já está no preço ou não se aplica. */
export function catalogWeightNote(product: CatalogWeight | null | undefined) {
  return product?.weightChargedOnArrival === true && product.pricingMode !== "QUOTE_REQUIRED" ? WEIGHT_ON_ARRIVAL_NOTE : null;
}

/** Explicação completa para a página do produto. */
export function catalogWeightInfo(product: CatalogWeight | null | undefined): { onArrival: boolean; title: string; text: string } | null {
  if (!product || product.pricingMode === "QUOTE_REQUIRED" || typeof product.weightChargedOnArrival !== "boolean") return null;
  return product.weightChargedOnArrival
    ? {
        onArrival: true,
        title: "O peso paga-se à chegada",
        text: "O peso não está incluído neste preço. Quando o produto chegar a Maputo, pesamos e dizemos-te o valor a pagar.",
      }
    : { onArrival: false, title: "Peso já incluído no preço", text: "Pagas tudo agora. Não há cobrança de peso quando o produto chegar." };
}
