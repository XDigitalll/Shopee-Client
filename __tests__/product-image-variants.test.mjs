import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

import { cardImageUrl, detailImageUrl, miniatureFor, smallImageUrl } from "../lib/product-image.ts";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const fresh = {
  originalUrl: "https://cdn/u/w1600.webp",
  thumbnailUrl: "https://cdn/u/w480.webp",
  smallUrl: "https://cdn/u/w160.webp",
};
const oldStore = { originalUrl: "https://cdn/p/a.jpg", thumbnailUrl: "https://cdn/p/thumb-a.jpg", smallUrl: null };
const oldCatalog = { originalUrl: "https://cdn/c/a.png", thumbnailUrl: "https://cdn/c/a.png" };

describe("Fase B — variantes das fotografias no site", () => {
  test("fotografia nova: 160 nas miniaturas, 480 nos cartões, 1600 no detalhe", () => {
    assert.equal(smallImageUrl(fresh), "https://cdn/u/w160.webp");
    assert.equal(cardImageUrl(fresh), "https://cdn/u/w480.webp");
    assert.equal(detailImageUrl(fresh), "https://cdn/u/w1600.webp");
  });

  test("fotografias antigas usam exactamente os URLs de antes (sem imagens partidas)", () => {
    assert.equal(smallImageUrl(oldStore), "https://cdn/p/thumb-a.jpg");
    assert.equal(cardImageUrl(oldStore), "https://cdn/p/thumb-a.jpg");
    assert.equal(detailImageUrl(oldStore), "https://cdn/p/a.jpg");
    assert.equal(smallImageUrl(oldCatalog), "https://cdn/c/a.png");
    assert.equal(detailImageUrl(oldCatalog), "https://cdn/c/a.png");
    assert.equal(smallImageUrl({ originalUrl: "https://cdn/x.jpg" }), "https://cdn/x.jpg");
    assert.equal(smallImageUrl(null), "");
  });

  test("miniatura da galeria do detalhe: a variante da mesma fotografia, ou a própria", () => {
    const gallery = [oldStore, fresh];
    assert.equal(miniatureFor(gallery, "https://cdn/u/w1600.webp"), "https://cdn/u/w160.webp");
    assert.equal(miniatureFor(gallery, "https://cdn/p/a.jpg"), "https://cdn/p/thumb-a.jpg");
    assert.equal(miniatureFor(gallery, "https://cdn/legacy-solta.jpg"), "https://cdn/legacy-solta.jpg");
    assert.equal(miniatureFor(undefined, "https://cdn/x.jpg"), "https://cdn/x.jpg");
  });

  test("a página do produto usa a miniatura com recurso à fotografia grande", () => {
    const page = read("app/(client)/store/[id]/page.tsx");
    assert.match(page, /src=\{miniatureFor\(product\.gallery, img\)\}/);
    assert.match(page, /onError=\{\(event\) => \{[\s\S]*?event\.currentTarget\.src = img;/);
    assert.match(page, /smallUrl: image\.smallUrl, width: image\.width, height: image\.height/);
  });

  test("o cartão da promoção não usa o optimizador do Next sem remotePatterns", () => {
    const page = read("app/(client)/catalogo/promocoes/[slug]/page.tsx");
    assert.match(page, /<ProductPhoto src=\{option\.imageUrl \|\| cardImageUrl\(product\.images\[0\]\)\}/);
    assert.match(read("components/products/product-photo.tsx"), /<Image \{\.\.\.props\} loader=\{passthroughImageLoader\} unoptimized/);
    assert.doesNotMatch(page, /product\.images\[0\]\?\.originalUrl/);
  });

  test("se a fotografia falhar aparece a imagem alternativa em todos os ecrãs de produto", () => {
    const photo = read("components/products/product-photo.tsx");
    assert.match(photo, /if \(!src \|\| failedSrc === src\)/);
    assert.match(photo, /setFailedSrc\(src\)/);
    for (const path of ["components/products/shared-product-card.tsx", "app/(client)/store/[id]/page.tsx", "app/(client)/cart/page.tsx", "app/(client)/catalogo/promocoes/[slug]/page.tsx"]) {
      assert.match(read(path), /<ProductPhoto\s/, path);
      assert.doesNotMatch(read(path), /placeholder\.png/, path);
    }
  });
});
