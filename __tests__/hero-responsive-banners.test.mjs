import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import * as rules from "../lib/banner-presentation.ts";
import { bannerSrcSetUrl, heroSlideFetchPriority, heroSlidesToRender } from "../lib/hero-banner-loading.ts";

const clientRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const adminRoot = path.resolve(clientRoot, "../shopee-admin");
// Fins de linha normalizados: com core.autocrlf=true, um checkout em Windows tem CRLF.
const read = (root, relativePath) => fs.readFileSync(path.join(root, relativePath), "utf8").replace(/\r\n/g, "\n");
const squash = (text) => text.replace(/\s+/g, " ").trim();

const page = read(clientRoot, "app/page.tsx");
const css = read(clientRoot, "app/globals.css");
const media = read(clientRoot, "components/banners/hero-banner-media.tsx");
const hero = page.slice(page.indexOf("function HeroSection("), page.indexOf("// External Order Banner"));

const D = "https://cdn.example.com/d.jpg";
const T = "https://cdn.example.com/t.jpg";
const M = "https://cdn.example.com/m.jpg";

/** Como os 7 banners de produção chegam: só imagem Desktop (pós-migração, valores por omissão ou ausentes). */
const legacyBanners = [
  { id: 1, title: "Compra no mundo", subtitle: "Amazon, Shein", imageUrl: "https://images.unsplash.com/photo-1?w=1400&q=80", ctaText: null, ctaUrl: null },
  { id: 2, title: "Tecnologia", subtitle: "", imageUrl: "https://images.unsplash.com/photo-2?w=1400&q=80", displayMode: "CONTENT", imageFit: "AUTO", imagePosition: "CENTER", tabletImageUrl: null, mobileImageUrl: null, ctaText: "", ctaUrl: "" },
  { id: 3, title: "Link antigo", subtitle: null, imageUrl: "https://images.unsplash.com/photo-3?w=1400&q=80", ctaText: "Ver", ctaUrl: "store" },
];

// ============================================================================
// Regras partilhadas: a loja usa EXACTAMENTE as regras da pré-visualização do painel
// ============================================================================

