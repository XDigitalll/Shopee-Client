import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { groupCostRows } from "../lib/quote-route-groups.ts";
import { quoteShippingLabel, weightQuoteNotice } from "../lib/quote-weight.ts";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("cotacao de encomenda por peso (cliente)", () => {
  it("avisa que o peso se paga a parte, com a tarifa actual", () => {
    const notice = weightQuoteNotice({ weightBilled: true, weightRatePerKgMzn: 850 });
    assert.equal(notice.title, "O peso é cobrado à parte, à chegada a Maputo");
    assert.equal(notice.rate, 850);
    assert.match(notice.text, /não inclui o peso/);
    assert.match(notice.text, /tarifa do dia em que chega/);
  });

  it("com escaloes mostra a tabela; com preco unico ou dados invalidos, nao", () => {
    const tiers = [{ upToKg: 5, ratePerKg: 300 }, { upToKg: 10.5, ratePerKg: 250 }, { upToKg: null, ratePerKg: 200 }];
    const of = (weightRateTiers) => weightQuoteNotice({ weightBilled: true, weightRatePerKgMzn: 300, weightRateTiers }).tiers;
    assert.deepEqual(of(tiers), [
      { label: "Até 5 kg", rate: 300 }, { label: "Mais de 5 até 10,5 kg", rate: 250 }, { label: "Acima de 10,5 kg", rate: 200 },
    ]);
    for (const other of [null, undefined, [tiers[2]], [{ upToKg: null, ratePerKg: 300 }, tiers[2]], [tiers[0], { ratePerKg: 0 }]]) {
      assert.deepEqual(of(other), []);
    }
  });

  it("sem tarifa continua a avisar, sem inventar um valor", () => {
    for (const rate of [null, undefined, 0, "", "abc"]) {
      assert.equal(weightQuoteNotice({ weightBilled: true, weightRatePerKgMzn: rate }).rate, null);
    }
  });

  it("as outras encomendas nao levam aviso e mantem a etiqueta do envio", () => {
    for (const quote of [null, undefined, {}, { weightBilled: false, weightRatePerKgMzn: 850 }, { weightBilled: null }]) {
      assert.equal(weightQuoteNotice(quote), null);
      assert.equal(quoteShippingLabel(quote, "Transporte"), "Transporte");
    }
    assert.equal(quoteShippingLabel({ weightBilled: true }, "Transporte"), "Entrega da loja oficial");
  });

  it("varias origens: o envio de cada grupo tem a etiqueta da loja oficial", () => {
    const group = { groupNo: 1, shippingFeeMzn: 350, siteCommissionMzn: 0 };
    assert.deepEqual(groupCostRows(group).map((row) => row.label), ["Transporte"]);
    assert.deepEqual(groupCostRows(group, "Entrega da loja oficial").map((row) => row.label), ["Entrega da loja oficial"]);
  });

  it("nas duas paginas o aviso aparece antes do botao de aceitar", () => {
    const account = read("app/(client)/orders/[id]/quote/page.tsx");
    assert.ok(account.indexOf("<WeightQuoteNotice quote={q} />") > 0);
    assert.ok(account.indexOf("<WeightQuoteNotice quote={q} />") < account.indexOf('handleAction("approve")}'));
    const open = read("app/quote/[code]/page.tsx");
    assert.ok(open.indexOf("<WeightQuoteNotice quote={q} />") > 0);
    assert.ok(open.indexOf("<WeightQuoteNotice quote={q} />") < open.indexOf("onClick={acceptQuote}"));
  });
});
