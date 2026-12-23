import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

import { computeOrderStats, rawOrderVisibleTotal } from "../lib/order-money.ts";
import { purchaseGroupErrorAction, purchaseGroupFromList } from "../lib/order-purchase-group.ts";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

/** A conta que a rota /api/orders/my-stats fazia antes da Fase D, copiada tal como estava. */
function oldStats(orders) {
  const delivered = orders.filter((order) => String(order.status || "") === "DELIVERED").length;
  const inProgress = orders.filter((order) => !["DELIVERED", "CANCELLED"].includes(String(order.status || ""))).length;
  const totalSpent = orders
    .filter((order) => String(order.status || "") !== "CANCELLED")
    .reduce((sum, order) => sum + rawOrderVisibleTotal(order), 0);
  return { totalOrders: orders.length, inProgress, delivered, totalSpent };
}

const orders = [
  { id: 1, type: "EXTERNAL", status: "QUOTED", quote: { finalAmountWithDeliveryMzn: 1250.5 }, totalAmount: 900 },
  { id: 2, type: "EXTERNAL", status: "DELIVERED", quote: { finalAmountMzn: 300 }, totalAmount: 0 },
  { id: 3, type: "INTERNAL", status: "CANCELLED", totalAmount: 999 },
  { id: 4, type: "INTERNAL", status: "PAID", totalAfterDiscount: 410.25, totalAmount: 450 },
  { id: 5, type: "INTERNAL", status: "PENDING_PAYMENT", payment: { amount: 77 } },
  { id: 6, type: "INTERNAL", status: "DELIVERED", totalAmount: "120.10" },
  { id: 7, type: null, status: null },
  { id: 8, type: "EXTERNAL", status: "TO_PURCHASE", quote: null, totalAmount: -5 },
];

describe("Fase D — lista de encomendas leve no site", () => {
  test("os números do topo são exactamente os que a rota antiga calculava", () => {
    assert.deepEqual(computeOrderStats(orders), oldStats(orders));
    assert.deepEqual(computeOrderStats([]), oldStats([]));
    for (let size = 1; size <= orders.length; size++) {
      assert.deepEqual(computeOrderStats(orders.slice(0, size)), oldStats(orders.slice(0, size)));
    }
  });

  test("o grupo de uma encomenda é o que as páginas tiravam da lista completa", () => {
    const list = [
      { id: 10, purchaseGroupKey: "G1" },
      { id: 11, purchaseGroupKey: null },
      { id: 12, purchaseGroupKey: "G1" },
      { id: 13, purchaseGroupKey: "G2" },
    ];
    for (const opened of list) {
      const old = list.filter((item) => opened.purchaseGroupKey && item.purchaseGroupKey === opened.purchaseGroupKey);
      const expected = opened.purchaseGroupKey ? old : [opened];
      assert.deepEqual(purchaseGroupFromList(list, String(opened.id)), expected);
    }
    assert.deepEqual(purchaseGroupFromList(list, "999"), []);
    assert.deepEqual(purchaseGroupFromList([], "10"), []);
  });

  test("a página de pedidos pede a lista leve uma só vez e o histórico só ao abrir", () => {
    const page = read("app/(client)/orders/page.tsx");
    assert.match(page, /fetchWithToken<Order\[\]>\("\/api\/orders\/my-orders\?view=summary", token\)/);
    assert.doesNotMatch(page, /\/api\/orders\/my-stats/);
    assert.match(page, /setStats\(computeOrderStats\(/);
    assert.match(page, /fetchWithToken<Order\[\]>\(`\/api\/orders\/my-orders\/\$\{orderId\}`, token\)/);
    assert.match(page, /order\.trackingDetailSteps \?\? timelineSteps\[order\.id\]/);
    assert.match(page, /A carregar o histórico/);
  });

  test("pagamento, cotação, recibo e extracto pedem só a sua encomenda e as da mesma compra", () => {
    for (const path of [
      "app/(client)/orders/[id]/payment/page.tsx",
      "app/(client)/orders/[id]/quote/page.tsx",
      "app/(client)/orders/[id]/receipt/page.tsx",
      "app/(client)/orders/[id]/billing/page.tsx",
    ]) {
      const source = read(path);
      assert.match(source, /`\/api\/orders\/my-orders\/\$\{orderId\}`/, path);
      assert.doesNotMatch(source, /"\/api\/orders\/my-orders"/, path);
    }
  });

  test("encomenda de outro cliente: lista vazia, sem descarregar a lista completa", () => {
    const notFound = "Pedido não encontrado (id=42)";
    assert.equal(purchaseGroupErrorAction(404, notFound, false), "empty");
    assert.equal(purchaseGroupErrorAction(404, notFound, true), "empty");
    assert.equal(purchaseGroupErrorAction(404, null, false), "empty");
  });

  test("servidor antigo sem o endereço novo: procura na lista completa, como antes", () => {
    assert.equal(purchaseGroupErrorAction(404, "Endpoint nao encontrado.", false), "fallback");
    assert.equal(purchaseGroupErrorAction(404, "Endpoint nao encontrado.", true), "fallback");
    assert.equal(purchaseGroupErrorAction(405, null, true), "fallback");
    assert.equal(purchaseGroupErrorAction(501, null, true), "fallback");
    assert.equal(purchaseGroupErrorAction(500, "Erro interno no servidor", false), "fallback");
    assert.equal(purchaseGroupErrorAction(400, null, false), "fallback");
  });

  test("depois de o endereço novo responder bem, um 500 é erro verdadeiro (sem o pedido pesado)", () => {
    assert.equal(purchaseGroupErrorAction(500, "Erro interno no servidor", true), "relay");
    assert.equal(purchaseGroupErrorAction(400, null, true), "relay");
    for (const status of [401, 403, 409, 429, 503]) {
      assert.equal(purchaseGroupErrorAction(status, null, false), "relay", String(status));
      assert.equal(purchaseGroupErrorAction(status, null, true), "relay", String(status));
    }
  });

  test("a rota do grupo usa estas decisões e deixa de insistir num servidor antigo durante 10 minutos", () => {
    const route = read("app/api/orders/my-orders/[id]/route.ts");
    assert.match(route, /\/orders\/\$\{id\}\/purchase-group/);
    assert.match(route, /purchaseGroupErrorAction\(response\.status, messageOf\(text\), endpointKnownToWork\)/);
    assert.match(route, /const MISSING_RETRY_MS = 10 \* 60_000;/);
    assert.match(route, /if \(Date\.now\(\) < endpointMissingUntil\)/);
    assert.match(route, /endpointKnownToWork = true;/);
    assert.match(route, /purchaseGroupFromList\(page\.content \|\| \[\], id\)/);
    assert.match(route, /if \(!\/\^\\d\+\$\/\.test\(id\)\)/);
  });

  test("a lista completa continua a ser o padrão; só view=summary a torna leve", () => {
    const route = read("app/api/orders/my-orders/route.ts");
    assert.match(route, /if \(url\.searchParams\.get\("view"\) === "summary"\)/);
    assert.match(read("app/api/orders/my-stats/route.ts"), /computeOrderStats\(page\.content \|\| \[\]\)/);
    assert.match(read("app/page.tsx"), /"orders\/me\?page=0&size=1&view=summary"/);
  });
});
