import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  activeLines,
  billingStatus,
  canEditRefundDestination,
  canRemoveLine,
  canSubmitProof,
  customerActionCount,
  hasProposedDestination,
  methodLabel,
  pendingDecisions,
  refundStatusText,
  toAmount,
  validateDestinationForm,
  validateProofForm,
} from "../lib/order-billing.ts";

const line = (id, status = "ACTIVE", priced = true) => ({
  id,
  lineNo: id,
  quantity: 1,
  status,
  price: priced ? { totalMzn: 100 } : null,
});

test("retirar produto: so antes do pagamento, com preco e nunca o ultimo produto", () => {
  const lines = [line(1), line(2), line(3, "REMOVED_BY_CUSTOMER")];
  for (const status of ["QUOTED", "APPROVED", "PENDING_PAYMENT", "PAYMENT_REJECTED"]) {
    assert.equal(canRemoveLine(status, lines[0], lines), true, status);
  }
  for (const status of ["PAID", "TO_PURCHASE", "PURCHASED", "DELIVERED", "CANCELLED", null, undefined]) {
    assert.equal(canRemoveLine(status, lines[0], lines), false, String(status));
  }
  assert.equal(canRemoveLine("QUOTED", lines[2], lines), false, "produto ja retirado");
  assert.equal(canRemoveLine("QUOTED", line(1), [line(1), line(2, "UNAVAILABLE")]), false, "ultimo produto activo");
  assert.equal(canRemoveLine("QUOTED", line(1, "ACTIVE", false), [line(1, "ACTIVE", false), line(2)]), false, "sem cotacao");
  assert.equal(activeLines(lines).length, 2);
});

test("decisoes de preco: so as que esperam pelo cliente", () => {
  const adjustments = [
    { id: 1, outcome: "CUSTOMER_DECISION_PENDING" },
    { id: 2, outcome: "ABSORBED" },
    { id: 3, outcome: "CUSTOMER_ACCEPTED" },
    { id: 4, outcome: "EXPIRED_REMOVED" },
  ];
  assert.deepEqual(pendingDecisions(adjustments).map((item) => item.id), [1]);
});

test("comprovativo: so enquanto a cobranca aguarda pagamento", () => {
  assert.equal(canSubmitProof({ status: "AWAITING_PAYMENT" }), true);
  for (const status of ["PROOF_SUBMITTED", "PAID", "EXPIRED", "CANCELLED", "WAIVED"]) {
    assert.equal(canSubmitProof({ status }), false, status);
  }
});

test("destino do reembolso: editavel so antes de comecar o envio", () => {
  assert.equal(canEditRefundDestination({ status: "REQUESTED" }), true);
  assert.equal(canEditRefundDestination({ status: "APPROVED" }), true);
  for (const status of ["PROCESSING", "PAID", "REJECTED", "CANCELLED"]) {
    assert.equal(canEditRefundDestination({ status }), false, status);
  }
  assert.equal(hasProposedDestination({ destination: { status: "PROPOSED" } }), true);
  assert.equal(hasProposedDestination({ destination: { status: "CONFIRMED" } }), false);
  assert.equal(hasProposedDestination({ destination: null }), false);
});

test("aviso do topo conta decisoes, pagamentos por enviar e destinos por confirmar", () => {
  const count = customerActionCount(
    [{ outcome: "CUSTOMER_DECISION_PENDING" }, { outcome: "ABSORBED" }],
    [{ status: "AWAITING_PAYMENT" }, { status: "PAID" }],
    [{ destinationConfirmationRequired: true }, { destinationConfirmationRequired: false }],
  );
  assert.equal(count, 3);
  assert.equal(customerActionCount([], [], []), 0);
});

test("estado do reembolso em palavras do cliente", () => {
  assert.match(refundStatusText({ status: "APPROVED", destinationConfirmationRequired: true }).label, /confirme/);
  assert.equal(refundStatusText({ status: "APPROVED", destinationConfirmationRequired: true }).tone, "warning");
  assert.match(refundStatusText({ status: "APPROVED", destinationConfirmationRequired: false }).label, /aguardar envio/);
  assert.equal(refundStatusText({ status: "PAID", destinationConfirmationRequired: false }).label, "Enviado");
  assert.equal(refundStatusText({ status: "REJECTED", destinationConfirmationRequired: false }).tone, "danger");
  assert.equal(refundStatusText({ status: "PROCESSING", destinationConfirmationRequired: false }).label, "A ser enviado");
});

