import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

import {
  MAX_SOURCE_PHOTO_BYTES,
  PHOTO_FALLBACK_QUALITY,
  PHOTO_FALLBACK_SIDES,
  PHOTO_MAX_SIDE,
  PHOTO_QUALITY_STEPS,
  PHOTO_TARGET_BYTES,
  PhotoCompressionError,
  compressPhoto,
  compressedPhotoName,
  fitWithin,
  pickEncoding,
  sniffImageType,
} from "../lib/image-compress.ts";
import {
  MAX_ITEM_PHOTOS,
  MAX_ORDER_ITEMS,
  MAX_ORDER_PHOTOS,
  MAX_ORDER_PHOTO_BYTES,
  MAX_PHOTO_BYTES,
  buildExternalOrderText,
  checkItemPhotos,
  photoCountsField,
  photoNumbersByItem,
  totalPhotoBytes,
} from "../lib/external-order-items.ts";

function read(relativePath) {
  return readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), "utf8").replace(/\r\n/g, "\n");
}

const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d];
const WEBP = [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50];

describe("tipo real da imagem (não confia no nome nem no tipo declarado)", () => {
  it("reconhece JPG, PNG e WebP pelos primeiros bytes", () => {
    assert.equal(sniffImageType(new Uint8Array(JPEG)), "image/jpeg");
    assert.equal(sniffImageType(new Uint8Array(PNG)), "image/png");
    assert.equal(sniffImageType(new Uint8Array(WEBP)), "image/webp");
  });

  it("recusa o que não é imagem aceite: texto, PDF, GIF, HEIC, vazio e cabeçalhos incompletos", () => {
    assert.equal(sniffImageType(new TextEncoder().encode("isto nao e uma imagem")), null);
    assert.equal(sniffImageType(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0, 0, 0, 0])), null);
    assert.equal(sniffImageType(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0])), null);
    assert.equal(sniffImageType(new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63])), null);
    assert.equal(sniffImageType(new Uint8Array([])), null);
    assert.equal(sniffImageType(new Uint8Array(PNG.slice(0, 6))), null);
    assert.equal(sniffImageType(new Uint8Array(WEBP.slice(0, 8))), null);
  });

  it("usa as mesmas assinaturas do backend (FileSignatureValidator.matchSignature)", () => {
    // RIFF sem "WEBP" (ex.: WAV/AVI) não passa.
    assert.equal(sniffImageType(new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45])), null);
  });
});

describe("redimensionamento proporcional", () => {
  it("reduz o lado maior para 1600 px e mantém a proporção", () => {
    assert.equal(PHOTO_MAX_SIDE, 1600);
    assert.deepEqual(fitWithin(4000, 3000, 1600), { width: 1600, height: 1200 });
    assert.deepEqual(fitWithin(3000, 4000, 1600), { width: 1200, height: 1600 });
    assert.deepEqual(fitWithin(3000, 3000, 1600), { width: 1600, height: 1600 });
    const panoramic = fitWithin(8000, 1000, 1600);
    assert.deepEqual(panoramic, { width: 1600, height: 200 });
  });

  it("a proporção final difere da original menos de 1%", () => {
    for (const [w, h] of [[4032, 3024], [3024, 4032], [1340, 1785], [9248, 6936], [1179, 2556]]) {
      const out = fitWithin(w, h, 1600);
      assert.ok(Math.abs(out.width / out.height - w / h) / (w / h) < 0.01, `${w}x${h}`);
      assert.ok(Math.max(out.width, out.height) <= 1600);
    }
  });

  it("nunca aumenta uma imagem pequena e nunca devolve lado 0", () => {
    assert.deepEqual(fitWithin(640, 480, 1600), { width: 640, height: 480 });
    assert.deepEqual(fitWithin(20000, 3, 1600), { width: 1600, height: 1 });
    assert.deepEqual(fitWithin(0, 0, 1600), { width: 0, height: 0 });
  });
});

