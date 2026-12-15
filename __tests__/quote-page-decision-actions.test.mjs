import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { quoteStage } from "../lib/order-quote-stage.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");
const PAGE = "app/(client)/orders/[id]/quote/page.tsx";

// Estados do backend (Model/Enum/OrderStatus.java) depois de a proposta ser aceite.
const AFTER_ACCEPT = [
  "APPROVED", "PENDING_PAYMENT", "PAYMENT_SUBMITTED", "PAYMENT_UNDER_REVIEW", "PAYMENT_REJECTED",
  "PAYMENT_ON_DELIVERY_PENDING", "PAID", "READY_FOR_FULFILLMENT", "PICKING", "PREPARING", "READY_FOR_DELIVERY",
  "TO_PURCHASE", "ORDERED", "PURCHASED", "IN_TRANSIT", "ARRIVED", "OUT_FOR_DELIVERY",
  "AWAITING_DELIVERY_PAYMENT", "DELIVERY_FAILED", "DELIVERED",
];

describe("quoteStage", () => {
  it("só permite decidir em QUOTED com proposta (igual ao backend)", () => {
    assert.equal(quoteStage("QUOTED", true), "decision");
    assert.equal(quoteStage("quoted", true), "decision");
    assert.equal(quoteStage("QUOTED", false), "waiting");
  });

  it("depois do pagamento e em todo o fluxo seguinte a proposta conta como aceite", () => {
    for (const status of AFTER_ACCEPT) assert.equal(quoteStage(status, true), "accepted", status);
  });

  it("pedidos cancelados ou falhados ficam fechados", () => {
    for (const status of ["CANCELLED", "FAILED", "ORDER_CANCELLED_BY_CUSTOMER", "PAYMENT_CANCELLED", "REFUNDED"]) {
      assert.equal(quoteStage(status, true), "closed", status);
    }
  });

  it("pedidos ainda em preparação aguardam proposta", () => {
    for (const status of ["CREATED", "UNDER_REVIEW", "", null, undefined]) {
      assert.equal(quoteStage(status, false), "waiting", String(status));
    }
  });
});

describe("página /orders/[id]/quote", () => {
  const page = read(PAGE);

  it("os botões Aceitar/Recusar só aparecem quando a proposta aguarda decisão", () => {
    assert.match(page, /const canDecide = stage === "decision";/);
    const idx = page.indexOf('"Recusar proposta"');
    const block = page.slice(page.lastIndexOf("{canDecide && !showPaymentSection ? (", idx), idx);
    assert.ok(block.includes('handleAction("approve")') && block.includes('handleAction("cancel")'));
    assert.doesNotMatch(page, /\{!showPaymentSection \? \(\s*<>/);
  });

  it("mostra aviso de proposta aceite ou pedido cancelado em vez dos botões", () => {
    assert.match(page, /Esta proposta já foi aceite\./);
    assert.match(page, /Este pedido foi cancelado\. A proposta já não pode ser aceite nem recusada\./);
    assert.match(page, /href="\/orders"[\s\S]{0,200}Ver estado do pedido/);
  });

  it("o texto Próximo passo deixa de pedir para aceitar quando já foi aceite", () => {
    assert.match(page, /\{nextStepText\}/);
    assert.match(page, /Já aceitaste esta proposta/);
  });
});
