import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { catalogWeightInfo, catalogWeightNote } from "../lib/catalog-weight.ts";

const read = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("peso nos produtos do catálogo", () => {
  it("peso pago à chegada: avisa que o preço não o inclui", () => {
    const product = { pricingMode: "FIXED_PRICE", weightChargedOnArrival: true };
    assert.equal(catalogWeightNote(product), "+ peso à chegada");
    assert.equal(catalogWeightInfo(product).onArrival, true);
    assert.match(catalogWeightInfo(product).text, /não está incluído.*pesamos e dizemos-te o valor a pagar/);
  });

  it("peso no preço: diz que paga tudo agora e não põe nada nos cartões", () => {
    const product = { pricingMode: "FIXED_PRICE", weightChargedOnArrival: false };
    assert.equal(catalogWeightNote(product), null);
    assert.match(catalogWeightInfo(product).text, /Pagas tudo agora/);
  });

  it("sob cotação ou sem indicação do servidor: não promete nada", () => {
    for (const product of [null, undefined, {}, { weightChargedOnArrival: null }, { pricingMode: "QUOTE_REQUIRED", weightChargedOnArrival: true }]) {
      assert.equal(catalogWeightNote(product), null);
      assert.equal(catalogWeightInfo(product), null);
    }
  });

  it("aparece no cartão, na pesquisa, no produto e antes de pagar", () => {
    assert.match(read("components/catalog/catalog-card.tsx"), /priceNote=\{catalogWeightNote\(product\)\}/);
    assert.match(read("app/(client)/pesquisa/page.tsx"), /priceNote=\{catalogWeightNote\(p\)\}/);
    assert.match(read("app/(client)/store/[id]/page.tsx"), /data-catalog-weight/);
    assert.match(read("app/(client)/orders/[id]/payment/page.tsx"), /order\?\.weightBilled && !deliveryCollectionActive/);
  });
});
