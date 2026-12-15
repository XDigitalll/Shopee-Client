import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

import {
  MAX_ORDER_ITEMS,
  MAX_ORDER_PHOTOS,
  checkItemPhotos,
  photoNumbersByItem,
  totalPhotos,
  ORDER_FIELD_LIMITS,
  buildExternalOrderText,
  containsUrl,
  isValidDescription,
  linkDomain,
  orderedUniqueLinks,
  parseItemLink,
  parseExternalOrderSummary,
  itemsJsonField,
  totalUnits,
} from "../lib/external-order-items.ts";
import { extractExternalOrderInput } from "../lib/external-order-input-parser.ts";

const label = (id) => ({ SHEIN: "SHEIN", TEMU: "Temu", AMAZON: "Amazon", OTHER: "Outra loja" })[id] ?? id;
let n = 0;
const item = (link, quantity = 1, description = "", store = "SHEIN", photos = []) => ({ id: `t${++n}`, link, quantity, description, store, photos });
const photo = (name = "foto.jpg", size = 1000, type = "image/jpeg") => ({ name, size, type });

const SHEIN = "https://www.shein.com/Cargo-Pants-p-123.html?src=share";
const TEMU = "https://www.temu.com/goods.html?goods_id=987";
const AMAZON = "https://www.amazon.com/dp/B0ABC";

function read(relativePath) {
  return readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), "utf8");
}

describe("parseItemLink — link de cada produto", () => {
  it("aceita um link https normal", () => {
    assert.deepEqual(parseItemLink(SHEIN), { ok: true, link: SHEIN });
  });

  it("extrai o link do texto de partilha da app da loja", () => {
    const shared = `I discovered amazing products on SHEIN.com, come check them out! ${SHEIN}`;
    assert.deepEqual(parseItemLink(shared), { ok: true, link: SHEIN });
  });

  it("acrescenta https:// a um domínio colado sem protocolo", () => {
    assert.deepEqual(parseItemLink("shein.com/item-p-1.html"), { ok: true, link: "https://shein.com/item-p-1.html" });
  });

  it("remove pontuação final e &amp; como o backend", () => {
    assert.deepEqual(parseItemLink(`${TEMU}&amp;x=1).`), { ok: true, link: `${TEMU}&x=1` });
  });

  it("rejeita vazio, texto sem link e links inválidos", () => {
    assert.deepEqual(parseItemLink("   "), { ok: false, reason: "empty" });
    assert.deepEqual(parseItemLink("calças pretas tamanho M"), { ok: false, reason: "invalid" });
    assert.deepEqual(parseItemLink("abc"), { ok: false, reason: "invalid" });
    assert.deepEqual(parseItemLink("https://localhost/x"), { ok: false, reason: "invalid" });
  });

  it("pede um produto de cada vez quando há vários links", () => {
    assert.deepEqual(parseItemLink(`${SHEIN} ${TEMU}`), { ok: false, reason: "multiple" });
  });

  it("aceita o mesmo link repetido no texto como um só", () => {
    assert.deepEqual(parseItemLink(`${SHEIN}\n${SHEIN}`), { ok: true, link: SHEIN });
  });

  it("rejeita links acima do limite da coluna externalCartUrl", () => {
    const long = `https://shein.com/${"a".repeat(ORDER_FIELD_LIMITS.externalCartUrl)}`;
    assert.deepEqual(parseItemLink(long), { ok: false, reason: "too-long" });
  });
});

describe("validações auxiliares", () => {
  it("descrição sem link segue a regra do backend (≥10 caracteres, ≥2 palavras, sem spam)", () => {
    assert.equal(isValidDescription("Calças cargo pretas da SHEIN, tamanho M"), true);
    assert.equal(isValidDescription("quero"), false);
    assert.equal(isValidDescription("calças"), false);
  });

  it("detecta links dentro da descrição", () => {
    assert.equal(containsUrl("ver https://x.com"), true);
    assert.equal(containsUrl("ver www.shein.com"), true);
    assert.equal(containsUrl("cor preta, tamanho M"), false);
  });

  it("conta unidades e mostra o domínio", () => {
    assert.equal(totalUnits([item(SHEIN, 2), item(TEMU, 3)]), 5);
    assert.equal(linkDomain(SHEIN), "shein.com");
  });
});

