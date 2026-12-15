/**
 * Carregamento das imagens do carrossel de banners da página inicial (só a loja).
 *
 * - Cada slide usa <picture>: o browser descarrega SÓ a imagem do dispositivo (mobile/tablet/desktop).
 * - Só os slides actual, anterior e seguinte têm imagem montada: o actual para mostrar, o anterior para a
 *   transição de saída (700 ms) e o seguinte para entrar já carregado. Com 7 banners, um telemóvel descarrega
 *   3 imagens Mobile em vez de 7 imagens Desktop. Ao voltar a um slide, a imagem vem da cache HTTP.
 * Sem imports, para correr directamente em Node nos testes.
 */

/** Índices dos slides cuja imagem deve estar montada. */
export function heroSlidesToRender(current: number, count: number): Set<number> {
  if (count <= 0) return new Set();
  const index = ((current % count) + count) % count;
  return new Set([index, (index + 1) % count, (index - 1 + count) % count]);
}

/** URL segura dentro de srcset (espaços e vírgulas separam candidatos). */
export function bannerSrcSetUrl(url: string): string {
  return url.trim().replace(/ /g, "%20").replace(/,/g, "%2C");
}

/** Prioridade de rede: o primeiro slide é o LCP da página; os restantes não competem com ele. */
export function heroSlideFetchPriority(index: number, current: number): "high" | "low" | "auto" {
  if (index === 0) return "high";
  return index === current ? "auto" : "low";
}
