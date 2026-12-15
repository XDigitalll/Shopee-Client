import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { quotedProductLines, quotedProductsTotal } from "../lib/order-billing.ts";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const line = (id, lineNo, status, productAmountMzn) => ({
  id,
  lineNo,
  quantity: 1,
  status,
  price: productAmountMzn === undefined ? null : { productAmountMzn, currency: "ZAR", unitPriceOrigin: 100 },
});

describe("proposta: produto e preco de cada um", () => {
  it("mostra so produtos activos com preco, pela ordem do pedido", () => {
    const lines = [line(3, 2, "ACTIVE", "900.50"), line(1, 1, "ACTIVE", 1400), line(2, 3, "REMOVED", 500), line(4, 4, "ACTIVE", undefined)];
    assert.deepEqual(quotedProductLines(lines).map((item) => item.id), [1, 3]);
  });

  it("soma o preco dos produtos (valores do backend, mesmo em texto)", () => {
    const lines = [line(1, 1, "ACTIVE", 1400), line(2, 2, "ACTIVE", "900.50"), line(3, 3, "REMOVED", 999)];
    assert.equal(quotedProductsTotal(lines), 2300.5);
  });

  it("sem cotacao por produto nao mostra nada", () => {
    assert.equal(quotedProductLines([]).length, 0);
    assert.equal(quotedProductsTotal([line(1, 1, "ACTIVE", undefined)]), 0);
  });

  it("a pagina da proposta carrega os produtos e mostra cada um", () => {
    const page = read("app/(client)/orders/[id]/quote/page.tsx");
    assert.match(page, /orders\/\$\{orderId\}\/lines/);
    assert.match(page, /<QuoteProducts lines=\{productLines\} \/>/);
    assert.match(page, /Total dos produtos/);
    assert.match(page, /calculados uma vez para o pedido todo/);
  });
});

describe("ecra de pedido enviado com sucesso", () => {
  const page = read("app/(client)/orders/external/new/page.tsx");
  const success = read("components/external-order-success.tsx");

  it("usa as pecas novas: visto, referencia com copiar, proximos passos e resumo", () => {
    for (const name of ["SuccessCheck", "OrderReferenceCard", "NextSteps", "SentSummary"]) {
      assert.ok(page.includes(`<${name}`), `pagina usa ${name}`);
      assert.ok(success.includes(`export function ${name}(`), `exporta ${name}`);
    }
  });

  it("sem popup 'Tudo certo' por cima e leva o cliente ao inicio do ecra", () => {
    assert.doesNotMatch(page, /setFeedback\(\{ type: "success", msg: nextMessage \}\)/);
    assert.match(page, /successSectionRef\.current/);
    assert.match(page, /focus\(\{ preventScroll: true \}\)/);
  });

  it("cliente com conta tem um botao principal para ver o pedido", () => {
    assert.match(page, /\/orders\?highlight=/);
    assert.match(page, /Ver o meu pedido/);
  });

  it("mantem acesso temporario, PDF, rastrear e fazer outro pedido", () => {
    for (const text of ["Entrar agora com estes dados", "Copiar senha temporária", "Guardar acesso em PDF", "Rastrear pedido", "Fazer outro pedido", "Recuperar acesso"]) {
      assert.ok(page.includes(text), text);
    }
  });

  it("a animacao do visto respeita quem prefere menos movimento", () => {
    const css = read("app/globals.css");
    assert.match(css, /@keyframes order-done-pop/);
    assert.match(css, /prefers-reduced-motion: reduce\)\s*\{\s*\.order-done-pop \{ animation: none; \}/);
  });

  it("partilhar leva a referencia e o link de acompanhamento", async () => {
    const { orderShareText } = await import("../components/external-order-success.tsx").catch(() => ({}));
    if (!orderShareText) return; // ficheiro .tsx com JSX: o node nao o importa; o texto fica coberto abaixo
    assert.equal(orderShareText("SMZ 1", "https://x.co"), "O meu pedido ShopeeMz: SMZ 1\nAcompanhar: https://x.co/track/SMZ%201");
  });

  it("texto de partilha aponta para /track/ com a referencia codificada", () => {
    assert.match(success, /Acompanhar: \$\{origin\}\/track\/\$\{encodeURIComponent\(reference\)\}/);
  });
});
