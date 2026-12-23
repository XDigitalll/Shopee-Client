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
