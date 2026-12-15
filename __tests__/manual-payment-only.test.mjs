import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  MANUAL_METHOD_OPTIONS,
  PROOF_MAX_BYTES,
  manualPaymentFields,
  manualPaymentFormError,
  normalizeMzPhone,
  proofFileError,
} from "../lib/manual-payment.ts";
import { PAYSUITE_ENABLED } from "../lib/payment-config.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");

const PDF = { name: "talao.pdf", size: 120_000, type: "application/pdf" };
const base = { payerName: "Ana Machava", payerPhone: "", payerBank: "", reference: "", file: PDF };

describe("interruptor PaySuite", () => {
  it("fica desligado por omissão", () => {
    assert.equal(PAYSUITE_ENABLED, false);
  });

  it("só liga com NEXT_PUBLIC_PAYSUITE_ENABLED=true", () => {
    assert.match(read("lib/payment-config.ts"), /process\.env\.NEXT_PUBLIC_PAYSUITE_ENABLED === "true"/);
  });
});

describe("métodos de transferência", () => {
  it("oferece só M-Pesa, e-Mola e banco (sem Visa)", () => {
    assert.deepEqual(MANUAL_METHOD_OPTIONS.map((m) => m.key), ["MPESA", "EMOLA", "BANK_TRANSFER"]);
  });
});

describe("validação do formulário (espelha o backend)", () => {
  it("exige o nome de quem pagou", () => {
    assert.match(manualPaymentFormError({ ...base, method: "MPESA", payerName: " ", payerPhone: "841234567" }), /nome/);
  });

  it("M-Pesa exige número 84/85", () => {
    assert.match(manualPaymentFormError({ ...base, method: "MPESA" }), /número M-Pesa/);
    assert.match(manualPaymentFormError({ ...base, method: "MPESA", payerPhone: "861234567" }), /84 ou 85/);
    assert.equal(manualPaymentFormError({ ...base, method: "MPESA", payerPhone: "+258 84 123 4567" }), null);
    assert.equal(manualPaymentFormError({ ...base, method: "MPESA", payerPhone: "851234567" }), null);
  });

  it("e-Mola exige número 86/87", () => {
    assert.match(manualPaymentFormError({ ...base, method: "EMOLA", payerPhone: "841234567" }), /86 ou 87/);
    assert.equal(manualPaymentFormError({ ...base, method: "EMOLA", payerPhone: "87 123 4567" }), null);
  });

  it("transferência bancária exige banco e referência", () => {
    assert.match(manualPaymentFormError({ ...base, method: "BANK_TRANSFER" }), /banco/);
    assert.match(manualPaymentFormError({ ...base, method: "BANK_TRANSFER", payerBank: "BCI" }), /referência/);
    assert.equal(manualPaymentFormError({ ...base, method: "BANK_TRANSFER", payerBank: "BCI", reference: "TX123" }), null);
  });

  it("comprovativo obrigatório, até 10 MB, JPG/PNG/WebP/PDF", () => {
    assert.match(manualPaymentFormError({ ...base, method: "MPESA", payerPhone: "841234567", file: null }), /comprovativo/);
    assert.match(proofFileError({ name: "a.pdf", size: PROOF_MAX_BYTES + 1, type: "application/pdf" }), /10 MB/);
    assert.match(proofFileError({ name: "a.docx", size: 10, type: "application/msword" }), /Formato/);
    assert.equal(proofFileError({ name: "a.jpg", size: 10, type: "image/jpeg" }), null);
    assert.equal(proofFileError({ name: "a.webp", size: 10, type: "" }), null);
  });

  it("normaliza números moçambicanos", () => {
    assert.equal(normalizeMzPhone("+258 84 123 4567"), "841234567");
    assert.equal(normalizeMzPhone("84-123-4567"), "841234567");
    assert.equal(normalizeMzPhone("12345"), null);
  });
});

describe("campos enviados ao backend", () => {
  it("M-Pesa envia nome e número normalizado", () => {
    assert.deepEqual(
      manualPaymentFields({ ...base, method: "MPESA", payerPhone: "+258 84 123 4567", reference: " ABC " }, 1500),
      { paymentMethod: "MPESA", amount: "1500", currency: "MZN", payerName: "Ana Machava", payerPhone: "841234567", transactionReference: "ABC" },
    );
  });

  it("banco envia nome, banco e referência", () => {
    assert.deepEqual(
      manualPaymentFields({ ...base, method: "BANK_TRANSFER", payerBank: "BCI", reference: "TX1" }, 990.5),
      { paymentMethod: "BANK_TRANSFER", amount: "990.5", currency: "MZN", payerName: "Ana Machava", payerBank: "BCI", transactionReference: "TX1" },
    );
  });
});