describe("nome do ficheiro final", () => {
  it("passa sempre a .jpg, sem pastas, com nome de recurso quando falta", () => {
    assert.equal(compressedPhotoName("IMG_2041.JPG"), "IMG_2041.jpg");
    assert.equal(compressedPhotoName("captura de ecra.png"), "captura de ecra.jpg");
    assert.equal(compressedPhotoName("shein.produto.webp"), "shein.produto.jpg");
    assert.equal(compressedPhotoName("C:\\fotos\\a.png"), "a.jpg");
    assert.equal(compressedPhotoName("../../etc/a.jpeg"), "a.jpg");
    assert.equal(compressedPhotoName("semextensao"), "semextensao.jpg");
    assert.equal(compressedPhotoName(""), "foto.jpg");
    assert.equal(compressedPhotoName(".png"), "foto.jpg");
  });
});

describe("escada de qualidade (alvo: 256 KB por foto)", () => {
  const recorder = (sizeFor) => {
    const calls = [];
    const encode = async (maxSide, quality) => {
      calls.push([maxSide, quality]);
      return { size: sizeFor(maxSide, quality) };
    };
    return { calls, encode };
  };

  it("começa entre 0,78 e 0,85 e nunca desce abaixo de 0,58", () => {
    assert.ok(PHOTO_QUALITY_STEPS[0] >= 0.78 && PHOTO_QUALITY_STEPS[0] <= 0.85);
    assert.ok(Math.min(...PHOTO_QUALITY_STEPS, PHOTO_FALLBACK_QUALITY) >= 0.58);
    assert.deepEqual([...PHOTO_QUALITY_STEPS], [...PHOTO_QUALITY_STEPS].sort((a, b) => b - a));
    assert.equal(PHOTO_TARGET_BYTES, 256 * 1024);
    // 15 fotos no alvo cabem no tamanho total que o pedido aceita.
    assert.ok(PHOTO_TARGET_BYTES * MAX_ORDER_PHOTOS <= MAX_ORDER_PHOTO_BYTES);
  });

  it("foto normal: fica com a primeira qualidade e não gasta mais tentativas", async () => {
    const { calls, encode } = recorder(() => 200_000);
    const picked = await pickEncoding(encode);
    assert.deepEqual(calls, [[1600, PHOTO_QUALITY_STEPS[0]]]);
    assert.equal(picked.quality, PHOTO_QUALITY_STEPS[0]);
    assert.equal(picked.maxSide, 1600);
  });

  it("foto pesada: desce a qualidade até caber no alvo", async () => {
    const { calls, encode } = recorder((side, quality) => Math.round(quality * 380_000));
    const picked = await pickEncoding(encode);
    assert.equal(picked.quality, 0.66);
    assert.ok(picked.result.size <= PHOTO_TARGET_BYTES);
    assert.deepEqual(calls.map((call) => call[1]), [0.82, 0.74, 0.66]);
  });

  it("foto difícil: se a 1280 px já couber, não reduz mais", async () => {
    const { calls, encode } = recorder((side) => (side === 1600 ? 400_000 : side === 1280 ? 250_000 : 1));
    const picked = await pickEncoding(encode);
    assert.deepEqual(calls.at(-1), [1280, PHOTO_FALLBACK_QUALITY]);
    assert.equal(picked.maxSide, 1280);
  });

  it("foto impossível: tenta 1280 e 1024 px e devolve a mais pequena, sem falhar", async () => {
    assert.deepEqual([...PHOTO_FALLBACK_SIDES], [1280, 1024]);
    const { calls, encode } = recorder((side) => (side === 1024 ? 900_000 : side === 1280 ? 1_400_000 : 2_000_000));
    const picked = await pickEncoding(encode);
    assert.equal(calls.length, PHOTO_QUALITY_STEPS.length + PHOTO_FALLBACK_SIDES.length);
    assert.deepEqual(calls.at(-1), [1024, PHOTO_FALLBACK_QUALITY]);
    assert.equal(picked.maxSide, 1024);
    assert.equal(picked.result.size, 900_000);
    // Mesmo no pior caso fica muito abaixo do limite de 10 MB do backend.
    assert.ok(picked.result.size < MAX_PHOTO_BYTES);
  });

  it("erro do codificador é propagado (não devolve uma foto vazia)", async () => {
    await assert.rejects(
      pickEncoding(async () => { throw new PhotoCompressionError("encode"); }),
      (error) => error instanceof PhotoCompressionError && error.reason === "encode",
    );
  });
});