describe("buildExternalOrderText — um produto (formato antigo)", () => {
  it("link + descrição: descrição chega aos Detalhes do admin", () => {
    const text = buildExternalOrderText([item(SHEIN, 2, "Cor preta, tamanho M")], label);
    assert.equal(text.productLink, SHEIN);
    assert.equal(text.originalRawMessage, `${SHEIN}\nCor preta, tamanho M`);
    assert.equal(text.cleanDescription, "Cor preta, tamanho M");
    assert.equal(text.cleanedTitle, "Cor preta, tamanho M");
    assert.equal(text.totalQuantity, 2);
    assert.equal(text.requestInputType, "LINK");
    assert.deepEqual(text.detectedLinks, [SHEIN]);
    assert.equal(text.overLimit, null);
  });

  it("link sem descrição: como antes, cleanDescription é o link", () => {
    const text = buildExternalOrderText([item(SHEIN, 1)], label);
    assert.equal(text.cleanDescription, SHEIN);
    assert.equal(text.originalRawMessage, SHEIN);
    assert.equal(text.cleanedTitle, null);
  });

  it("sem link: pedido por descrição", () => {
    const text = buildExternalOrderText([item(null, 1, "Calças cargo pretas da SHEIN, tamanho M")], label);
    assert.equal(text.productLink, null);
    assert.equal(text.requestInputType, "DESCRIPTION");
    assert.equal(text.cleanDescription, "Calças cargo pretas da SHEIN, tamanho M");
    assert.deepEqual(text.detectedLinks, []);
  });
});

describe("buildExternalOrderText — vários produtos num único pedido", () => {
  const items = [
    item(SHEIN, 2, "Cor preta, tamanho M", "SHEIN"),
    item(TEMU, 1, "", "TEMU"),
    item(SHEIN, 3, "Cor branca, tamanho L", "SHEIN"),
    item(null, 1, "Perfume Dior Sauvage 100ml", "OTHER"),
  ];
  const text = buildExternalOrderText(items, label);

  it("quantidade total = soma das quantidades", () => {
    assert.equal(text.totalQuantity, 7);
  });

  it("primeiro link define a loja/link principal; tipo LINK", () => {
    assert.equal(text.productLink, SHEIN);
    assert.equal(text.requestInputType, "LINK");
    assert.equal(text.cleanedTitle, "Pedido com 4 produtos");
  });

  it("mensagem original tem todos os links, quantidades e descrições, por produto", () => {
    const raw = text.originalRawMessage;
    assert.ok(raw.startsWith("Pedido com 4 produtos · 7 unidades no total"));
    assert.ok(raw.includes(`Produto 1 — SHEIN — Quantidade: 2\n${SHEIN}\nDescrição: Cor preta, tamanho M`));
    assert.ok(raw.includes(`Produto 2 — Temu — Quantidade: 1\n${TEMU}`));
    assert.ok(raw.includes(`Produto 3 — SHEIN — Quantidade: 3\n${SHEIN}\nDescrição: Cor branca, tamanho L`));
    assert.ok(raw.includes("Produto 4 — Outra loja — Quantidade: 1\nSem link\nDescrição: Perfume Dior Sauvage 100ml"));
  });

  it("Detalhes: resumo com referência ao Link N da lista de links detectados", () => {
    const lines = text.cleanDescription.split("\n");
    assert.equal(lines[0], "4 produtos · 7 unidades no total");
    assert.ok(text.cleanDescription.includes("1) SHEIN · 2 unidades · Link 1 (shein.com)\n   Cor preta, tamanho M"));
    assert.ok(text.cleanDescription.includes("2) Temu · 1 unidade · Link 2 (temu.com)"));
    // mesmo link noutro tamanho → aponta para o mesmo Link 1
    assert.ok(text.cleanDescription.includes("3) SHEIN · 3 unidades · Link 1 (shein.com)\n   Cor branca, tamanho L"));
    assert.ok(text.cleanDescription.includes("4) Outra loja · 1 unidade · Sem link\n   Perfume Dior Sauvage 100ml"));
  });

  it("o backend extrai da mensagem exactamente os links que o resumo numera", () => {
    // Mesmo regex/normalização do backend ExternalOrderInputParser (espelhado no parser do client).
    const parsedByBackend = extractExternalOrderInput(text.originalRawMessage);
    assert.deepEqual(parsedByBackend.detectedLinks, [SHEIN, TEMU]);
    assert.deepEqual(parsedByBackend.detectedLinks, text.detectedLinks);
    assert.equal(parsedByBackend.productLink, text.productLink);
    assert.deepEqual(orderedUniqueLinks(items), [SHEIN, TEMU]);
  });

  it("pedido só com descrições é DESCRIPTION e passa a validação de descrição do backend", () => {
    const descOnly = buildExternalOrderText([
      item(null, 1, "Calças cargo pretas, tamanho M", "SHEIN"),
      item(null, 2, "Ténis Nike Air Force branco, número 42", "OTHER"),
    ], label);
    assert.equal(descOnly.requestInputType, "DESCRIPTION");
    assert.equal(descOnly.productLink, null);
    assert.equal(isValidDescription(descOnly.cleanDescription), true);
  });

  it("descrições com várias linhas ficam numa linha no resumo", () => {
    const multi = buildExternalOrderText([item(SHEIN, 1, "Cor preta\nTamanho M"), item(TEMU, 1)], label);
    assert.ok(multi.cleanDescription.includes("   Cor preta / Tamanho M"));
  });
});

