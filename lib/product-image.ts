/**
 * Fase B — escolha da variante de uma fotografia de produto (sem imports de valor: testável em Node).
 *
 * Fotografias novas: originalUrl = 1600 px (detalhe), thumbnailUrl = 480 px (cartões), smallUrl = 160 px (miniaturas).
 * Fotografias antigas: só originalUrl / thumbnailUrl (smallUrl vem vazio) — usa-se o que existir, como antes.
 */
export type ProductImageVariants = {
  originalUrl?: string | null;
  thumbnailUrl?: string | null;
  smallUrl?: string | null;
};

/** Miniaturas (≈ 56–80 px): 160 px → 480 px → original. */
export function smallImageUrl(image: ProductImageVariants | null | undefined): string {
  return image?.smallUrl || image?.thumbnailUrl || image?.originalUrl || "";
}

/** Cartões (≈ 160–240 px): 480 px → original. */
export function cardImageUrl(image: ProductImageVariants | null | undefined): string {
  return image?.thumbnailUrl || image?.originalUrl || "";
}

/** Página do produto / ampliação: 1600 px nas novas, o ficheiro de sempre nas antigas. */
export function detailImageUrl(image: ProductImageVariants | null | undefined): string {
  return image?.originalUrl || image?.thumbnailUrl || "";
}

/**
 * Para cada URL de detalhe da galeria, o URL da miniatura correspondente.
 * Se a fotografia não estiver na galeria (ex.: imagem legacy solta), a miniatura é o próprio URL.
 */
export function miniatureFor(gallery: ProductImageVariants[] | null | undefined, detailUrl: string): string {
  const match = (gallery || []).find((image) => detailImageUrl(image) === detailUrl);
  return match ? smallImageUrl(match) || detailUrl : detailUrl;
}