test("estados e metodos: rotulos conhecidos e recurso seguro para desconhecidos", () => {
  assert.equal(billingStatus("CUSTOMER_DECISION_PENDING").tone, "warning");
  assert.equal(billingStatus("PROOF_SUBMITTED").label, "Comprovativo em análise");
  assert.deepEqual(billingStatus("ALGO_NOVO"), { label: "algo novo", tone: "neutral" });
  assert.deepEqual(billingStatus(null), { label: "--", tone: "neutral" });
  assert.equal(methodLabel("MPESA"), "M-Pesa");
  assert.equal(methodLabel("VISA_MANUAL"), "Cartão");
  assert.equal(methodLabel(undefined), "--");
});

test("valores: aceita numero ou texto do backend, nunca inventa", () => {
  assert.equal(toAmount("1250.50"), 1250.5);
  assert.equal(toAmount(0), 0);
  assert.equal(toAmount(null), null);
  assert.equal(toAmount(""), null);
  assert.equal(toAmount("abc"), null);
});

test("formulario do comprovativo: metodo, valor positivo com 2 casas e ficheiro", () => {
  const ok = { paymentMethod: "MPESA", amount: "150,50", hasFile: true };
  assert.equal(validateProofForm(ok), null);
  assert.match(validateProofForm({ ...ok, paymentMethod: "" }), /método/);
  assert.match(validateProofForm({ ...ok, amount: "" }), /valor/);
  assert.match(validateProofForm({ ...ok, amount: "0" }), /valor/);
  assert.match(validateProofForm({ ...ok, amount: "-5" }), /valor/);
  assert.match(validateProofForm({ ...ok, amount: "10.123" }), /casas decimais/);
  assert.match(validateProofForm({ ...ok, hasFile: false }), /comprovativo/);
});

test("formulario do destino: telemovel mocambicano ou NIB de 21 digitos", () => {
  assert.equal(validateDestinationForm({ method: "MPESA", destination: "84 123 4567" }), null);
  assert.equal(validateDestinationForm({ method: "EMOLA", destination: "+258861234567" }), null);
  assert.match(validateDestinationForm({ method: "MPESA", destination: "12345" }), /telemóvel/);
  assert.match(validateDestinationForm({ method: "MPESA", destination: "811234567" }), /telemóvel/);
  assert.match(validateDestinationForm({ method: "", destination: "841234567" }), /receber/);
  assert.equal(validateDestinationForm({ method: "BANK_TRANSFER", destination: "000100000012345678901" }), null);
  assert.match(validateDestinationForm({ method: "BANK_TRANSFER", destination: "841234567" }), /NIB/);
});

