/**
 * Guards for the global button interaction feedback (hover/pressed/focus/disabled/reduced-motion).
 * Computed styles were validated in a headless browser; these tests keep the rules in place.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const shell = readFileSync(new URL("../components/client-shell.tsx", import.meta.url), "utf8");
const base = css.slice(css.indexOf("@layer base {"), css.indexOf("@layer components {"));

describe("global button feedback (app/globals.css)", () => {
  test("lives in @layer base so component utilities keep priority", () => {
    assert.ok(base.length > 0, "@layer base block must exist");
  });

  test("pressed state scales buttons slightly, except components with their own active: classes", () => {
    assert.match(base, /:not\(:disabled\):not\(\[class\*="active:"\]\):active[\s\S]*?scale: 0\.97/);
  });

  test("enabled buttons get a pointer cursor (Tailwind v4 preflight does not)", () => {
    assert.match(base, /:not\(:disabled\),[\s\S]*?cursor: pointer/);
  });

  test("keyboard focus uses a visible brand ring, white on the orange header", () => {
    assert.match(base, /:focus-visible \{\s*outline: 2px solid var\(--red\);\s*outline-offset: 2px;/);
    assert.match(base, /header :where\(button, a, \[role="button"\]\):focus-visible \{\s*outline-color: #ffffff;/);
  });

  test("disabled buttons: not-allowed cursor, dimmed only when they have no disabled: styling", () => {
    assert.match(base, /:disabled \{\s*cursor: not-allowed;/);
    assert.match(base, /:disabled:not\(\[class\*="disabled:"\]\) \{\s*opacity: 0\.55;/);
  });

  test("busy controls show a progress cursor (no fake success state)", () => {
    assert.match(base, /\[aria-busy="true"\] \{\s*cursor: progress;/);
    assert.doesNotMatch(css, /success/i);
  });

  test("respects prefers-reduced-motion", () => {
    const rm = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    assert.match(rm, /transition-duration: 0ms !important/);
    assert.match(rm, /:active \{\s*scale: none !important;/);
  });
});

describe("button-like links opt in with .press", () => {
  test(".press defines a pressed scale", () => {
    assert.match(css, /\.press:active \{\s*scale: 0\.96;/);
  });

  test("every bottom-navigation link uses .press", () => {
    const nav = shell.slice(shell.indexOf('aria-label="Navegação principal mobile"'));
    const links = nav.match(/<Link[\s\S]*?className=\{?["`][^"`]*/g) || [];
    assert.equal(links.length, 5);
    for (const link of links) assert.match(link, /className=\{?["`]press /);
  });

  test("the logo link is not turned into a pressable control", () => {
    const logoLink = shell.match(/<Link href="\/"[^>]*>\s*<Logo /);
    assert.ok(logoLink, "logo link must exist in the header");
    assert.doesNotMatch(logoLink[0], /press/);
  });
});

describe("touch feedback on phones and tablets", () => {
  const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
  const enabler = readFileSync(new URL("../components/touch-feedback-enabler.tsx", import.meta.url), "utf8");

  test("a passive touchstart listener is installed app-wide (iOS Safari only applies :active with one)", () => {
    assert.match(layout, /<TouchFeedbackEnabler \/>/);
    assert.match(enabler, /addEventListener\("touchstart", noop, \{ passive: true \}\)/);
  });

  test("mobile menu items show a visible background while pressed and mark the current page", () => {
    const menu = shell.slice(shell.indexOf("{menuOpen && ("), shell.indexOf('aria-label="Navegação principal mobile"'));
    const pressable = menu.match(/active:bg-white\/(20|25|80)/g) || [];
    assert.ok(pressable.length >= 6, `expected pressed backgrounds on menu items, found ${pressable.length}`);
    assert.match(menu, /aria-current=\{isNavItemActive\(item\.href, pathname\) \? "page" : undefined\}/);
  });

  test("bottom navigation links get a pressed highlight without changing the bar height", () => {
    const nav = shell.slice(shell.indexOf('aria-label="Navegação principal mobile"'));
    assert.equal((nav.match(/-my-1 flex flex-col rounded-xl py-1 active:bg-black\/\[0\.06\]/g) || []).length, 5);
  });
});

describe("bottom navigation selected state", () => {
  const nav = shell.slice(shell.indexOf('aria-label="Navegação principal mobile"'));
  test("'Pedidos' uses the most-specific-route rule, so /orders/external/new does not select it", () => {
    assert.doesNotMatch(nav, /pathname\.startsWith\("\/orders"\) \? "text-\[#E8431A\]"/);
    assert.match(nav, /isNavItemActive\("\/orders", pathname\) \? "text-\[#E8431A\]" : "text-gray-700"/);
  });
  test("'Adicionar link' shows a ring and aria-current when it is the current page", () => {
    assert.match(nav, /aria-current=\{isNavItemActive\("\/orders\/external\/new", pathname\) \? "page" : undefined\}/);
    assert.match(nav, /isNavItemActive\("\/orders\/external\/new", pathname\) \? "ring-2/);
  });
  test("the most specific nav item wins in isNavItemActive", () => {
    assert.match(shell, /return !navItems\.some\(\(other\) => other\.href !== href && other\.href\.length > href\.length && matches\(other\.href\)\);/);
    assert.ok(shell.includes('{ href: "/orders/external/new", label: "Comprar por Link" }') && shell.includes('{ href: "/orders", label: "Pedidos" }'));
  });
});
