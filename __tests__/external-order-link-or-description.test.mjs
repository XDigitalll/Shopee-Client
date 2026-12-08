// Campo "Link ou descrição do produto" da encomenda por link: aceita um link, um texto a descrever
// o que o cliente procura, ou fica vazio quando o cliente só junta uma foto.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  MAX_ITEM_DESCRIPTION_CHARS,
  PHOTO_ONLY_DESCRIPTION,
  buildExternalOrderText,
  isValidDescription,
  resolveItemInput,
} from "../lib/external-order-items.ts";

const photo = { name: "foto.jpg", size: 1000, type: "image/jpeg" };
const item = (patch) => ({ id: "a", link: null, quantity: 1, description: "", store: "OTHER", photos: [], ...patch });

describe("resolveItemInput", () => {
  it("link: fica como link e os detalhes como descrição", () => {
    assert.deepEqual(resolveItemInput(" https://www.shein.com/p-123.html ", "cor preta", 0),
      { ok: true, link: "https://www.shein.com/p-123.html", description: "cor preta" });
  });

  it("domínio sem https:// continua a ser link", () => {
    const result = resolveItemInput("shein.com/p-123.html", "", 0);
    assert.equal(result.ok && result.link, "https://shein.com/p-123.html");
  });

  it("link com texto promocional à volta: fica só o link", () => {
    const result = resolveItemInput("Vê isto na SHEIN https://shein.com/p-1.html agora", "", 0);
    assert.deepEqual(result, { ok: true, link: "https://shein.com/p-1.html", description: "" });
  });

  it("texto em vez de link: produto sem link, com o texto como descrição", () => {
    assert.deepEqual(resolveItemInput("Calças cargo pretas da SHEIN", "", 0),
      { ok: true, link: null, description: "Calças cargo pretas da SHEIN" });
  });

  it("texto + detalhes: juntam-se na descrição", () => {
    assert.deepEqual(resolveItemInput("Ténis Nike Air Force", "tamanho 42, brancos", 0),
      { ok: true, link: null, description: "Ténis Nike Air Force\ntamanho 42, brancos" });
  });

  it("só foto, sem link nem texto: aceite", () => {
    assert.deepEqual(resolveItemInput("", "", 1), { ok: true, link: null, description: "" });
  });

  it("vazio e sem foto: pede link, descrição ou foto", () => {
    assert.deepEqual(resolveItemInput("  ", "", 0), { ok: false, field: "link", reason: "missing" });
  });

  it("campo principal vazio com boa descrição nos detalhes: aceite", () => {
    assert.deepEqual(resolveItemInput("", "Vestido vermelho comprido", 0),
      { ok: true, link: null, description: "Vestido vermelho comprido" });
  });

  it("descrição fraca sem link é recusada, mesmo com foto (o backend recusa-a)", () => {
    assert.deepEqual(resolveItemInput("vestido", "", 1), { ok: false, field: "link", reason: "weak-description" });
    assert.deepEqual(resolveItemInput("", "azul", 1), { ok: false, field: "description", reason: "weak-description" });
    assert.equal(isValidDescription("vestido"), false);
  });

  it("com link, os detalhes podem ser curtos", () => {
    assert.equal(resolveItemInput("https://shein.com/p-1.html", "M", 0).ok, true);
  });

  it("link mal copiado não passa por descrição", () => {
    for (const broken of ["htp://shein", "shein,com/p-1.html", "https:/"]) {
      assert.deepEqual(resolveItemInput(broken, "", 1), { ok: false, field: "link", reason: "invalid-link" }, broken);
    }
  });

  it("dois links: um produto de cada vez", () => {
    assert.deepEqual(resolveItemInput("https://shein.com/a https://temu.com/b", "", 0),
      { ok: false, field: "link", reason: "multiple" });
  });

  it("link dentro dos detalhes é recusado", () => {
    assert.deepEqual(resolveItemInput("https://shein.com/a", "igual a https://temu.com/b", 0),
      { ok: false, field: "description", reason: "link-in-description" });
    assert.deepEqual(resolveItemInput("quero isto www.shein.com vestido", "", 0),
      { ok: false, field: "link", reason: "link-in-description" });
  });

  it("descrição acima do limite é recusada", () => {
    const long = "calças ".repeat(80);
    assert.ok(long.trim().length > MAX_ITEM_DESCRIPTION_CHARS);
    assert.deepEqual(resolveItemInput(long, "", 0), { ok: false, field: "link", reason: "description-too-long" });
    assert.deepEqual(resolveItemInput("https://shein.com/a", long, 0), { ok: false, field: "description", reason: "description-too-long" });
  });
});