test("pagina do cliente: so usa endpoints do proprio cliente e nao calcula totais", () => {
  const page = readFileSync(new URL("../app/(client)/orders/[id]/billing/page.tsx", import.meta.url), "utf8");
  for (const path of [
    "orders/${orderId}/lines",
    "orders/${orderId}/price-adjustments",
    "orders/${orderId}/supplementary-charges",
    "orders/${orderId}/refunds",
    "/proof",
    "/destination",
    "/accept",
  ]) {
    assert.ok(page.includes(path), `falta ${path}`);
  }
  assert.equal(/admin\//.test(page), false, "a pagina do cliente nao pode chamar rotas de administracao");
  assert.equal(/evidence-url/.test(page), false, "o cliente nao abre evidencias financeiras");
  assert.equal(/\.reduce\(/.test(page), false, "os totais vem do backend, nao sao somados no browser");
});

test("lista de pedidos liga a pagina de facturacao so nas encomendas externas", () => {
  const page = readFileSync(new URL("../app/(client)/orders/page.tsx", import.meta.url), "utf8");
  // So nas externas e so depois da cotacao (antes disso o extrato esta vazio).
  assert.match(page, /isExternal && !\["CREATED", "PENDING", "UNDER_REVIEW"\]\.includes\(status\) && <Link href=\{`\/orders\/\$\{order\.id\}\/billing`\}/);
});

// ───────────────────────────── E7.1: historico da encomenda ─────────────────────────────

const { historyRows, mainPaymentStatus, submissionStatus, paymentMethodLabel } = await import("../lib/order-billing.ts");

test("historico: junta pagamento principal, comprovativos, pagamentos adicionais e reembolsos, do mais recente para o mais antigo", () => {
  const history = {
    orderId: 41,
    payments: [{ id: 1, method: "PAYSUITE", status: "SUCCESS", amount: "1500.00", paidAt: "2026-12-02T10:00:00" }],
    submissions: [
      { id: 7, method: "MPESA", declaredAmount: "1500.00", status: "REJECTED", resubmission: false, submittedAt: "2026-12-01T09:00:00", reviewNote: "Imagem ilegível" },
      { id: 8, method: "MPESA", declaredAmount: "1500.00", status: "APPROVED", resubmission: true, submittedAt: "2026-12-01T15:00:00" },
    ],
    notifications: [],
  };
  const charges = [{ id: 3, chargeNo: 1, status: "PAID", reasonType: "LINE_PRICE_INCREASE", proofs: [{ id: 5, status: "APPROVED", paymentMethod: "EMOLA", declaredAmount: "120.00", submittedAt: "2026-12-04T08:00:00" }] }];
  const refunds = [{ id: 9, refundNo: 1, amount: "200.00", status: "PAID", paidAt: "2026-12-06T12:00:00", destination: { id: 1, method: "MPESA", masked: "84***67", source: "CUSTOMER", status: "CONFIRMED" }, destinationConfirmationRequired: false }];

  const rows = historyRows(history, charges, refunds);
  assert.deepEqual(rows.map((row) => row.key), ["refund-9", "charge-3-5", "payment-1", "submission-8", "submission-7"]);
  assert.deepEqual(rows.map((row) => row.kind), ["REFUND", "CHARGE_PROOF", "PAYMENT", "SUBMISSION", "SUBMISSION"]);
  assert.equal(rows[0].status.label, "Enviado");
  assert.equal(rows[0].method, "M-Pesa");
  assert.equal(rows[1].title, "Comprovativo do pagamento adicional n.º 1");
  assert.equal(rows[2].status.label, "Pago");
  assert.equal(rows[2].method, "Pagamento online");
  assert.equal(rows[2].amount, "1500.00", "o valor vem do backend tal como chegou");
  assert.match(rows[3].title, /^Novo comprovativo/);
  assert.equal(rows[4].note, "Imagem ilegível");
  assert.equal(rows[4].status.tone, "danger");
});

test("historico: sem resposta do backend mostra so o que as outras listas ja trouxeram; sem datas vai para o fim", () => {
  assert.deepEqual(historyRows(null, [], []), []);
  const rows = historyRows(null,
    [{ id: 3, chargeNo: 2, status: "PROOF_SUBMITTED", reasonType: "X", proofs: [{ id: 5, status: "SUBMITTED", declaredAmount: 10 }] }],
    [{ id: 9, refundNo: 1, amount: 5, status: "APPROVED", approvedAt: "2026-12-06T12:00:00", destinationConfirmationRequired: true }]);
  assert.deepEqual(rows.map((row) => row.key), ["refund-9", "charge-3-5"]);
  assert.equal(rows[0].status.tone, "warning");
});

test("historico: estados e metodos em palavras do cliente, sem expor estados internos de triagem", () => {
  assert.equal(mainPaymentStatus("SUCCESS").label, "Pago");
  assert.equal(mainPaymentStatus("AMOUNT_MISMATCH").tone, "warning");
  assert.equal(mainPaymentStatus("FAILED").tone, "danger");
  for (const status of ["SUBMITTED", "UNDER_REVIEW", "FLAGGED"]) {
    assert.equal(submissionStatus(status).label, "Em análise", status);
  }
  assert.equal(submissionStatus("REQUEST_NEW_PROOF").tone, "warning");
  assert.equal(submissionStatus("APPROVED").tone, "success");
  assert.equal(submissionStatus(null).label, "--");
  assert.equal(paymentMethodLabel("PAYSUITE"), "Pagamento online");
  assert.equal(paymentMethodLabel("EMOLA"), "e-Mola");
  assert.equal(paymentMethodLabel(undefined), "--");
});

test("pagina do cliente: historico e notificacoes vem do endpoint da propria encomenda", () => {
  const page = readFileSync(new URL("../app/(client)/orders/[id]/billing/page.tsx", import.meta.url), "utf8");
  assert.ok(page.includes("orders/${orderId}/billing-history"));
  assert.match(page, /historyRows\(history, charges, refunds\)/);
  assert.match(page, /Notificações desta encomenda/);
  assert.equal(/customer\/notifications|admin\/|evidence-url|proofUrl|proofImageUrl/.test(page), false);
});
