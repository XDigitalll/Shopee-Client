/**
 * Guards for button loading indicators (phase 2 of button feedback).
 * Behaviour (indicator timing, no duplicates, restore after error) was validated in a headless browser;
 * these tests keep the implementation in place.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { describe, test } from "node:test";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

function openTagEnd(src, i) {
  let depth = 0;
  let quote = null;
  for (let j = i + 7; j < src.length; j++) {
    const c = src[j];
    if (quote) { if (c === quote && src[j - 1] !== "\\") quote = null; continue; }
    if (c === '"' || c === "'" || c === "`") { quote = c; continue; }
    if (c === "{") depth++;
    else if (c === "}") depth--;
    else if (c === ">" && depth === 0) return j;
  }
  return -1;
}

describe("every button that shows a progress label is marked aria-busy", () => {
  const files = execSync("git ls-files app components", { cwd: new URL("..", import.meta.url) })
    .toString().split(/\r?\n/).filter((f) => f.endsWith(".tsx"));

  test("no button switches to an 'A …...' label without aria-busy", () => {
    const missing = [];
    for (const f of files) {
      const src = read(f);
      let i = 0;
      while ((i = src.indexOf("<button", i)) >= 0) {
        const end = openTagEnd(src, i);
        const close = src.indexOf("</button>", end);
        const open = src.slice(i, end + 1);
        const inner = src.slice(end + 1, close);
        if (/disabled=\{/.test(open) && /\?\s*"A [^"]*(\.\.\.|…)"/.test(inner) && !/aria-busy=/.test(open)) {
          missing.push(`${f}:${src.slice(0, i).split("\n").length}`);
        }
        i = end;
      }
    }
    assert.deepEqual(missing, []);
  });
});

describe("cart quantity", () => {
  const cart = read("app/(client)/cart/page.tsx");
  test("shows a spinner in place of the quantity while that item updates", () => {
    assert.match(cart, /aria-busy=\{isBusy\}>/);
    assert.match(cart, /\{isBusy \? \([\s\S]*?animate-spin[\s\S]*?A atualizar quantidade[\s\S]*?\) : item\.quantity\}/);
  });
});

describe("progress shows on the button that was clicked", () => {
  test("quote: accept and reject have their own progress state", () => {
    const quote = read("app/(client)/orders/[id]/quote/page.tsx");
    assert.match(quote, /setBusyAction\(action\)/);
    assert.match(quote, /finally \{\s*setIsBusy\(false\);\s*setBusyAction\(null\);/);
    assert.match(quote, /busyAction === "approve" \? "A processar\.\.\."/);
    assert.match(quote, /busyAction === "cancel" \? "A recusar\.\.\." : "Recusar proposta"/);
  });

  test("login verification: confirm and resend have their own progress state", () => {
    const login = read("app/login/page.tsx");
    assert.match(login, /setVerificationAction\("resend"\)/);
    assert.match(login, /setVerificationAction\("confirm"\)/);
    assert.match(login, /verificationAction === "resend" \? "A reenviar\.\.\." : "Reenviar código"/);
  });
});

describe("Google login", () => {
  const login = read("app/login/page.tsx");
  test("shows progress until the browser leaves and blocks repeated clicks", () => {
    assert.match(login, /setGoogleRedirecting\(true\)/);
    assert.match(login, /disabled=\{isBusy \|\| googleRedirecting\}/);
    assert.match(login, /googleRedirecting \? "A abrir o Google\.\.\." : "Continuar com Google"/);
  });
  test("is usable again when the page is restored with the back button", () => {
    assert.match(login, /addEventListener\("pageshow", handlePageShow\)/);
  });
});

describe("payment", () => {
  const payment = read("app/(client)/orders/[id]/payment/page.tsx");
  test("mobile PaySuite button shows progress (it only had a static label)", () => {
    assert.match(payment, /\{isPaySuiteBusy \? "A iniciar pagamento\.\.\." : mobilePayButtonLabel\}/);
  });
  test("both PaySuite buttons expose aria-busy", () => {
    assert.equal((payment.match(/aria-busy=\{isPaySuiteBusy\}/g) || []).length, 2);
  });
});

describe("shared pieces", () => {
  test("product card action exposes aria-busy and a progress cursor while pending", () => {
    const card = read("components/products/shared-product-card.tsx");
    assert.match(card, /aria-busy=\{Boolean\(actionPending\)\}/);
    assert.match(card, /cursor: actionPending \? "progress"/);
  });
  test("spinners slow down (not stop) under prefers-reduced-motion", () => {
    const css = read("app/globals.css");
    const rm = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    assert.match(rm, /\.animate-spin \{\s*animation-duration: 1\.6s;/);
  });
});
