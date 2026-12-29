import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import assert from "node:assert/strict";

const read = (file) => readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const files = ["app", "components"].flatMap((dir) =>
  readdirSync(dir, { recursive: true }).map((name) => path.join(dir, String(name))).filter((name) => name.endsWith(".tsx")),
);

describe("Foco ao entrar numa página", () => {
  const layout = read("app/layout.tsx");
  it("a página nova abre no topo (o Next desliga o deslize suave ao navegar)", () => {
    assert.match(layout, /<html[^>]*data-scroll-behavior="smooth"/);
  });
  it("o guia de atenção está em todas as páginas", () => {
    assert.match(layout, /<AttentionGuide \/>/);
  });
});

describe("Janelas por cima da página", () => {
  it("todas as que tapam o ecrã são anunciadas como janela (o foco entra nelas) ou como carregamento", () => {
    for (const file of files) {
      const source = read(file);
      for (const match of source.matchAll(/fixed inset-0/g)) {
        const around = source.slice(Math.max(0, match.index - 250), match.index + 750);
        assert.match(around, /aria-modal|role="status"|aria-busy|aria-live/, `${file}: ${source.slice(match.index, match.index + 80)}`);
      }
    }
  });
  it("os avisos ficam por cima de qualquer janela", () => {
    const dock = read("components/client-feedback-state.tsx");
    const dockLayer = Number(dock.match(/pointer-events-none fixed inset-x-0[^"]*z-\[(\d+)\]/)[1]);
    for (const file of files) {
      for (const [, layer] of read(file).matchAll(/fixed inset-0 z-\[(\d+)\]/g)) {
        if (Number(layer) < 9999) assert.ok(Number(layer) < dockLayer, `${file}: z-${layer}`);
      }
    }
  });
  it("cancelar um pedido só fecha a janela quando o cancelamento resulta", () => {
    const page = read("app/(client)/orders/page.tsx");
    assert.match(page, /if \(cancelled\) closeConfirmAction\(\)/);
    assert.match(page, /id="cancel-reason-error" role="alert"/);
  });
});

describe("Erros visíveis ao cliente", () => {
  it("todas as caixas que mostram um erro têm role=\"alert\"", () => {
    const errorBox = /<(p|div)([^>]*)>\s*\{(error|danger|pageError|fieldError|loginError|registerError|verificationError|cancelReasonError|dangerFeedback|errorMessage|fieldErrors\.\w+)\}/g;
    let found = 0;
    for (const file of files) {
      for (const [, , attributes, name] of read(file).matchAll(errorBox)) {
        found += 1;
        assert.match(attributes, /role="alert"/, `${file}: {${name}}`);
      }
    }
    assert.ok(found >= 12, `só ${found} encontradas`);
  });
});

describe("Adicionar link: termos junto do botão", () => {
  const page = read("app/(client)/orders/external/new/page.tsx");
  it("a caixa dos termos é o último elemento antes do botão de enviar", () => {
    const terms = page.indexOf("ref={termsRef}");
    const submit = page.indexOf('type="submit"');
    assert.ok(terms > page.indexOf("Passo 3 de 3") && terms < submit);
    assert.doesNotMatch(page.slice(terms, submit), /<input[^>]*type="(?!checkbox)|Não pagas nada agora|rounded-\[24px\]/);
    assert.equal(page.split("ref={termsRef}").length, 2);
  });
  it("ler os termos abre noutro separador: o pedido não se perde", () => {
    assert.match(page, /href="\/terms" target="_blank"/);
    assert.match(page, /href="\/privacy" target="_blank"/);
  });
});

describe("Tamanho do site", () => {
  const css = read("app/globals.css");
  it("é mais pequeno, com letra mínima legível e sem o iPhone aproximar os campos", () => {
    assert.match(css, /font-size: 93\.75%/);
    assert.match(css, /min-width: 1024px\) \{\n  html \{\n    font-size: 87\.5%/);
    assert.match(css, /--text-xs: max\(0\.75rem, 11\.5px\)/);
    assert.match(css, /textarea \{\n    font-size: 16px/);
  });
});