describe("fotos por produto (3 por produto, 15 por pedido)", () => {
  it("aceita JPG/PNG/WebP até 10MB", () => {
    assert.deepEqual(checkItemPhotos([], [photo("a.jpg"), photo("b.png", 10, "image/png"), photo("c.webp", 10, "image/webp")], 0), { ok: true });
  });

  it("rejeita formato errado e ficheiro grande", () => {
    assert.deepEqual(checkItemPhotos([], [photo("a.gif", 10, "image/gif")], 0), { ok: false, reason: "format" });
    assert.deepEqual(checkItemPhotos([], [photo("a.pdf", 10, "image/jpeg")], 0), { ok: false, reason: "format" });
    assert.deepEqual(checkItemPhotos([], [photo("a.jpg", 11 * 1024 * 1024)], 0), { ok: false, reason: "size" });
  });

  it("o limite é por produto; o do pedido soma as fotos de todos os produtos", () => {
    assert.equal(MAX_ORDER_PHOTOS, 15);
    assert.deepEqual(checkItemPhotos([photo()], [photo()], 1), { ok: true });
    assert.deepEqual(checkItemPhotos([photo()], [photo()], 2), { ok: true });
    assert.deepEqual(checkItemPhotos([], [photo(), photo(), photo(), photo()], 0), { ok: false, reason: "count" });
    assert.deepEqual(checkItemPhotos([photo()], [photo()], 14), { ok: false, reason: "order-count" });
  });

  it("numera as fotos pela ordem dos produtos", () => {
    const items = [item(SHEIN, 1, "", "SHEIN", [photo(), photo()]), item(TEMU), item(AMAZON, 1, "", "AMAZON", [photo()])];
    assert.deepEqual(photoNumbersByItem(items), [[1, 2], [], [3]]);
    assert.equal(totalPhotos(items), 3);
  });

  it("o texto enviado diz ao admin de que produto é cada foto", () => {
    const text = buildExternalOrderText([
      item(SHEIN, 2, "Cor preta", "SHEIN", [photo(), photo()]),
      item(TEMU, 1, "", "TEMU"),
      item(null, 1, "Perfume Dior Sauvage 100ml", "OTHER", [photo()]),
    ], label);
    assert.ok(text.cleanDescription.includes("1) SHEIN · 2 unidades · Link 1 (shein.com) · Fotos 1, 2"));
    assert.ok(text.cleanDescription.includes("2) Temu · 1 unidade · Link 2 (temu.com)\n"));
    assert.ok(text.cleanDescription.includes("3) Outra loja · 1 unidade · Sem link · Foto 3"));
    assert.ok(text.originalRawMessage.includes("Descrição: Cor preta\nFotos 1, 2 (anexadas ao pedido)"));
    assert.ok(text.originalRawMessage.includes("Descrição: Perfume Dior Sauvage 100ml\nFoto 3 (anexadas ao pedido)"));
  });
});