describe("shared presentation rules", () => {
  it("lib/banner-presentation.ts is identical to the admin copy", () => {
    assert.equal(
      read(clientRoot, "lib/banner-presentation.ts"),
      read(adminRoot, "lib/admin/banner-presentation.ts"),
      "Alterar as regras num repositório obriga a copiar para o outro (pré-visualização = loja).",
    );
  });

  it("the store hero uses the shared rules, not local copies", () => {
    assert.match(page, /from "@\/lib\/banner-presentation"/);
    assert.match(media, /resolveBannerImage\(banner, "desktop"\)/);
    assert.match(media, /resolveBannerImage\(banner, "tablet"\)/);
    assert.match(media, /resolveBannerImage\(banner, "mobile"\)/);
    assert.match(hero, /resolveHeroActions\(/);
    assert.match(hero, /bannerArtLink\(banner\)/);
    assert.doesNotMatch(page, /function bannerObjectPosition|imageFocus/, "regra antiga removida");
  });

  it("admin preview and store use the same overlay gradients and backdrop blur", () => {
    const preview = read(adminRoot, "components/admin/banners/banner-hero-preview.tsx");
    const overlays = [...css.matchAll(/\.hero-banner-overlay \{\s*background:\s*([\s\S]*?);\s*\}/g)].map((m) => squash(m[1]));
    assert.equal(overlays.length, 3, "desktop, tablet (≤1023) e mobile (≤767)");
    for (const overlay of overlays) assert.ok(squash(preview).includes(overlay), `pré-visualização sem: ${overlay}`);
    assert.match(css, /filter: blur\(24px\) brightness\(0\.85\);\s*transform: scale\(1\.15\);/);
    assert.match(preview, /filter: "blur\(24px\) brightness\(0\.85\)", transform: "scale\(1\.15\)"/);
  });
});

// ============================================================================
// Compatibilidade com os banners existentes
// ============================================================================

describe("legacy banners", () => {
  it("show the same desktop image on every device, cropped and framed exactly as before", () => {
    for (const banner of legacyBanners) {
      for (const device of rules.BANNER_DEVICES) {
        const resolved = rules.resolveBannerImage(banner, device);
        assert.equal(resolved.url, banner.imageUrl);
        assert.equal(resolved.fit, "cover");
        assert.equal(resolved.objectPosition, "center 25%", "enquadramento antigo: bannerObjectPosition('center')");
        assert.equal(resolved.showBackdrop, false);
      }
    }
  });

  it("keep the overlay, texts and the two current buttons", () => {
    for (const banner of legacyBanners) {
      assert.equal(rules.normalizeDisplayMode(banner.displayMode), "CONTENT");
      assert.equal(rules.bannerArtLink(banner), null);
      assert.deepEqual(rules.resolveHeroActions(banner).map((a) => a.label), ["Ver produtos", "Comprar do estrangeiro"]);
    }
  });

  it("a legacy link that is not safe is never rendered as href", () => {
    const actions = rules.resolveHeroActions(legacyBanners[2]);
    assert.ok(actions.every((action) => action.href === null));
  });
});

// ============================================================================
// Fallback (todas as combinações) e carregamento por dispositivo
// ============================================================================

describe("image fallback, every combination", () => {
  const chains = { desktop: ["desktop", "tablet", "mobile"], tablet: ["tablet", "desktop", "mobile"], mobile: ["mobile", "tablet", "desktop"] };
  const urls = { desktop: D, tablet: T, mobile: M };

  for (let mask = 1; mask < 8; mask++) {
    const present = { desktop: Boolean(mask & 1), tablet: Boolean(mask & 2), mobile: Boolean(mask & 4) };
    const banner = {
      imageUrl: present.desktop ? D : "",
      tabletImageUrl: present.tablet ? T : null,
      mobileImageUrl: present.mobile ? M : undefined,
    };
    for (const mode of ["CONTENT", "FULL_ART"]) {
      it(`${mode} desktop=${present.desktop} tablet=${present.tablet} mobile=${present.mobile}`, () => {
        for (const device of rules.BANNER_DEVICES) {
          const expected = chains[device].find((source) => present[source]);
          const resolved = rules.resolveBannerImage({ ...banner, displayMode: mode }, device);
          assert.equal(resolved.source, expected, device);
          assert.equal(resolved.url, urls[expected], device);
          assert.equal(resolved.isOwnImage, expected === device, device);
        }
      });
    }
  }

  it("fit and position never depend on the device (one style serves the three <picture> sources)", () => {
    const options = [
      { displayMode: "CONTENT" }, { displayMode: "FULL_ART" }, { imageFit: "COVER", imagePosition: "TOP" },
      { displayMode: "FULL_ART", imageFit: "COVER", imagePosition: "LEFT" }, { imageFit: "CONTAIN" },
    ];
    for (const option of options) {
      const banner = { imageUrl: D, mobileImageUrl: M, ...option };
      const [desktop, tablet, mobile] = rules.BANNER_DEVICES.map((device) => rules.resolveBannerImage(banner, device));
      for (const other of [tablet, mobile]) {
        assert.equal(other.fit, desktop.fit);
        assert.equal(other.objectPosition, desktop.objectPosition);
        assert.equal(other.showBackdrop, desktop.showBackdrop);
      }
    }
  });

  it("each device downloads only its own image through <picture>", () => {
    assert.match(media, /<source media=\{BANNER_MEDIA\.mobile\} srcSet=\{bannerSrcSetUrl\(mobile\)\} \/>/);
    assert.match(media, /<source media=\{BANNER_MEDIA\.tablet\} srcSet=\{bannerSrcSetUrl\(tablet\)\} \/>/);
    assert.match(media, /<img\s+src=\{desktop\.url\}\s+alt=\{alt\}/);
    assert.match(media, /mobile=\{mobile\.url\} tablet=\{tablet\.url\}/);
    // mobile primeiro: o browser usa a primeira <source> cuja media coincide
    assert.ok(media.indexOf("BANNER_MEDIA.mobile") < media.indexOf("BANNER_MEDIA.tablet"));
  });

  it("only current, previous and next slides mount an image", () => {
    assert.deepEqual([...heroSlidesToRender(0, 1)].sort(), [0]);
    assert.deepEqual([...heroSlidesToRender(0, 2)].sort(), [0, 1]);
    assert.deepEqual([...heroSlidesToRender(0, 7)].sort((a, b) => a - b), [0, 1, 6]);
    assert.deepEqual([...heroSlidesToRender(6, 7)].sort((a, b) => a - b), [0, 5, 6]);
    assert.deepEqual([...heroSlidesToRender(-1, 7)].sort((a, b) => a - b), [0, 5, 6]);
    assert.equal(heroSlidesToRender(0, 0).size, 0);
    assert.match(hero, /renderedSlides\.has\(i\) \?/);
  });

  it("first slide is the high-priority image; hidden slides do not compete", () => {
    assert.equal(heroSlideFetchPriority(0, 0), "high");
    assert.equal(heroSlideFetchPriority(0, 3), "high");
    assert.equal(heroSlideFetchPriority(3, 3), "auto");
    assert.equal(heroSlideFetchPriority(4, 3), "low");
    assert.match(media, /fetchPriority=\{fetchPriority\}/);
  });

  it("srcset URLs are escaped", () => {
    assert.equal(bannerSrcSetUrl(" https://x.com/a b,c.jpg "), "https://x.com/a%20b%2Cc.jpg");
    assert.equal(bannerSrcSetUrl("https://images.unsplash.com/p?w=1400&q=80"), "https://images.unsplash.com/p?w=1400&q=80");
  });

  it("a broken image falls back to the gradient, as before", () => {
    assert.match(hero, /failedBannerIds\.has\(b\.id\) \?\s*\(\s*<div className="hero-banner-fallback absolute inset-0" \/>/);
    assert.match(media, /onError=\{onError\}/);
  });
});

// ============================================================================
// Modos
// ============================================================================

describe("display modes", () => {
  it("FULL_ART: no overlay, no bottom shade, no texts and no buttons over the art", () => {
    assert.match(hero, /const isArt = hasBanners && banner !== null && normalizeDisplayMode\(banner\.displayMode\) === "FULL_ART"/);
    assert.match(hero, /className="hero-banner-overlay [^"]*"\s*style=\{\{ zIndex: 1, opacity: isArt \? 0 : 1 \}\}/);
    assert.match(hero, /className="hero-banner-bottom-shade [^"]*"\s*style=\{\{ zIndex: 1, opacity: isArt \? 0 : 1 \}\}/);
    // o bloco visível de título/subtítulo/botões só existe no ramo não-arte
    assert.match(hero, /\{isArt && banner \? \(\s*(\/\/[^\n]*\n\s*)?<h1 className="sr-only">\{banner\.title\}<\/h1>\s*\) : \(\s*<div className="hero-banner-copy/);
    assert.deepEqual(rules.resolveHeroActions({ displayMode: "FULL_ART", imageUrl: D, ctaText: "x", ctaUrl: "/store" }), []);
  });

  it("FULL_ART art is never cropped by default (contain + blurred backdrop)", () => {
    for (const device of rules.BANNER_DEVICES) {
      const resolved = rules.resolveBannerImage({ displayMode: "FULL_ART", imageUrl: D }, device);
      assert.equal(resolved.fit, "contain");
      assert.equal(resolved.showBackdrop, true);
    }
    assert.match(media, /desktop\.showBackdrop \?/);
    assert.match(media, /className="hero-banner-backdrop"/);
  });

  it("CONTENT keeps the readable overlay and the store's texts", () => {
    assert.match(hero, /banner\.title/);
    assert.match(hero, /banner\?\.subtitle/);
    assert.match(css, /\.hero-banner-overlay \{/);
  });
});

// ============================================================================
// Links e botões
// ============================================================================

describe("links and buttons", () => {
  it("custom CTA replaces «Ver produtos» as a real link; «Comprar do estrangeiro» stays", () => {
    const actions = rules.resolveHeroActions({ ctaText: "Ver ofertas", ctaUrl: "/store?promo=1" });
    assert.deepEqual(actions.map((a) => [a.label, a.href]), [["Ver ofertas", "/store?promo=1"], ["Comprar do estrangeiro", null]]);
    assert.match(hero, /action\.href \? \(\s*<Link key="primary" href=\{action\.href\}/);
    assert.match(hero, /onClick=\{\(\) => scrollTo\("produtos"\)\}/);
    assert.match(hero, /onClick=\{\(\) => scrollTo\("pedido-externo"\)\}/);
  });

  it("full art with link: the whole art is one accessible link", () => {
    const art = { displayMode: "FULL_ART", imageUrl: D, ctaUrl: "https://shopeemz.co.mz/promo" };
    assert.equal(rules.bannerArtLink(art), "https://shopeemz.co.mz/promo");
    assert.match(hero, /\{artLink && banner \? \(\s*<Link\s+href=\{artLink\}\s+className="absolute inset-0 touch-pan-y"/);
    assert.match(hero, /aria-label=\{banner\.title\}/);
  });

  it("full art without link or with an unsafe one is not clickable", () => {
    assert.equal(rules.bannerArtLink({ displayMode: "FULL_ART", imageUrl: D }), null);
    assert.equal(rules.bannerArtLink({ displayMode: "FULL_ART", imageUrl: D, ctaUrl: "javascript:alert(1)" }), null);
  });

  it("a swipe over a linked art changes slide and does not open the link", () => {
    assert.match(hero, /swipedRef\.current = Math\.abs\(deltaX\) > 10 \|\| Math\.abs\(deltaY\) > 10/);
    assert.match(hero, /if \(swipedRef\.current\) \{\s*event\.preventDefault\(\);/);
    assert.match(hero, /onPointerDown=\{handleSwipeStart\}\s*onPointerUp=\{handleSwipeEnd\}/);
  });
});

// ============================================================================
// Carrossel preservado
// ============================================================================

describe("carousel behaviour preserved", () => {
  it("autoplay every 5 s, swipe, arrows and dots are still there", () => {
    assert.match(hero, /setInterval\(\(\) => setCurrent\(\(c\) => \(c \+ 1\) % count\), 5000\)/);
    assert.match(hero, /resetTimer\(deltaX < 0 \? current \+ 1 : current - 1\)/);
    assert.match(hero, /aria-label="Anterior"/);
    assert.match(hero, /aria-label="Próximo"/);
    assert.match(hero, /aria-label=\{`Slide \$\{i \+ 1\}`\}/);
    assert.match(hero, /apiFetch<HeroBanner\[\]>\("banners", \{\}\)/);
  });

  it("dots stay visible on light art without adding a gradient", () => {
    assert.match(hero, /boxShadow: isArt \? "0 0 0 1px rgba\(0,0,0,0\.25\), 0 1px 3px rgba\(0,0,0,0\.35\)" : undefined/);
  });
});

// ============================================================================
// Responsividade
// ============================================================================

describe("responsive layout", () => {
  it("device breakpoints match the hero CSS", () => {
    assert.equal(rules.BANNER_MEDIA.mobile, "(max-width: 767px)");
    assert.equal(rules.BANNER_MEDIA.tablet, "(min-width: 768px) and (max-width: 1023px)");
    assert.match(css, /@media \(max-width: 1023px\) \{\s*\.hero-banner-section,/);
    assert.match(css, /@media \(max-width: 767px\) \{\s*\.hero-banner-section,/);
  });

  it("hero height is unchanged and the same for both modes (no jump between slides)", () => {
    assert.match(css, /min-height: clamp\(440px, 36\.45vw, 700px\)/);
    assert.match(css, /aspect-ratio: 1920 \/ 700/);
    assert.match(css, /min-height: clamp\(470px, 58\.33vw, 680px\)/);
    assert.match(css, /aspect-ratio: 1200 \/ 700/);
    assert.match(css, /height: clamp\(500px, calc\(100svh - 56px\), 640px\)/);
    assert.doesNotMatch(css, /FULL_ART|data-banner-mode/, "nenhuma altura por modo");
    // as molduras da pré-visualização seguem estas alturas
    assert.deepEqual(rules.bannerFrameSize("desktop"), { width: 1440, height: 525 });
    assert.deepEqual(rules.bannerFrameSize("tablet"), { width: 834, height: 487 });
    assert.deepEqual(rules.bannerFrameSize("mobile"), { width: 390, height: 640 });
  });

  it("mobile full art 3:4 fits whole inside the mobile hero (contain, nothing cut)", () => {
    const frame = rules.bannerFrameSize("mobile");
    const art = rules.BANNER_RECOMMENDED_SIZES.mobile;
    const scale = Math.min(frame.width / art.width, frame.height / art.height);
    assert.ok(art.width * scale <= frame.width + 0.5 && art.height * scale <= frame.height + 0.5);
    assert.equal(Math.round(art.width * scale), 390, "ocupa a largura toda do telemóvel");
  });

  it("<picture> images fill the slide; inline style sets fit/position from the shared rules", () => {
    assert.match(css, /\.hero-banner-picture img \{\s*position: absolute;\s*inset: 0;\s*width: 100%;\s*height: 100%;/);
    assert.match(media, /style=\{\{ objectFit: desktop\.fit, objectPosition: desktop\.objectPosition \}\}/);
  });
});
