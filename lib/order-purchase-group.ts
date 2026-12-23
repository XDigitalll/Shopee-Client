type ListedOrder = Record<string, unknown>;

/**
 * O que as páginas de uma encomenda sempre usaram da lista completa: a encomenda aberta e as outras da mesma
 * compra (mesma purchaseGroupKey), pela ordem da lista. Encomenda que não está na lista: lista vazia.
 */
export function purchaseGroupFromList(orders: ListedOrder[], orderId: string): ListedOrder[] {
  const opened = orders.find((order) => String(order.id) === orderId);
  if (!opened) {
    return [];
  }
  const groupKey = opened.purchaseGroupKey;
  return groupKey ? orders.filter((order) => order.purchaseGroupKey === groupKey) : [opened];
}

/** Resposta de um servidor que ainda não tem /orders/{id}/purchase-group (mensagem fixa do servidor antigo). */
export const MISSING_ENDPOINT_MESSAGE = "Endpoint nao encontrado";

/**
 * O que fazer com uma resposta de erro de /orders/{id}/purchase-group:
 * - "empty": a encomenda não é do cliente, não existe ou foi apagada → lista vazia, como antes ("não está na lista");
 * - "fallback": o servidor ainda não tem este endereço → procurar na lista completa, como antes;
 * - "relay": erro verdadeiro (sessão, base de dados, falha) → devolver tal como veio.
 *
 * Um 400/500 só conta como "servidor antigo" enquanto o endereço novo nunca respondeu bem nesta instância:
 * depois disso é um erro verdadeiro e não se repete o pedido pesado da lista completa.
 */
export function purchaseGroupErrorAction(
  status: number,
  message: string | null | undefined,
  endpointKnownToWork: boolean,
): "empty" | "fallback" | "relay" {
  if (status === 404) {
    return String(message ?? "").includes(MISSING_ENDPOINT_MESSAGE) ? "fallback" : "empty";
  }
  if (status === 405 || status === 501) {
    return "fallback";
  }
  if ((status === 400 || status === 500) && !endpointKnownToWork) {
    return "fallback";
  }
  return "relay";
}