describe("limites do backend (tamanho das colunas)", () => {
  it(`${MAX_ORDER_ITEMS} produtos típicos cabem nos limites`, () => {
    const items = Array.from({ length: MAX_ORDER_ITEMS }, (_, i) =>
      item(`https://www.shein.com/Product-Name-Here-p-${1000000 + i}.html?src_identifier=share&main_attr=27_1234`, 1 + i, "Cor preta, tamanho M, modelo slim fit"));
    assert.equal(buildExternalOrderText(items, label).overLimit, null);
  });

  it("assinala quando a mensagem passa os 4000 caracteres", () => {
    const longLink = (i) => `https://www.shein.com/${"x".repeat(900)}-${i}`;
    const items = Array.from({ length: 5 }, (_, i) => item(longLink(i), 1));
    assert.ok(buildExternalOrderText(items, label).overLimit);
  });

  it("assinala quando os Detalhes passam os 2000 caracteres", () => {
    const items = Array.from({ length: 8 }, (_, i) => item(`https://shein.com/p-${i}`, 1, "d".repeat(300)));
    assert.equal(buildExternalOrderText(items, label).overLimit, "cleanDescription");
  });
});

describe("página /orders/external/new — integração (contrato inalterado)", () => {
  const page = read("../app/(client)/orders/external/new/page.tsx");

  it("continua a enviar para o mesmo endpoint e os mesmos campos", () => {
    assert.ok(page.includes('apiFetch<SubmissionResponse>("orders/external"'));
    for (const field of ["productLink", "externalCartUrl", "originalRawMessage", "cleanDescription", "detectedLinks", "quantity", "sourceStore", "requestInputType", "screenshots"]) {
      assert.ok(page.includes(`"${field}"`), `campo ${field} em falta`);
    }
  });

  it("mantém o fluxo do catálogo intacto", () => {
    assert.ok(page.includes("catalog/products/${encodeURIComponent(catalogSlug)}/order"));
    assert.ok(page.includes("selectedVariants: selectedCatalogVariants"));
  });

  it("evita envio duplicado com bloqueio síncrono", () => {
    assert.ok(page.includes("submittingRef.current"));
    assert.ok(page.includes("if (isSubmitting || submittingRef.current)"));
    assert.ok(page.includes("submittingRef.current = false"));
  });

  it("fotos seguem por produto (sem upload global)", () => {
    assert.ok(page.includes("items.flatMap((item) => item.photos)"));
    assert.ok(!page.includes("handleScreenshotChange"));
    assert.ok(!page.includes('id="screenshotInput"'));
    const builder = read("../components/external-order-items-builder.tsx");
    assert.ok(builder.includes("Fotos do produto"));
    assert.ok(builder.includes("addDraftPhotos"));
  });

  it("botão principal e construtor de produtos presentes", () => {
    assert.ok(page.includes("Enviar pedido à ShopeeMz"));
    assert.ok(page.includes("<ExternalOrderItemsBuilder"));
  });
});

