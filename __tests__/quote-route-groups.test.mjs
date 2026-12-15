import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { arrivalLabel, groupCostRows, productsOfGroup, rateLabel, routeTitle, sortedRouteGroups } from "../lib/quote-route-groups.ts";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const za = {
  groupNo: 1, routeName: "Africa do Sul -> Maputo", estimatedDays: "10-15 dias", currency: "ZAR", exchangeRate: 3.5,
  shippingFeeMzn: 350, customsType: "PERCENT", customsValue: 10, customsAmountMzn: 210, riskPercent: 5, riskAmountMzn: 105,
  sitePercent: 15, siteCommissionMzn: 315, totalMzn: 3080,
};

describe("cotacao com varias origens (cliente)", () => {
  it("ordena os grupos e mostra a rota com seta", () => {
    assert.deepEqual(sortedRouteGroups([{ groupNo: 2 }, za]).map((group) => group.groupNo), [1, 2]);
    assert.equal(routeTitle(za), "Africa do Sul → Maputo");
    assert.equal(routeTitle({ groupNo: 3, origin: "Miami", destination: "Maputo" }), "Miami → Maputo");
  });

  it("cada grupo mostra so o seu prazo e o seu cambio", () => {
    assert.equal(arrivalLabel("10-15 dias"), "Chega em 10–15 dias");
    assert.equal(arrivalLabel(null), "Prazo a confirmar");
    assert.equal(rateLabel(za), "1 ZAR = 3,5 MT".replace("3,5", (3.5).toLocaleString("pt-MZ", { minimumFractionDigits: 2, maximumFractionDigits: 4 })));
  });

  it("lista os custos do grupo com as percentagens; alfandega fixa sem %", () => {
    assert.deepEqual(groupCostRows(za).map((row) => row.label), ["Transporte", "Alfândega (10%)", "Reserva de risco (5%)", "Serviço ShopeeMz (15%)"]);
    assert.deepEqual(groupCostRows({ ...za, customsType: "FIXED", riskAmountMzn: 0 }).map((row) => row.label), ["Transporte", "Alfândega", "Serviço ShopeeMz (15%)"]);
  });

  it("cada produto aparece dentro da sua origem", () => {
    const products = [{ key: 1, groupNo: 1 }, { key: 2, groupNo: 2 }, { key: 3, groupNo: 1 }];
    assert.deepEqual(productsOfGroup(products, 1).map((product) => product.key), [1, 3]);
  });

  it("as duas paginas da cotacao mostram as origens e escondem o prazo/cambio unico", () => {
    for (const page of ["app/(client)/orders/[id]/quote/page.tsx", "app/quote/[code]/page.tsx"]) {
      const source = read(page);
      assert.match(source, /<QuoteRouteGroups groups=\{routeGroups\}/);
      assert.match(source, /sortedRouteGroups\(q\?\.routeGroups\)/);
    }
    assert.match(read("app/quote/[code]/page.tsx"), /multiRoute \? null : q\?\.estimatedDays/);
  });
});
