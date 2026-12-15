import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const read = (relativePath) => readFileSync(join(root, relativePath), "utf8").replace(/\r\n/g, "\n");

describe("orders page: compact, expandable cards", () => {
  const page = read("app/(client)/orders/page.tsx");

  it("keeps every card closed until the customer opens it (one at a time)", () => {
    assert.match(page, /const detailsOpen = openedOrderId === order\.id;/);
    assert.doesNotMatch(page, /Boolean\(activeClarification\)\s*;/);
    assert.match(page, /aria-expanded=\{detailsOpen\}/);
    assert.match(page, /onClick=\{toggleDetails\}/);
    assert.match(page, /\{detailsOpen \? \(\s*<div id=\{`order-details-\$\{order\.id\}`\}/);
  });

  it("shows a signal on the closed card when there is something to do", () => {
    assert.match(page, /const pendingActionLabel =/);
    for (const label of ["Responder à equipa", "Corrigir informações", "Cotação pronta: decide", "Enviar comprovativo", "Escolher morada", "Confirmar receção"]) {
      assert.ok(page.includes(`"${label}"`), `missing action signal: ${label}`);
    }
    assert.match(page, /Por fazer · \{pendingActionLabel\}/);
    assert.match(page, /const updateLabel = !pendingActionLabel && unreadUpdates > 0/);
  });

  it("shows the purchase proof after the order leaves PURCHASED", () => {
    assert.match(page, /const hasPurchaseProof = isExternal && Boolean\(order\.purchaseProofUrl\);/);
    assert.match(page, /\{detailsOpen && hasPurchaseProof && order\.purchaseProofUrl \? \(/);
    assert.doesNotMatch(page, /order\.status === "PURCHASED" && order\.purchaseConfirmedAt && order\.purchaseProofUrl/);
  });
});

describe("navigation: Pedidos always opens the list", () => {
  const shell = read("components/client-shell.tsx");

  it("does not jump straight to a quote or payment page", () => {
    assert.match(shell, /const ordersAttentionHref = "\/orders";/);
    assert.doesNotMatch(shell, /normalizeOrderAttentionHref/);
    assert.match(shell, /NotificationBadge count=\{attentionCount\}/);
  });
});