describe("compressPhoto recusa cedo o que não pode processar (sem tocar no canvas)", () => {
  it("ficheiro que não é imagem → format", async () => {
    const file = new File(["isto nao e uma imagem"], "falso.jpg", { type: "image/jpeg" });
    await assert.rejects(compressPhoto(file), (error) => error instanceof PhotoCompressionError && error.reason === "format");
  });

  it("ficheiro vazio → format", async () => {
    await assert.rejects(compressPhoto(new File([], "vazio.png", { type: "image/png" })), (error) => error.reason === "format");
  });

  it("origem acima do limite de memória → too-large", async () => {
    const huge = { size: MAX_SOURCE_PHOTO_BYTES + 1, name: "enorme.jpg", type: "image/jpeg", slice: () => { throw new Error("não deve ler"); } };
    await assert.rejects(compressPhoto(huge), (error) => error instanceof PhotoCompressionError && error.reason === "too-large");
  });

  it("aceita origens acima de 10 MB (a foto final é que tem de caber)", () => {
    assert.ok(MAX_SOURCE_PHOTO_BYTES > MAX_PHOTO_BYTES);
  });
});

describe("a foto preparada cumpre os limites do backend", () => {
  const prepared = (name = "foto.jpg", size = 300_000) => ({ name, size, type: "image/jpeg" });

  it("JPEG com nome .jpg passa na verificação final", () => {
    assert.deepEqual(checkItemPhotos([], [prepared(compressedPhotoName("IMG_1.PNG"))], 0), { ok: true });
  });

  it("três fotos no mesmo pedido, numeradas pela ordem dos produtos", () => {
    const items = [{ photos: [prepared("a.jpg"), prepared("b.jpg")] }, { photos: [] }, { photos: [prepared("c.jpg")] }];
    assert.deepEqual(photoNumbersByItem(items), [[1, 2], [], [3]]);
    assert.deepEqual(checkItemPhotos(items[0].photos, [], 1), { ok: true });
  });
});

