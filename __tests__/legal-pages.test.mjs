import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";

const read = (file) => readFileSync(file, "utf8");
const privacy = read("app/privacy/page.tsx");
const terms = read("app/terms/page.tsx");
const refunds = read("app/refunds/page.tsx");
const delivery = read("app/delivery-policy/page.tsx");
const all = [privacy, terms, refunds, delivery];

describe("Textos legais", () => {
  it("não citam a lei de dados que não existe nem um email diferente do contacto oficial", () => {
    for (const text of all) {
      assert.doesNotMatch(text, /1\/2021|46\/2002|suporte@/);
    }
  });
  it("não têm as cláusulas que a Lei 22/2009 considera nulas", () => {
    for (const text of all) {
      assert.doesNotMatch(text, /responsabilidade máxima|renúncia a qualquer|48 horas após a recepção|taxa de processamento/);
    }
  });
  it("dizem o mesmo sobre desistência, defeitos e reembolsos", () => {
    for (const text of [terms, refunds]) {
      assert.match(text, /7 dias úteis/);
      assert.match(text, /30 dias depois de (o descobrires|descobrires)/);
      assert.match(text, /30 dias/);
    }
    assert.match(read("app/(client)/store/[id]/page.tsx"), /title: "Devolução", sub: "Até 7 dias úteis"/);
  });
  it("os prazos de mudança de preço são os do sistema", () => {
    assert.match(terms, /até 3%/);
    assert.match(terms, /72 horas para decidir/);
    assert.match(terms, /48 horas para o fazer/);
  });
  it("a política lista todos os cookies que o site cria", () => {
    for (const [, name] of read("lib/session.ts").matchAll(/= "(shopee_client_\w+)"/g)) {
      assert.ok(privacy.includes(name), name);
    }
  });
  it("as referências entre secções apontam para a secção certa", () => {
    assert.match(terms, /title: "12\. Prazos e entrega"/);
    assert.match(terms, /title: "13\. Direito de desistir da compra"/);
    assert.match(terms, /title: "22\. Reclamações/);
    assert.match(privacy, /title: "12\. Os teus direitos"/);
  });
  it("a identificação da empresa só mostra dados preenchidos", () => {
    assert.match(read("lib/company-info.ts"), /rows\.filter\(\(\[, value\]\) => value\)/);
  });
});
