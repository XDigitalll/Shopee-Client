/**
 * Em que fase está a proposta de uma encomenda, do ponto de vista do cliente.
 *
 * O backend só aceita "aceitar proposta" em QUOTED (OrderStateService.approveOrder). Fora dessa fase a página da
 * proposta não deve mostrar os botões Aceitar/Recusar, mesmo que o cliente lá chegue por "Ver cotação".
 *
 *   decision → QUOTED com proposta: o cliente pode aceitar ou recusar.
 *   waiting  → a equipa ainda está a preparar a proposta (CREATED, UNDER_REVIEW, ou QUOTED sem proposta).
 *   closed   → pedido cancelado ou falhado: a proposta já não está disponível.
 *   accepted → qualquer outro estado: a proposta já foi aceite e o pedido seguiu (pagamento, compra, entrega...).
 */
export type QuoteStage = "decision" | "waiting" | "closed" | "accepted";

const WAITING_STATUSES = new Set(["", "CREATED", "UNDER_REVIEW"]);

// CANCELLED e FAILED são os estados finais do backend; os restantes são nomes antigos que a página já tratava.
const CLOSED_STATUSES = new Set([
  "CANCELLED",
  "FAILED",
  "PAYMENT_CANCELLED",
  "ORDER_CANCELLED_BY_CUSTOMER",
  "REFUNDED",
]);

export function quoteStage(status: string | null | undefined, hasQuote: boolean): QuoteStage {
  const normalized = String(status ?? "").trim().toUpperCase();
  if (CLOSED_STATUSES.has(normalized)) return "closed";
  if (normalized === "QUOTED") return hasQuote ? "decision" : "waiting";
  if (WAITING_STATUSES.has(normalized)) return "waiting";
  return "accepted";
}