describe("parseExternalOrderSummary — mostrar ao cliente cada produto com as suas fotos", () => {
  it("le de volta o resumo de varios produtos, com fotos e links de cada um", () => {
    const items = [
      item(null, 1, ["calsas cardo zhara", "Preta"].join("\n"), "ZARA", [photo("a.jpg"), photo("b.jpg")]),
      item(TEMU, 2, "", "TEMU", []),
      item(null, 1, "camiseta linho / Azul", "MR_PRICE", [photo("c.jpg"), photo("d.jpg")]),
    ];
    const names = (id) => ({ ZARA: "Zara", TEMU: "Temu", MR_PRICE: "Mr Price" })[id] ?? id;
    const text = buildExternalOrderText(items, names);
    const summary = parseExternalOrderSummary(text.cleanDescription);
    assert.equal(summary.productCount, 3);
    assert.equal(summary.totalQuantity, 4);
    assert.deepEqual(summary.items.map((x) => [x.number, x.store, x.quantity, x.linkNumber, x.linkDomain, x.photoNumbers, x.description]), [
      [1, "Zara", 1, null, null, [1, 2], "calsas cardo zhara / Preta"],
      [2, "Temu", 2, 1, "temu.com", [], null],
      [3, "Mr Price", 1, null, null, [3, 4], "camiseta linho / Azul"],
    ]);
  });

  it("le o texto do pedido real (2 produtos, 1 foto cada)", () => {
    const text = [
      "2 produtos · 2 unidades no total",
      "",
      "1) Zara · 1 unidade · Sem link · Foto 1",
      "   calsas cardo zhara / Preta",
      "2) Mr Price · 1 unidade · Sem link · Foto 2",
      "   camiseta linho / Azul",
    ].join("\n");
    const summary = parseExternalOrderSummary(text);
    assert.deepEqual(summary.items.map((x) => [x.store, x.photoNumbers, x.description]), [
      ["Zara", [1], "calsas cardo zhara / Preta"],
      ["Mr Price", [2], "camiseta linho / Azul"],
    ]);
  });

  it("devolve null para um so produto ou texto livre (mostra-se o texto como esta)", () => {
    assert.equal(parseExternalOrderSummary("Cor preta, tamanho M"), null);
    assert.equal(parseExternalOrderSummary(SHEIN), null);
    assert.equal(parseExternalOrderSummary(""), null);
    assert.equal(parseExternalOrderSummary(null), null);
    assert.equal(parseExternalOrderSummary(["2 produtos · 2 unidades no total", "", "   descricao sem produto"].join("\n")), null);
  });
});

describe("itemsJsonField — produtos separados para a equipa cotar cada um", () => {
  it("envia cada produto com loja, quantidade, descricao, link e quantas fotos tem", () => {
    const items = [
      item(null, 1, "calsas cardo zhara / Preta", "ZARA", [photo("a.jpg"), photo("b.jpg")]),
      item(TEMU, 2, "", "TEMU", []),
      item(null, 1, "", "MR_PRICE", [photo("c.jpg")]),
    ];
    assert.deepEqual(JSON.parse(itemsJsonField(items)), [
      { link: null, store: "ZARA", quantity: 1, description: "calsas cardo zhara / Preta", photoCount: 2 },
      { link: TEMU, store: "TEMU", quantity: 2, description: null, photoCount: 0 },
      // So foto: o backend recusa produto sem link nem descricao, por isso vai o texto "procurar pela foto".
      { link: null, store: "MR_PRICE", quantity: 1, description: "Procurar o produto das fotos em anexo (sem link nem descrição)", photoCount: 1 },
    ]);
  });

  it("o formulario envia itemsJson no mesmo pedido das fotos", () => {
    const page = read("../app/(client)/orders/external/new/page.tsx");
    assert.match(page, /body\.append\("itemsJson", itemsJsonField\(items\)\)/);
  });
});

describe("pagina publica da cotacao — preco de cada produto", () => {
  const page = read("../app/quote/[code]/page.tsx");
  it("com varios produtos mostra o preco de cada um e o total dos produtos", () => {
    assert.match(page, /const perProduct = quoteLines\.length > 1;/);
    assert.match(page, /row\(lineTitle\(line\), line\.productAmountMzn\)/);
    assert.match(page, /Total dos produtos/);
  });
  it("sem precos por produto continua com o valor unico de antes", () => {
    assert.match(page, /"Produto convertido", q\?\.productAmountMzn/);
  });
});

describe("telemovel — um link comprido nao alarga a pagina", () => {
  it("as grelhas do pedido limitam a coluna a largura do ecra (grid-cols-1)", () => {
    const builder = read("../components/external-order-items-builder.tsx");
    const page = read("../app/(client)/orders/external/new/page.tsx");
    assert.match(builder, /<div className="grid grid-cols-1 gap-4">/);
    assert.match(builder, /className="mt-4 grid grid-cols-1 gap-2\.5"/);
    assert.match(page, /className="grid grid-cols-1 gap-4">/);
    assert.doesNotMatch(page, /className="grid gap-4"/);
  });
});
