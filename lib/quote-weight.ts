// Fase 3.12 — cotação de uma encomenda cobrada por peso. O backend diz se é (quote.weightBilled) e a tarifa actual;
// nas outras encomendas nada muda.
// - Aviso antes de aceitar (decisão E): o peso paga-se à parte, à chegada a Maputo, com a tarifa actual por kg.
// - O envio da cotação é a entrega cobrada pela loja oficial (decisão F), não o percurso entre dois pontos.

export const WEIGHT_SHIPPING_LABEL = "Entrega da loja oficial";
export const WEIGHT_NOTICE_TITLE = "O peso é cobrado à parte, à chegada a Maputo";

export type WeightQuoteInfo = {
  weightBilled?: boolean | null;
  weightRatePerKgMzn?: number | string | null;
};

/** Etiqueta do envio: a de sempre, ou a da entrega da loja oficial nas encomendas por peso. */
export function quoteShippingLabel(quote: WeightQuoteInfo | null | undefined, usual: string) {
  return quote?.weightBilled ? WEIGHT_SHIPPING_LABEL : usual;
}

/** Aviso a mostrar antes de aceitar; null nas encomendas que não são por peso. */
export function weightQuoteNotice(quote: WeightQuoteInfo | null | undefined): { title: string; rate: number | null; text: string } | null {
  if (!quote?.weightBilled) return null;
  const parsed = Number(quote.weightRatePerKgMzn ?? 0);
  const rate = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  return {
    title: WEIGHT_NOTICE_TITLE,
    rate,
    text: "O total desta cotação não inclui o peso. Quando cada pacote chega a Maputo é pesado e recebes a cobrança desse peso, "
      + (rate === null ? "com a tarifa em vigor nesse dia." : "com a tarifa do dia em que chega."),
  };
}
