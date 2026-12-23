import type { Order, OrderStats } from "@/lib/types";

type MoneyOrder = Pick<Order, "type" | "totalAmount" | "totalAfterDiscount" | "quote" | "payment">;

function positive(value: unknown) {
  const amount = Number(value || 0);
  return amount > 0 ? amount : undefined;
}

export function orderVisibleTotal(order?: MoneyOrder | null) {
  const isExternal = String(order?.type ?? "").toUpperCase() === "EXTERNAL";
  return Number(
    (isExternal ? positive(order?.quote?.finalAmountWithDeliveryMzn) : undefined)
      || (isExternal ? positive(order?.quote?.finalAmountMzn) : undefined)
      || positive(order?.totalAfterDiscount)
      || positive(order?.totalAmount)
      || positive(order?.payment?.amount)
      || 0
  );
}

export function rawOrderVisibleTotal(order: Record<string, unknown>) {
  const payment = order.payment as Record<string, unknown> | undefined;
  const quote = order.quote as Record<string, unknown> | undefined;
  const isExternal = String(order.type ?? "").toUpperCase() === "EXTERNAL";

  return Number(
    (isExternal ? positive(quote?.finalAmountWithDeliveryMzn) : undefined)
      || (isExternal ? positive(quote?.finalAmountMzn) : undefined)
      || positive(order.totalAfterDiscount)
      || positive(order.totalAmount)
      || positive(payment?.amount)
      || 0
  );
}

/**
 * Os números do topo de "Os meus pedidos", a partir da mesma lista de encomendas que a página mostra.
 * É a mesma conta que a rota /api/orders/my-stats sempre fez (que agora também usa esta função):
 * assim a página deixou de pedir as mesmas 100 encomendas duas vezes a cada actualização.
 */
export function computeOrderStats(orders: Record<string, unknown>[]): OrderStats {
  const delivered = orders.filter((order) => String(order.status || "") === "DELIVERED").length;
  const inProgress = orders.filter((order) => !["DELIVERED", "CANCELLED"].includes(String(order.status || ""))).length;
  const totalSpent = orders
    .filter((order) => String(order.status || "") !== "CANCELLED")
    .reduce((sum, order) => sum + rawOrderVisibleTotal(order), 0);

  return {
    totalOrders: orders.length,
    inProgress,
    delivered,
    totalSpent,
  };
}