describe("página de pagamento", () => {
  const page = read("app/(client)/orders/[id]/payment/page.tsx");

  it("usa só transferência quando a PaySuite está desligada (ou pedido por encomenda)", () => {
    assert.match(page, /const manualOnly = isExternalOrder \|\| !PAYSUITE_ENABLED;/);
    assert.match(page, /const methodSelectorVisible = !manualOnly && /);
    assert.match(page, /const manualPaymentVisible = \(manualOnly \|\| deliveryCollectionActive\)/);
    assert.match(page, /const activePaySuiteDecisionVisible = !manualOnly\n/);
    assert.match(page, /const isPaySuiteFlow = !manualOnly && /);
    assert.match(page, /const canShowSafeRetry = !manualOnly\n/);
  });

  it("links antigos ?mode=paysuite abrem o envio de comprovativo", () => {
    assert.match(page, /modeParam === "paysuite" && !PAYSUITE_ENABLED\)\n\s*\? "manual"/);
  });

  it("uma tentativa PaySuite antiga não esconde o formulário", () => {
    assert.match(page, /if \(currentOrder\.type === "EXTERNAL" \|\| !PAYSUITE_ENABLED\) \{\n\s*if \(processing\) return "returned_pending";\n\s*if \(status === "PENDING_PAYMENT" \|\| status === "PAYMENT_REJECTED"\) return "ready_to_pay";/);
    assert.match(page, /Já tinhas iniciado um pagamento online\./);
  });

  it("formulário em 3 passos com os dados exigidos pelo backend", () => {
    for (const text of ["Escolhe como vais pagar", "Valor exacto a pagar", "Envia o comprovativo", "Nome de quem pagou", "Banco de onde transferiste", "Referência da transacção"]) {
      assert.ok(page.includes(text), text);
    }
    assert.match(page, /manualPaymentFields\(manualForm, officialAmount\)/);
    assert.match(page, /accept=\{PROOF_ACCEPT\}/);
  });

  it("os textos visíveis em modo transferência não falam de PaySuite", () => {
    const manualBlock = page
      .slice(page.indexOf("{manualPaymentVisible ? ("), page.indexOf("{needsVerificationForPayment ? ("))
      .replaceAll("hadPaySuiteAttempt", ""); // nome de variável, não é texto visível
    assert.doesNotMatch(manualBlock, /PaySuite|gateway|Visa/i);
  });
});

describe("coerência visual depois do pagamento", () => {
  it("proposta já paga mostra 'Pagamento confirmado' e 'Total pago', sem instruções de pagamento", () => {
    const quote = read("app/(client)/orders/[id]/quote/page.tsx");
    assert.match(quote, /orderStatus === "PAID" \? "Pagamento confirmado" : "Efetuar pagamento"/);
    assert.match(quote, /orderStatus === "PAID" \? "Total pago " : "Total a pagar "/);
    assert.match(quote, /\{orderStatus !== "PAID" \? \(\n\s*<p[^>]*>\n\s*Paga por M-Pesa/);
  });

  it("'Ver cotação' só aparece em pedidos por encomenda", () => {
    assert.match(read("app/(client)/orders/[id]/payment/page.tsx"), /const showViewQuote = order != null && isExternalOrder && /);
  });
});

describe("outras páginas do cliente", () => {
  it("proposta (cotação) sem referências à PaySuite", () => {
    assert.doesNotMatch(read("app/(client)/orders/[id]/quote/page.tsx"), /PaySuite|gateway/i);
  });

  it("checkout cria o pedido como transferência manual", () => {
    const checkout = read("app/(client)/checkout/page.tsx");
    assert.match(checkout, /PAYSUITE_ENABLED \? "PAYSUITE" : "MANUAL_TRANSFER"/);
    assert.match(checkout, /M-Pesa, e-Mola ou transferência bancária\. Depois de criar o pedido envias o comprovativo\./);
  });

  it("cobrança na entrega marcada como PaySuite segue para comprovativo", () => {
    const orders = read("app/(client)/orders/page.tsx");
    assert.match(orders, /order\.deliveryCollectionMethod === "PAYSUITE" && PAYSUITE_ENABLED \? \(/);
    assert.match(orders, /order\.deliveryCollectionMethod === "MANUAL_TRANSFER" \|\| order\.deliveryCollectionMethod === "PAYSUITE" \? \(/);
  });

  it("carrinho e rodapé deixam de anunciar Visa", () => {
    assert.match(read("app/(client)/cart/page.tsx"), /PAYSUITE_ENABLED \? "Visa" : "Transferência bancária"/);
    assert.match(read("components/site-footer.tsx"), /\["M-Pesa", "e-Mola", "Transferência bancária"\]/);
  });
});
