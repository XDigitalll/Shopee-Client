import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const read = (relativePath) => readFileSync(join(root, relativePath), "utf8").replace(/\r\n/g, "\n");

describe("extrato da encomenda (billing page)", () => {
  it("proxy never forwards an empty body (Spring answers 415 to an empty text/plain body)", () => {
    const proxy = read("app/api/xdigital/[...path]/route.ts");
    assert.match(proxy, /const text = await request\.text\(\);\s*if \(text\) \{\s*init\.body = text;\s*\}/);
    assert.doesNotMatch(proxy, /init\.body = await request\.text\(\);/);
  });

  it("extra payment form shows where to transfer (same public payment settings as the main payment)", () => {
    const page = read("app/(client)/orders/[id]/billing/page.tsx");
    assert.match(page, /fetch\("\/api\/payment-settings\/public"/);
    assert.match(page, /Transfira para/);
    assert.match(page, /<ProofForm orderId=\{orderId\} charge=\{charge\} accounts=\{payToAccounts\} onDone=\{done\} \/>/);
    assert.match(page, />Extrato da encomenda<\/h1>/);
  });

  it("orders card links to the statement only after the quote stage", () => {
    const orders = read("app/(client)/orders/page.tsx");
    assert.match(orders, /isExternal && !\["CREATED", "PENDING", "UNDER_REVIEW"\]\.includes\(status\) && <Link href=\{`\/orders\/\$\{order\.id\}\/billing`\}/);
    assert.match(orders, />Extrato da encomenda<\/Link>/);
  });
});
