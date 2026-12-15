import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");

describe("página inicial — produtos por encomenda com preço sob consulta", () => {
  const home = read("app/page.tsx");

  it("não exclui produtos QUOTE_REQUIRED por terem preço 0", () => {
    const fn = home.slice(home.indexOf("function getHomeChoiceProducts"), home.indexOf("function ShopeeChoicesSection"));
    assert.match(fn, /product\.pricingMode === "QUOTE_REQUIRED" \|\| Number\(product\.finalPrice\) > 0/);
    assert.match(fn, /catalogImage\(product\)/, "continua a exigir imagem");
  });

  it("usa o mesmo cartão do catálogo (Preço sob consulta / Solicitar cotação)", () => {
    assert.match(home, /<CatalogCard key=\{product\.id\} product=\{product\} \/>/);
    assert.doesNotMatch(home, /function CatalogHomeCard/);
    const card = read("components/catalog/catalog-card.tsx");
    assert.match(card, /"Preço sob consulta"/);
    assert.match(card, /"Solicitar cotação"/);
  });
});