describe("3 fotos por produto (fase 2)", () => {
  const photo = (size = 250_000) => ({ name: "foto.jpg", size, type: "image/jpeg" });
  const product = (count, size) => ({ photos: Array.from({ length: count }, () => photo(size)) });
  const others = (items) => [items.reduce((sum, item) => sum + item.photos.length, 0), totalPhotoBytes(items)];

  it("limites: 3 por produto, 15 por pedido, 10 produtos, 4 MB de fotos", () => {
    assert.equal(MAX_ITEM_PHOTOS, 3);
    assert.equal(MAX_ORDER_PHOTOS, 15);
    assert.equal(MAX_ORDER_ITEMS, 10);
    assert.equal(MAX_ORDER_PHOTO_BYTES, 4_000_000);
  });

  it("1 produto com 3 fotos", () => {
    assert.deepEqual(checkItemPhotos([], product(3).photos, 0, 0), { ok: true });
    assert.equal(photoCountsField([product(3)]), "3");
  });

  it("2 produtos com 3 fotos cada", () => {
    const first = [product(3)];
    assert.deepEqual(checkItemPhotos([], product(3).photos, ...others(first)), { ok: true });
    assert.equal(photoCountsField([product(3), product(3)]), "3,3");
    assert.deepEqual(photoNumbersByItem([product(3), product(3)]), [[1, 2, 3], [4, 5, 6]]);
  });

  it("5 produtos com 3 fotos cada (15 fotos no alvo de tamanho)", () => {
    const four = [product(3), product(3), product(3), product(3)];
    assert.deepEqual(checkItemPhotos([], product(3).photos, ...others(four)), { ok: true });
    const five = [...four, product(3)];
    assert.equal(photoCountsField(five), "3,3,3,3,3");
    assert.deepEqual(photoNumbersByItem(five).at(-1), [13, 14, 15]);
    assert.ok(totalPhotoBytes(five) <= MAX_ORDER_PHOTO_BYTES);
  });

  it("um produto com 4 fotos é recusado, de uma vez ou uma a uma", () => {
    assert.deepEqual(checkItemPhotos([], product(4).photos, 0, 0), { ok: false, reason: "count" });
    assert.deepEqual(checkItemPhotos(product(3).photos, [photo()], 0, 0), { ok: false, reason: "count" });
    // As fotos dos outros produtos não contam para o limite deste produto.
    assert.deepEqual(checkItemPhotos(product(2).photos, [photo()], 9, 9 * 250_000), { ok: true });
  });

  it("a 16.ª foto do pedido é recusada, mesmo num produto com espaço", () => {
    const five = [product(3), product(3), product(3), product(3), product(3)];
    assert.deepEqual(checkItemPhotos([], [photo()], ...others(five)), { ok: false, reason: "order-count" });
  });

  it("o tamanho total das fotos do pedido tem tecto", () => {
    const heavy = [product(3, 600_000), product(3, 600_000)]; // 3,6 MB já usados
    assert.deepEqual(checkItemPhotos([], [photo(300_000)], ...others(heavy)), { ok: true });
    assert.deepEqual(checkItemPhotos([], [photo(500_000)], ...others(heavy)), { ok: false, reason: "order-size" });
    assert.deepEqual(checkItemPhotos([photo(300_000)], [photo(300_000)], ...others(heavy)), { ok: false, reason: "order-size" });
  });

  it("remover um produto não passa as fotos dele para outro produto", () => {
    const file = (name) => ({ name, size: 200_000, type: "image/jpeg" });
    const item = (id, photos) => ({ id, link: `https://www.shein.com/${id}.html`, quantity: 1, description: "", store: "SHEIN", photos });
    const a = item("a", [file("a1.jpg"), file("a2.jpg")]);
    const b = item("b", [file("b1.jpg"), file("b2.jpg"), file("b3.jpg")]);
    const c = item("c", [file("c1.jpg")]);

    // O formulário remove o produto inteiro (com as fotos dele): é o que removeItem faz à lista.
    const remaining = [a, b, c].filter((current) => current.id !== "b");

    assert.equal(photoCountsField(remaining), "2,1");
    assert.deepEqual(photoNumbersByItem(remaining), [[1, 2], [3]]);
    // Ficheiros que seguem em "screenshots", pela ordem: só os de A e depois o de C.
    assert.deepEqual(remaining.flatMap((current) => current.photos).map((photo) => photo.name), ["a1.jpg", "a2.jpg", "c1.jpg"]);
    const text = buildExternalOrderText(remaining, (store) => store);
    const blocks = text.originalRawMessage.split("\n\n");
    assert.match(blocks[1], /a\.html[\s\S]*Fotos 1, 2 \(anexadas ao pedido\)/);
    assert.match(blocks[2], /c\.html[\s\S]*Foto 3 \(anexadas ao pedido\)/);
    assert.doesNotMatch(text.originalRawMessage, /b\.html/);
    // As fotos de C continuam a ser as de C (mesmos objectos), não as que eram de B.
    assert.equal(remaining[1].photos[0].name, "c1.jpg");
  });

  it("os campos de texto do pedido somados às fotos ficam abaixo de 4,5 MB", () => {
    // Pior caso dos campos de texto (limites das colunas, enviados em duplicado, 3 bytes por carácter)
    // mais os cabeçalhos multipart de ~45 partes.
    const worstTextBytes = (4000 * 2 + 2000 * 2 + 4000 + 1000 * 3 + 500 + 500) * 3;
    const multipartOverhead = 45 * 220;
    assert.ok(MAX_ORDER_PHOTO_BYTES + worstTextBytes + multipartOverhead < 4_500_000);
  });

  it("photoCounts segue a ordem dos produtos, com zeros nos produtos sem fotos", () => {
    assert.equal(photoCountsField([product(3), product(0), product(2), { photos: undefined }]), "3,0,2,0");
    assert.equal(photoCountsField([]), "");
  });

  it("o resumo que o admin lê diz que fotos pertencem a cada produto", () => {
    const item = (id, link, photos) => ({ id, link, quantity: 1, description: "", store: "SHEIN", photos });
    const text = buildExternalOrderText([
      item("a", "https://www.shein.com/p-1.html", product(3).photos),
      item("b", "https://www.shein.com/p-2.html", []),
      item("c", "https://www.shein.com/p-3.html", product(3).photos),
    ], (store) => store);
    const blocks = text.originalRawMessage.split("\n\n");
    assert.match(blocks[1], /^Produto 1 [\s\S]*Fotos 1, 2, 3 \(anexadas ao pedido\)/);
    assert.doesNotMatch(blocks[2], /Foto/);
    assert.match(blocks[3], /^Produto 3 [\s\S]*Fotos 4, 5, 6 \(anexadas ao pedido\)/);
    assert.equal(text.overLimit, null);
  });

  it("10 produtos com 15 fotos continuam a caber nos campos de texto do pedido", () => {
    const items = Array.from({ length: 10 }, (_, index) => ({
      id: String(index), link: `https://www.shein.com/produto-${index}.html`, quantity: 1, description: "", store: "SHEIN",
      photos: index < 5 ? product(3).photos : [],
    }));
    assert.equal(buildExternalOrderText(items, (store) => store).overLimit, null);
  });
});