describe("texto do pedido sem link", () => {
  it("só descrição: pedido do tipo DESCRIPTION com o texto do cliente", () => {
    const text = buildExternalOrderText([item({ description: "Calças cargo pretas da SHEIN" })]);
    assert.equal(text.requestInputType, "DESCRIPTION");
    assert.equal(text.productLink, null);
    assert.equal(text.cleanDescription, "Calças cargo pretas da SHEIN");
    assert.equal(text.originalRawMessage, "Calças cargo pretas da SHEIN");
  });

  it("só foto: a equipa recebe a indicação para procurar pelo produto da foto", () => {
    const text = buildExternalOrderText([item({ photos: [photo] })]);
    assert.equal(text.requestInputType, "DESCRIPTION");
    assert.equal(text.cleanDescription, PHOTO_ONLY_DESCRIPTION);
    assert.equal(isValidDescription(PHOTO_ONLY_DESCRIPTION), true);
    assert.equal(text.originalRawMessage, PHOTO_ONLY_DESCRIPTION);
    assert.equal(text.overLimit, null);
  });

  it("vários produtos: link, descrição e só foto no mesmo pedido", () => {
    const text = buildExternalOrderText([
      item({ id: "a", link: "https://shein.com/p-1.html", store: "SHEIN" }),
      item({ id: "b", description: "Ténis Nike Air Force brancos" }),
      item({ id: "c", photos: [photo] }),
    ]);
    assert.equal(text.requestInputType, "LINK");
    assert.deepEqual(text.detectedLinks, ["https://shein.com/p-1.html"]);
    assert.ok(text.originalRawMessage.includes("Sem link\nDescrição: Ténis Nike Air Force brancos"));
    assert.ok(text.originalRawMessage.includes("Sem link\nFoto 1 (anexadas ao pedido)"));
  });
});

describe("formulário", () => {
  const builder = readFileSync(new URL("../components/external-order-items-builder.tsx", import.meta.url), "utf8");

  it("um só campo para link ou descrição, sem a caixa \"Não tenho link\"", () => {
    assert.match(builder, /Link ou descrição do produto/);
    assert.doesNotMatch(builder, /Não tenho link/);
    assert.doesNotMatch(builder, /noLink/);
    // type="url" abriria o teclado sem espaço e o browser recusaria texto livre.
    assert.doesNotMatch(builder, /id="itemLink"[\s\S]{0,120}type="url"/);
  });

  it("o botão de carregar foto tem aspecto de botão (cor da marca, sem tracejado)", () => {
    const button = builder.match(/onClick=\{\(\) => photoInputRef\.current\?\.click\(\)\}[\s\S]{0,700}Carregar foto/);
    assert.ok(button);
    assert.doesNotMatch(button[0], /border-dashed/);
    assert.match(button[0], /borderColor: RED, color: RED, background: SOFT/);
  });
});

describe("chegada à página do pedido", () => {
  const builder = readFileSync(new URL("../components/external-order-items-builder.tsx", import.meta.url), "utf8");
  const page = readFileSync(new URL("../app/(client)/orders/external/new/page.tsx", import.meta.url), "utf8");
  const home = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");

  it("na página inicial só se escolhe a loja: sem campo de texto, com o botão \"Fazer pedido\"", () => {
    const banner = home.slice(home.indexOf("function ExternalOrderBanner()"), home.indexOf("// Product Card"));
    assert.ok(banner.length > 0);
    assert.doesNotMatch(banner, /<input|<form/);
    assert.match(banner, /<StoreLogoPicker value=\{selectedStore\} onChange=\{setSelectedStore\} \/>/);
    assert.match(banner, /router\.push\(`\/orders\/external\/new\?store=\$\{encodeURIComponent\(selectedStore\)\}`\)/);
    assert.match(banner, /"Fazer pedido"/);
  });

  it("texto vindo de outra página fica no formulário: nunca entra sozinho na lista", () => {
    const prefill = builder.match(/const prefillDraft = useCallback\([\s\S]*?\}, \[\]\);/);
    assert.ok(prefill);
    assert.doesNotMatch(prefill[0], /setItems/);
    assert.match(prefill[0], /setDraftState\(\{ \.\.\.EMPTY_DRAFT, link: input,/);
    assert.match(prefill[0], /setNeedsDetail\(!resolveItemInput\(input, "", 0\)\.ok\);/);
    assert.match(page, /prefillDraft\(initialInput, initialStore, initialQuantityValue\);/);
    assert.doesNotMatch(page, /Recebemos o teu produto|um pouco mais de detalhe/);
  });

  it("campo e botão de foto piscam enquanto o texto não chega para um produto", () => {
    assert.equal(builder.split('state.needsDetail && !draftError ? "field-attention" : ""').length, 3);
    assert.match(builder, /if \("link" in patch \|\| "description" in patch\) setNeedsDetail\(false\);/);
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
    assert.match(css, /@keyframes field-attention/);
    assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.field-attention \{ animation: none;/);
  });
});
