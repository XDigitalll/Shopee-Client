import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

import allowlist from "../lib/server/xdigital-proxy-allowlist.js";
import proxyImage from "../lib/server/proxy-image.js";
import {
  arrivalCard,
  weightDue,
  canRequestCancel,
  canRequestCharge,
  canSendTransferProof,
  formatKg,
  handoverNextStep,
  handoverStage,
  keyForPayload,
  minimumTopUpDue,
  normalizeWeightMoney,
  requestablePackages,
  pickupCodeAfterPayment,
  showPickupCode,
  usableOrderAddress,
  validateCancelReason,
  validateTransferProof,
  weightChargeStatus,
  weightPackageStatus,
  weightPaymentStatus,
  weightRequestTitle,
  weightScalePhotoUrl,
} from "../lib/order-weight.ts";

const { isAllowedXdigitalProxyPath, isWeightIdempotentWrite, isWeightScalePhoto } = allowlist;
const { MAX_PROXY_IMAGE_BYTES, allowedProxyImageType, proxyImageHeaders } = proxyImage;
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

describe("cobranca por peso — proxy do cliente (fase 3.9)", () => {
  test("so os enderecos de peso da propria encomenda, com ids numericos", () => {
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight", "GET"), true);
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/pickup-code", "GET"), true);
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/packages/3/scale-photo", "GET"), true);
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/charge-requests", "POST"), true);
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/pickup-code/regenerate", "POST"), true);
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/charges/9/cancel-requests", "POST"), true);
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/charges/9/transfer-proofs", "POST"), true);

    // metodos trocados, ids nao numericos, segmentos a mais e enderecos da equipa ficam bloqueados
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight", "POST"), false);
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/charge-requests", "GET"), false);
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/pickup-code", "POST"), false);
    assert.equal(isAllowedXdigitalProxyPath("orders/abc/weight", "GET"), false);
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/packages/x/scale-photo", "GET"), false);
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/packages/3/scale-photo/extra", "GET"), false);
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/charges/9/cancel-requests/1", "POST"), false);
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/charges/9/approve", "POST"), false);
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/pickups", "POST"), false);
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/packages", "POST"), false);
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/payments/1/proof", "GET"), false);
    assert.equal(isAllowedXdigitalProxyPath("admin/weight-billing/orders/7", "GET"), false);
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/charges/9/transfer-proofs", "DELETE"), false);
  });

  test("a chave anti-duplicacao so passa nos tres pedidos do cliente", () => {
    assert.equal(isWeightIdempotentWrite(["orders", "7", "weight", "charge-requests"], "POST"), true);
    assert.equal(isWeightIdempotentWrite("orders/7/weight/charges/9/cancel-requests", "POST"), true);
    assert.equal(isWeightIdempotentWrite("orders/7/weight/charges/9/transfer-proofs", "post"), true);
    assert.equal(isWeightIdempotentWrite("orders/7/weight/pickup-code/regenerate", "POST"), false);
    assert.equal(isWeightIdempotentWrite("orders/7/weight/charge-requests", "GET"), false);
    assert.equal(isWeightIdempotentWrite("orders/7/lines/1/remove", "POST"), false);
  });

  test("bytes de imagem so no endereco da fotografia da balanca", () => {
    assert.equal(isWeightScalePhoto(["orders", "7", "weight", "packages", "3", "scale-photo"], "GET"), true);
    assert.equal(isWeightScalePhoto("orders/7/weight/packages/3/scale-photo", "POST"), false);
    assert.equal(isWeightScalePhoto("orders/7/weight", "GET"), false);
    assert.equal(isWeightScalePhoto("orders/7/supplementary-charges", "GET"), false);
  });

  test("imagem: so PNG, JPEG ou WebP, ate 10 MB, sem cache e sem nome de ficheiro", () => {
    assert.equal(MAX_PROXY_IMAGE_BYTES, 10 * 1024 * 1024);
    assert.equal(allowedProxyImageType("image/png"), "image/png");
    assert.equal(allowedProxyImageType("IMAGE/JPEG; charset=binary"), "image/jpeg");
    assert.equal(allowedProxyImageType("image/webp"), "image/webp");
    assert.equal(allowedProxyImageType("image/svg+xml"), null);
    assert.equal(allowedProxyImageType("text/html"), null);
    assert.equal(allowedProxyImageType("application/pdf"), null);
    assert.equal(allowedProxyImageType(null), null);
    const headers = proxyImageHeaders("image/png");
    assert.equal(headers["Cache-Control"], "private, no-store");
    assert.equal(headers["X-Content-Type-Options"], "nosniff");
    assert.equal(headers["Content-Security-Policy"], "sandbox");
    assert.equal(headers["Cross-Origin-Resource-Policy"], "same-origin");
    assert.equal("Content-Disposition" in headers, false);
  });

  test("o proxy passa a chave tambem no multipart e trata a imagem antes de ler texto", () => {
    const route = read("app/api/xdigital/[...path]/route.ts");
    assert.match(route, /const isWeightWrite = isWeightIdempotentWrite\(path, request\.method\);/);
    assert.match(route, /if \(isWeightWrite && forwardedIdempotencyKey\) \{\s*multipartHeaders\.set\("Idempotency-Key", forwardedIdempotencyKey\);/);
    assert.match(route, /if \(isScalePhoto && backendResponse\.ok\) \{\s*return scalePhotoResponse\(backendResponse, endpoint\);/);
    assert.ok(route.indexOf("scalePhotoResponse(backendResponse") < route.indexOf("text = await backendResponse.text()"));
    assert.match(route, /bytes\.byteLength > MAX_PROXY_IMAGE_BYTES/);
    assert.doesNotMatch(route, /Content-Disposition/);
  });
});

const pkg = (id, extra = {}) => ({ id, packageNo: id, physicalStatus: "RECEIVED", billingStatus: "UNBILLED", pickupStatus: "AWAITING_PICKUP", ...extra });

describe("cobranca por peso — regras de apresentacao", () => {
  test("pedir cobranca: so pacotes recebidos, por cobrar e sem correccao; ou acerto da taxa minima", () => {
    const view = { orderId: 1, packages: [pkg(1), pkg(2, { billingStatus: "IN_CHARGE" }), pkg(3, { physicalStatus: "VOIDED" }), pkg(4, { correctionPending: true })] };
    assert.deepEqual(requestablePackages(view).map((item) => item.id), [1]);
    assert.equal(canRequestCharge(view), true);
    assert.equal(canRequestCharge({ orderId: 1, packages: [pkg(2, { billingStatus: "PAID" })] }), false);
    const onlyTopUp = { orderId: 1, packages: [], minimum: { topUpDueMzn: "150.00" } };
    assert.equal(minimumTopUpDue(onlyTopUp), 150);
    assert.equal(canRequestCharge(onlyTopUp), true);
    assert.equal(canRequestCharge(null), false);
  });

  test("cancelamento so em cobrancas abertas e sem outro pedido em analise; comprovativo so por pagar", () => {
    const view = { orderId: 1, requests: [{ id: 5, kind: "CANCEL_CHARGE", targetChargeId: 10, status: "PENDING_FINANCE" }] };
    assert.equal(canRequestCancel(view, { id: 10, chargeNo: 1, status: "PAYMENT_SUBMITTED" }), false);
    assert.equal(canRequestCancel(view, { id: 11, chargeNo: 2, status: "AWAITING_PAYMENT" }), true);
    assert.equal(canRequestCancel(view, { id: 12, chargeNo: 3, status: "PAID" }), false);
    assert.equal(canRequestCancel(view, { id: 13, chargeNo: 4, status: "CANCELLED" }), false);
    assert.equal(canSendTransferProof({ id: 1, chargeNo: 1, status: "AWAITING_PAYMENT" }), true);
    assert.equal(canSendTransferProof({ id: 1, chargeNo: 1, status: "PAYMENT_SUBMITTED" }), false);
  });

  test("estados em palavras do cliente, incluindo o pagamento anulado", () => {
    assert.deepEqual(weightPaymentStatus("VOIDED"), { label: "Anulado", tone: "neutral" });
    assert.equal(weightPaymentStatus("REJECTED").label, "Recusado");
    assert.equal(weightChargeStatus("PAYMENT_SUBMITTED").label, "Comprovativo em análise");
    assert.equal(weightPackageStatus(pkg(1, { pickupStatus: "PICKED_UP", billingStatus: "PAID" })).label, "Entregue");
    assert.equal(weightPackageStatus(pkg(1, { billingStatus: "PAID" })).label, "Pago — pronto a levantar");
    // Encomenda cancelada com devolução: não se diz que está pronto a levantar; o que já saiu continua «Entregue».
    assert.equal(weightPackageStatus(pkg(1, { billingStatus: "PAID" }), true).label, "Pago — entrega suspensa (devolução do peso)");
    assert.equal(weightPackageStatus(pkg(1, { billingStatus: "PAYMENT_WAIVED" }), true).label, "Pagamento dispensado — entrega suspensa (devolução do peso)");
    assert.equal(weightPackageStatus(pkg(1, { billingStatus: "UNBILLED" }), true).label, "Por cobrar");
    assert.equal(weightPackageStatus(pkg(1, { pickupStatus: "PICKED_UP", billingStatus: "PAID" }), true).label, "Entregue");
    assert.match(read("components/order-weight-section.tsx"), /weightPackageStatus\(pkg, Boolean\(view\.pickupBlockedByRefund\)\)/);
    assert.equal(weightPackageStatus(pkg(1, { physicalStatus: "VOIDED" })).label, "Anulado");
    assert.equal(weightRequestTitle({ id: 1, kind: "CREATE_CHARGE", packageNos: [1, 3] }), "Pedido de cobrança · pacote(s) 1, 3");
    assert.equal(weightRequestTitle({ id: 1, kind: "CREATE_CHARGE", packageNos: [] }), "Pedido de cobrança · acerto da taxa mínima");
    assert.match(formatKg("2.500"), /^2,5 kg$/);
  });

  test("codigo de levantamento: so para quem escolheu levantar e com um pacote pago a espera", () => {
    const ready = { id: 1, packageNo: 1, readyForPickup: true, pickupStatus: "AWAITING_PICKUP" };
    const order = (handover, packages = [ready], extra = {}) => ({ orderId: 1, pickupCode: "AB12CD34", packagesAwaitingPickup: 1, packages, handover, ...extra });
    const pickup = { choice: "STORE_PICKUP", paymentSettled: true };
    assert.equal(showPickupCode(order(pickup)), true);
    assert.equal(showPickupCode(order({ choice: "DELIVERY", paymentSettled: true })), false);
    assert.equal(showPickupCode(order({ choice: null, paymentSettled: true })), false);
    assert.equal(showPickupCode(order(pickup, [{ ...ready, readyForPickup: false }])), false);
    assert.equal(showPickupCode(order(pickup, [{ ...ready, pickupStatus: "PICKED_UP" }])), false);
    assert.equal(showPickupCode(order(pickup, [ready], { pickupBlockedByRefund: true })), false);
    assert.equal(showPickupCode({ ...order(pickup), pickupCode: null }), false);
    const unpaid = order({ choice: "STORE_PICKUP", paymentSettled: false }, [{ ...ready, readyForPickup: false }]);
    assert.equal(pickupCodeAfterPayment(unpaid), true);
    assert.equal(pickupCodeAfterPayment(order(pickup)), false);
  });

  test("validacoes dos formularios", () => {
    assert.match(validateCancelReason("  ok "), /pelo menos 5/);
    assert.equal(validateCancelReason("Ja nao preciso"), "");
    assert.equal(normalizeWeightMoney("850,50"), "850.50");
    assert.equal(normalizeWeightMoney("850"), "850");
    assert.equal(normalizeWeightMoney("0"), null);
    assert.equal(normalizeWeightMoney("85.505"), null);
    assert.equal(normalizeWeightMoney("-3"), null);
    assert.match(validateTransferProof({ amount: "", file: { size: 1 } }), /valor transferido/);
    assert.match(validateTransferProof({ amount: "850", file: null }), /ficheiro/);
    assert.match(validateTransferProof({ amount: "850", file: { size: 11 * 1024 * 1024 } }), /10 MB/);
    assert.equal(validateTransferProof({ amount: "850", file: { size: 1024 } }), "");
  });

  test("a mesma chave para os mesmos dados; chave nova quando os dados mudam", () => {
    const first = keyForPayload(null, "charge:1,2");
    assert.match(first.key, /^w39-[0-9a-f]{32}$/);
    assert.ok(first.key.length >= 8 && first.key.length <= 100);
    assert.equal(keyForPayload(first, "charge:1,2"), first);
    assert.notEqual(keyForPayload(first, "charge:1").key, first.key);
  });

  test("a fotografia e pedida pelo proxy do cliente, nunca por um endereco do armazenamento", () => {
    assert.equal(weightScalePhotoUrl(7, 3), "/api/xdigital/orders/7/weight/packages/3/scale-photo");
  });
});

describe("cobranca por peso — Extrato da encomenda", () => {
  test("a seccao so aparece em encomendas por peso", () => {
    const page = read("app/(client)/orders/[id]/billing/page.tsx");
    assert.match(page, /\{order\?\.weightBilled \? \(\s*<OrderWeightSection/);
    const types = read("lib/types.ts");
    assert.match(types, /weightBilled\?: boolean \| null;/);
  });

  test("a seccao pede pacotes (nunca valores), manda a chave e avisa que o codigo antigo deixa de servir", () => {
    const section = read("components/order-weight-section.tsx");
    assert.match(section, /Peso da encomenda<\/h2>/);
    assert.match(section, /body: JSON\.stringify\(\{ packageIds \}\)/);
    assert.doesNotMatch(section, /amountMzn: /);
    assert.equal((section.match(/"Idempotency-Key": keyRef\.current\.key/g) ?? []).length, 4);
    // duplo clique: bloqueio imediato em cada formulario e no codigo novo (o estado so muda no proximo render)
    assert.equal((section.match(/if \(busy \|\| lock\.current\) return;/g) ?? []).length, 4);
    assert.match(section, /if \(codeBusy \|\| codeLock\.current\) return;/);
    assert.match(section, /pickup-code\/regenerate/);
    assert.match(section, /O código actual deixa de servir de imediato/);
    assert.match(section, /body\.set\("declaredAmountMzn", declared\)/);
    assert.doesNotMatch(section, /storage\.googleapis|objectKey|signedUrl/i);
  });
});

describe("entrega ou levantamento depois da pesagem (fase 3.14)", () => {
  test("proxy: so o POST da escolha, com a chave anti-duplicacao", () => {
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/handover-choice", "POST"), true);
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/handover-choice", "GET"), false);
    assert.equal(isAllowedXdigitalProxyPath("orders/x/weight/handover-choice", "POST"), false);
    assert.equal(isAllowedXdigitalProxyPath("orders/7/weight/handover-choice/1", "POST"), false);
    assert.equal(isAllowedXdigitalProxyPath("admin/weight/orders/7/arrival-notice", "POST"), false);
    assert.equal(isWeightIdempotentWrite("orders/7/weight/handover-choice", "POST"), true);
  });

  test("so se escolhe com o peso e o valor fechados; depois de avancar fica so a consulta", () => {
    const here = { orderId: 1, packageCount: 1, packagesAwaitingPickup: 1 };
    assert.equal(handoverStage({ orderId: 1 }), "hidden");
    assert.equal(handoverStage({ orderId: 1, packageCount: 0, handover: { choiceProblem: "x" } }), "hidden");
    assert.equal(handoverStage({ ...here, handover: { choiceProblem: "x" } }), "waiting");
    assert.equal(handoverStage({ ...here, handover: { choiceProblem: null } }), "open");
    assert.equal(handoverStage({ ...here, handover: { choiceProblem: null, choice: "DELIVERY" } }), "open");
    assert.equal(handoverStage({ ...here, handover: { choiceProblem: "x", choice: "DELIVERY" } }), "locked");
  });

  test("escolher nunca aparece como pagamento", () => {
    for (const choice of ["DELIVERY", "STORE_PICKUP"]) {
      assert.match(handoverNextStep({ choice, paymentSettled: false }), /^Falta pagar o peso\./);
      assert.match(handoverNextStep({ choice, paymentSettled: true }), /^O peso está pago\./);
    }
  });

  test("morada: completa e real, nunca «A confirmar»", () => {
    const address = { deliveryCity: "Maputo", deliveryNeighborhood: "Polana", deliveryStreet: "Av. Teste", houseNumber: "12", deliveryReference: "Mercado" };
    assert.equal(usableOrderAddress(address), "Av. Teste, 12, Polana, Maputo (Mercado)");
    assert.equal(usableOrderAddress({ ...address, deliveryStreet: "A confirmar" }), "");
    assert.equal(usableOrderAddress({ ...address, deliveryReference: " " }), "");
    assert.equal(usableOrderAddress(null), "");
  });

  test("o pedido leva so a escolha; na lista, a encomenda por peso na sede aponta para o extrato", () => {
    const component = read("components/order-handover-choice.tsx");
    assert.match(component, /body: JSON\.stringify\(\{ choice: next \}\)/);
    assert.match(component, /Solicitar delivery/);
    assert.match(component, /Vou levantar na sede/);
    const orders = read("app/(client)/orders/page.tsx");
    assert.match(orders, /status === "ARRIVED" && order\.weightBilled \? <OrderWeightArrival/);
    assert.match(orders, /status === "ARRIVED" && order\.weightBilled \? ""/);
    assert.match(orders, /!\(status === "ARRIVED" && order\.weightBilled\) && order\.deliveryMethod !== "STORE_PICKUP"/);
  });
});

test("cartao da encomenda na sede: nunca promete peso nem escolha antes da pesagem", () => {
  const view = (handover, extra = {}) => ({ orderId: 67, packageCount: 1, packagesAwaitingPickup: 1, handover, ...extra });
  const before = arrivalCard({ orderId: 67, packageCount: 0, packagesAwaitingPickup: 0, handover: { choiceProblem: "falta" } });
  assert.equal(before.action, null);
  assert.match(before.text, /Ainda vamos pesá-la/);
  assert.equal(arrivalCard(view({ choiceProblem: "falta" })).action, "Ver peso e valor");
  assert.equal(arrivalCard(view({ choiceProblem: null, choice: null })).action, "Pagar e escolher");
  const chosen = { choiceProblem: null, choice: "DELIVERY", paymentSettled: false };
  assert.equal(arrivalCard(view(chosen)).action, "Pagar o peso");
  assert.equal(arrivalCard(view(chosen, { charges: [{ status: "PAYMENT_SUBMITTED" }] })).title, "Comprovativo em análise");
  assert.equal(arrivalCard(view({ ...chosen, paymentSettled: true })).title, "O peso está pago");
  assert.equal(arrivalCard({ orderId: 67, packageCount: 1, packagesAwaitingPickup: 0, handover: { choiceProblem: "x" } }), null);
  assert.equal(arrivalCard(null).action, "Ver extrato");
});

test("peso registado: o cartao e o extrato mostram logo o peso e o valor, sem esperar pela cobranca", () => {
  const pkg = { id: 1, packageNo: 1, physicalStatus: "RECEIVED", billingStatus: "UNBILLED", correctionPending: false, weightKg: 1.5, ratePerKg: 300, amountMzn: 450 };
  const base = { orderId: 67, packageCount: 1, packagesAwaitingPickup: 1, totalWeightKg: 1.5, packages: [pkg], charges: [], handover: { choiceProblem: "falta fechar" } };
  const due = weightDue(base);
  assert.deepEqual([due.weighed, due.known, due.dueMzn, due.mayGrow, due.openCharge], [true, true, 450, true, null]);
  const card = arrivalCard(base);
  assert.deepEqual([card.weightKg, card.amountMzn, card.action], [1.5, 450, "Ver peso e valor"]);
  assert.match(card.text, /Se chegar mais algum/);
  // ja cobrado: conta a cobranca e nao o pacote outra vez; pacotes anulados nao contam
  const charged = { ...base, allPackagesReceivedAt: "2026-12-29T10:00:00", packages: [{ ...pkg, billingStatus: "IN_CHARGE" }, { ...pkg, id: 2, physicalStatus: "VOIDED" }], charges: [{ id: 9, status: "AWAITING_PAYMENT", totalAmountMzn: 450 }, { id: 8, status: "CANCELLED", totalAmountMzn: 450 }] };
  assert.deepEqual([weightDue(charged).dueMzn, weightDue(charged).openCharge.id, weightDue(charged).mayGrow], [450, 9, false]);
  // com uma correccao pendente ou um valor em falta nunca se mostra um total
  assert.equal(arrivalCard({ ...base, packages: [{ ...pkg, correctionPending: true }] }).amountMzn, null);
  assert.equal(weightDue({ ...base, packages: [{ ...pkg, amountMzn: null }] }).known, false);
  assert.equal(weightDue({ ...base, charges: [{ id: 9, status: "PAYMENT_SUBMITTED" }], packages: [] }).inReview, true);
  assert.equal(weightDue(null).weighed, false);
  // acerto da taxa minima soma-se ao dos pacotes
  assert.equal(weightDue({ ...base, minimum: { topUpDueMzn: 50 } }).dueMzn, 500);
});
