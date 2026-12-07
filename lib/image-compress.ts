// Preparação das fotos do pedido por link, no browser, antes do envio.
//
// Porquê: as fotos seguem todas num único pedido que passa pelo proxy do Client e depois pelo backend,
// que as envia para o armazenamento com um tempo limite curto. Uma foto de câmara (3–8 MB) não cabe
// nesse percurso. Aqui cada foto é reduzida e regravada como JPEG verdadeiro, o que também resolve os
// ficheiros ".jpg" que por dentro são WebP/PNG (o backend recusa quando o tipo declarado não bate certo).
//
// Regravar a imagem remove os metadados (incluindo a localização GPS) e aplica a orientação EXIF.
//
// A lógica de decisão (assinatura, dimensões, escada de qualidade) não usa APIs do browser, para poder
// ser testada com `node --test`. Só `compressPhoto` precisa de canvas.

/** Lado maior da foto final, em píxeis. */
export const PHOTO_MAX_SIDE = 1600;
/** Últimos recursos, quando a foto não fica abaixo do alvo a 1600 px: lados mais pequenos, pela ordem. */
export const PHOTO_FALLBACK_SIDES = [1280, 1024] as const;
/**
 * Tamanho que procuramos não ultrapassar por foto. Com 3 fotos por produto um pedido pode levar 15 fotos
 * e todas seguem no mesmo envio (ver MAX_ORDER_PHOTO_BYTES em external-order-items.ts): 256 KB × 15 cabe.
 */
export const PHOTO_TARGET_BYTES = 256 * 1024;
/** Qualidade JPEG: começa em 0,82 e desce até 0,58 (abaixo disto o produto deixa de se ver bem). */
export const PHOTO_QUALITY_STEPS = [0.82, 0.74, 0.66, 0.58] as const;
export const PHOTO_FALLBACK_QUALITY = 0.7;
/** Ficheiro de origem máximo: acima disto o telemóvel pode ficar sem memória ao abrir a imagem. */
export const MAX_SOURCE_PHOTO_BYTES = 40 * 1024 * 1024;

export type SniffedImageType = "image/jpeg" | "image/png" | "image/webp";
export type PhotoCompressionReason = "format" | "too-large" | "decode" | "encode";

export class PhotoCompressionError extends Error {
  reason: PhotoCompressionReason;

  constructor(reason: PhotoCompressionReason) {
    super(`photo-compression:${reason}`);
    this.name = "PhotoCompressionError";
    this.reason = reason;
  }
}

/** Tipo real da imagem pelos primeiros bytes (as mesmas assinaturas do backend), ou null. */
export function sniffImageType(bytes: Uint8Array): SniffedImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "image/png";
  if (bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
  return null;
}