describe("formulário do pedido por link", () => {
  const page = read("../app/(client)/orders/external/new/page.tsx");
  const builder = read("../components/external-order-items-builder.tsx");

  it("cada foto segue uma só vez, no campo screenshots, pela ordem dos produtos", () => {
    assert.match(page, /const photos = items\.flatMap\(\(item\) => item\.photos\);\s*photos\.forEach\(\(file\) => \{\s*body\.append\("screenshots", file, file\.name\);/);
    assert.equal(page.split('body.append("screenshots"').length, 2);
    assert.doesNotMatch(page, /append\("screenshot",/);
  });

  it("envia photoCounts só quando há fotos (pedido sem fotos fica igual ao de sempre)", () => {
    assert.match(page, /if \(photos\.length > 0\) \{[\s\S]{0,400}body\.append\("photoCounts", photoCountsField\(items\)\);\s*\}/);
    assert.equal(page.split('"photoCounts"').length, 2);
  });

  it("o formulário mostra o limite por produto", () => {
    assert.match(builder, /\{draft\.photos\.length\}\/\{MAX_ITEM_PHOTOS\} neste produto/);
    assert.match(builder, /Até \$\{MAX_ITEM_PHOTOS\} fotos por produto\./);
    assert.match(builder, /Cada produto aceita até \$\{MAX_ITEM_PHOTOS\} fotos\./);
  });

  it("pedido sem fotos não leva nenhum campo de ficheiro", () => {
    // O único append de ficheiros está dentro do forEach das fotos: sem fotos, não corre.
    assert.doesNotMatch(page, /append\("(?:files?|image|attachment)"/);
  });

  it("o envio é igual com e sem sessão: o token só acrescenta a autenticação", () => {
    assert.match(page, /apiFetch<SubmissionResponse>\("orders\/external", \{\s*method: "POST",\s*body,\s*\.\.\.\(token \? \{ token \} : \{\}\),/);
  });

  it("não envia nem adiciona o produto enquanto as fotos estão a ser preparadas", () => {
    assert.match(page, /if \(orderItems\.processingPhotos > 0\) \{\s*setFeedback\(/);
    assert.match(page, /disabled=\{isSubmitting \|\| orderItems\.processingPhotos > 0\}/);
    assert.match(builder, /if \(processingRef\.current\) \{\s*return fail\(/);
    assert.match(builder, /disabled=\{disabled \|\| atLimit \|\| preparingPhotos\}/);
  });

  it("comprime antes de pôr a foto na lista e mostra o indicador", () => {
    assert.match(builder, /const compressed = await compressPhoto\(file\);/);
    assert.match(builder, /role="status"[\s\S]{0,900}A preparar a foto…/);
  });

  it("uma foto que falha não apaga as que já estavam nem as que correram bem", () => {
    assert.match(builder, /if \(ready\.length\) \{\s*setDraftState\(\(current\) => \(\{ \.\.\.current, photos: \[\.\.\.current\.photos, \.\.\.ready\] \}\)\);/);
    assert.match(builder, /fotos não foram adicionadas\./);
    for (const reason of ["format", "too-large", "decode", "encode"]) {
      assert.match(builder, new RegExp(`(?:"${reason}"|\\b${reason}): "`), `mensagem para ${reason}`);
    }
  });

  it("fotos preparadas depois de o formulário mudar de produto são descartadas", () => {
    assert.match(builder, /if \(draftSessionRef\.current !== session\) return;/);
  });

  it("liberta o URL de pré-visualização ao remover a foto, o produto ou ao limpar o pedido", () => {
    assert.match(builder, /URL\.revokeObjectURL\(url\);\s*photoUrlCache\.delete\(file\);/);
    assert.match(builder, /if \(removed\) releasePhotoUrls\(\[removed\]\);/);
    assert.match(builder, /releasePhotoUrls\(removed\.photos\);/);
    assert.match(builder, /releasePhotoUrls\(\[\.\.\.items\.flatMap\(\(item\) => item\.photos\), \.\.\.draft\.photos\]\);/);
  });
});

describe("compatibilidade com o backend actual (só leitura do código do backend)", () => {
  let controller = null;
  try {
    controller = read("../../Xdigital/src/main/java/xdigital/shopee/Controller/OrderController.java");
  } catch {
    controller = null;
  }

  it("o backend lê a lista screenshots antes do campo antigo screenshot", { skip: controller ? false : "backend não está ao lado deste repositório" }, () => {
    assert.match(controller, /@RequestPart\(value = "screenshots", required = false\) List<MultipartFile> screenshots/);
    assert.match(controller, /List<MultipartFile> files = nonEmptyFiles\(directFiles\);\s*if \(!files\.isEmpty\(\)\) \{\s*return files;\s*\}\s*if \(directFile != null/);
  });

  it("os limites do Client são iguais ou mais apertados do que os do backend", { skip: controller ? false : "backend não está ao lado deste repositório" }, () => {
    const rules = read("../../Xdigital/src/main/java/xdigital/shopee/Service/ExternalOrderPhotoRules.java");
    const number = (name) => Number(rules.match(new RegExp(`${name} = (\\d+)`))[1]);
    assert.equal(number("MAX_PHOTOS_PER_PRODUCT"), MAX_ITEM_PHOTOS);
    assert.equal(number("MAX_PHOTOS_PER_ORDER"), MAX_ORDER_PHOTOS);
    assert.equal(number("MAX_PRODUCTS"), MAX_ORDER_ITEMS);
    assert.match(rules, /MAX_TOTAL_PHOTO_BYTES = 8L \* 1024 \* 1024;/);
    assert.ok(MAX_ORDER_PHOTO_BYTES < 8 * 1024 * 1024);
    assert.match(controller, /\.photoCounts\(request\.getPhotoCounts\(\)\)/);
  });
});