/** Dimensões finais: mesma proporção, lado maior ≤ maxSide, nunca aumenta a imagem. */
export function fitWithin(width: number, height: number, maxSide: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (!(longest > 0) || !Number.isFinite(longest)) return { width: 0, height: 0 };
  const scale = Math.min(1, maxSide / longest);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Nome do ficheiro final: mantém o nome original (sem pastas) e passa a terminar em .jpg. */
export function compressedPhotoName(originalName: string): string {
  const base = String(originalName || "").split(/[\\/]/).pop() || "";
  const withoutExtension = base.replace(/\.[^.]*$/, "").trim();
  return `${withoutExtension || "foto"}.jpg`;
}

export type EncodedPhoto<T> = { result: T; maxSide: number; quality: number };

/**
 * Escolhe a codificação: desce a qualidade a 1600 px até ficar abaixo do alvo; se nem a 0,58 couber,
 * tenta 1280 px e depois 1024 px a 0,7, e fica com o resultado mais pequeno.
 * Devolve sempre uma foto (nunca desiste por tamanho).
 */
export async function pickEncoding<T extends { size: number }>(
  encode: (maxSide: number, quality: number) => Promise<T>,
): Promise<EncodedPhoto<T>> {
  let best: EncodedPhoto<T> | null = null;
  for (const quality of PHOTO_QUALITY_STEPS) {
    const result = await encode(PHOTO_MAX_SIDE, quality);
    best = { result, maxSide: PHOTO_MAX_SIDE, quality };
    if (result.size <= PHOTO_TARGET_BYTES) return best;
  }
  for (const maxSide of PHOTO_FALLBACK_SIDES) {
    const result = await encode(maxSide, PHOTO_FALLBACK_QUALITY);
    if (!best || result.size < best.result.size) {
      best = { result, maxSide, quality: PHOTO_FALLBACK_QUALITY };
    }
    if (result.size <= PHOTO_TARGET_BYTES) break;
  }
  return best as EncodedPhoto<T>;
}

type DecodedImage = { source: CanvasImageSource; width: number; height: number; release: () => void };

async function decodeImage(file: Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      // "from-image" aplica a orientação EXIF (fotos tiradas com o telemóvel na vertical).
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    } catch {
      // Browser sem esta opção, ou imagem que este descodificador não abre: tenta pelo elemento <img>.
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new PhotoCompressionError("decode"));
      image.src = url;
    });
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      release: () => {
        URL.revokeObjectURL(url);
        image.src = "";
      },
    };
  } catch {
    URL.revokeObjectURL(url);
    throw new PhotoCompressionError("decode");
  }
}

/**
 * Reduz e regrava uma foto como JPEG. Só corre no browser.
 * Lança PhotoCompressionError quando o ficheiro não é uma imagem aceite ou não pode ser processado.
 */
export async function compressPhoto(file: File): Promise<File> {
  if (file.size > MAX_SOURCE_PHOTO_BYTES) throw new PhotoCompressionError("too-large");

  let head: Uint8Array;
  try {
    head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  } catch {
    throw new PhotoCompressionError("decode");
  }
  if (!sniffImageType(head)) throw new PhotoCompressionError("format");

  const decoded = await decodeImage(file);
  const canvases = new Map<number, HTMLCanvasElement>();
  try {
    if (!(decoded.width > 0) || !(decoded.height > 0)) throw new PhotoCompressionError("decode");

    const canvasFor = (maxSide: number) => {
      const cached = canvases.get(maxSide);
      if (cached) return cached;
      const size = fitWithin(decoded.width, decoded.height, maxSide);
      const canvas = document.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;
      const context = canvas.getContext("2d");
      if (!context) throw new PhotoCompressionError("encode");
      // JPEG não tem transparência: fundo branco para PNG/WebP com zonas transparentes.
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, size.width, size.height);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(decoded.source, 0, 0, size.width, size.height);
      canvases.set(maxSide, canvas);
      return canvas;
    };

    const encode = (maxSide: number, quality: number) => new Promise<Blob>((resolve, reject) => {
      let canvas: HTMLCanvasElement;
      try {
        canvas = canvasFor(maxSide);
      } catch (error) {
        reject(error instanceof PhotoCompressionError ? error : new PhotoCompressionError("encode"));
        return;
      }
      canvas.toBlob((blob) => {
        if (!blob || blob.size === 0 || blob.type !== "image/jpeg") reject(new PhotoCompressionError("encode"));
        else resolve(blob);
      }, "image/jpeg", quality);
    });

    const picked = await pickEncoding(encode);
    return new File([picked.result], compressedPhotoName(file.name), { type: "image/jpeg", lastModified: Date.now() });
  } catch (error) {
    throw error instanceof PhotoCompressionError ? error : new PhotoCompressionError("encode");
  } finally {
    decoded.release();
    // Liberta já a memória dos canvas (num telemóvel são dezenas de MB por foto).
    canvases.forEach((canvas) => {
      canvas.width = 0;
      canvas.height = 0;
    });
  }
}
