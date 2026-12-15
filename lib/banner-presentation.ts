/**
 * Apresentação dos banners da página inicial: regras PARTILHADAS entre o painel (pré-visualização) e a loja.
 *
 * Este ficheiro existe em dois repositórios com conteúdo IDÊNTICO:
 *   shopee-admin/lib/admin/banner-presentation.ts   (pré-visualização no painel)
 *   shopee-client/lib/banner-presentation.ts        (hero da loja)
 * Um teste compara as duas cópias: alterar um sem o outro faz a pré-visualização divergir da loja.
 * Sem imports e só com sintaxe TypeScript "apagável", para correr directamente em Node nos testes.
 *
 * Fallback de imagens (documentado):
 *   Desktop: desktop → tablet → mobile
 *   Tablet:  tablet  → desktop → mobile
 *   Mobile:  mobile  → tablet  → desktop
 * Ajuste (imageFit = AUTO):
 *   CONTENT  → cover (fotografia de fundo; os textos são HTML) com o ponto de foco escolhido.
 *   FULL_ART → contain (a arte nunca é cortada; margens preenchidas pela própria arte desfocada).
 *              Desktop/Tablet com a imagem na proporção recomendada: sem margens nos ecrãs típicos.
 * Altura do hero: igual nos dois modos (ver bannerFrameSize).
 * COVER / CONTAIN escolhidos pelo administrador aplicam-se a todos os dispositivos.
 */

export type BannerDevice = "desktop" | "tablet" | "mobile";
export type BannerDisplayMode = "CONTENT" | "FULL_ART";
export type BannerImageFit = "AUTO" | "COVER" | "CONTAIN";
export type BannerImagePosition = "CENTER" | "TOP" | "BOTTOM" | "LEFT" | "RIGHT";

export type BannerPresentationInput = {
  displayMode?: string | null;
  imageUrl?: string | null;
  tabletImageUrl?: string | null;
  mobileImageUrl?: string | null;
  imageFit?: string | null;
  imagePosition?: string | null;
  ctaText?: string | null;
  ctaUrl?: string | null;
};

export type ResolvedBannerImage = {
  url: string;
  /** Dispositivo a que a imagem pertence (pode ser outro, por fallback). */
  source: BannerDevice;
  isOwnImage: boolean;
  fit: "cover" | "contain";
  /** Valor CSS de object-position. */
  objectPosition: string;
  /** true quando há margens possíveis: desenhar a própria imagem desfocada por trás. */
  showBackdrop: boolean;
};

export type BannerHeroAction = {
  label: string;
  mobileLabel: string;
  /** Link do banner; null = acção por omissão da loja (deslocar até à secção). */
  href: string | null;
  isCustom: boolean;
};

export const BANNER_DEVICES: readonly BannerDevice[] = ["desktop", "tablet", "mobile"];

export const BANNER_DEVICE_LABELS: Record<BannerDevice, string> = {
  desktop: "Desktop",
  tablet: "Tablet",
  mobile: "Mobile",
};

/** Tamanho recomendado de cada imagem (px). */
export const BANNER_RECOMMENDED_SIZES: Record<BannerDevice, { width: number; height: number }> = {
  desktop: { width: 1920, height: 700 },
  tablet: { width: 1200, height: 700 },
  mobile: { width: 900, height: 1200 },
};

/** Larguras de ecrã de cada dispositivo (iguais aos media queries do hero na loja). */
export const BANNER_BREAKPOINTS = {
  mobileMax: 767,
  tabletMax: 1023,
} as const;

/** Media queries para <picture><source media>. Desktop é o <img> por omissão. */
export const BANNER_MEDIA: Record<Exclude<BannerDevice, "desktop">, string> = {
  mobile: `(max-width: ${BANNER_BREAKPOINTS.mobileMax}px)`,
  tablet: `(min-width: ${BANNER_BREAKPOINTS.mobileMax + 1}px) and (max-width: ${BANNER_BREAKPOINTS.tabletMax}px)`,
};

const FALLBACK_ORDER: Record<BannerDevice, readonly BannerDevice[]> = {
  desktop: ["desktop", "tablet", "mobile"],
  tablet: ["tablet", "desktop", "mobile"],
  mobile: ["mobile", "tablet", "desktop"],
};

/** Diferença relativa de proporção a partir da qual se avisa o administrador. */
export const BANNER_RATIO_TOLERANCE = 0.12;

/**
 * Ecrã representativo de cada dispositivo, usado na pré-visualização do painel.
 *
 * Altura ESTÁVEL (decisão E3): o hero é uma só secção para todos os slides, por isso tem a mesma altura em
 * CONTENT e FULL_ART — as alturas que a loja sempre usou — e a página não salta ao trocar de slide.
 * A arte completa é mostrada inteira dentro dessa área (contain); onde a proporção não coincide
 * (ex.: Mobile 3:4 numa área 390 × 640) a margem é preenchida pela própria arte desfocada.
 * Alturas (CSS .hero-banner-section na loja):
 *   desktop/tablet: max(largura × proporção recomendada, min-height clamp)
 *   mobile:         clamp(500px, 100svh − 56px, 640px)
 */
export const BANNER_PREVIEW_VIEWPORTS: Record<BannerDevice, { width: number; height: number }> = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 834, height: 1112 },
  mobile: { width: 390, height: 844 },
};

const clamp = (min: number, value: number, max: number) => Math.min(max, Math.max(min, value));

export function bannerFrameSize(device: BannerDevice): { width: number; height: number } {
  const viewport = BANNER_PREVIEW_VIEWPORTS[device];
  const recommended = BANNER_RECOMMENDED_SIZES[device];
  const ratioHeight = (viewport.width * recommended.height) / recommended.width;
  if (device === "mobile") {
    const headerHeight = 56;
    return { width: viewport.width, height: Math.round(clamp(500, viewport.height - headerHeight, 640)) };
  }
  const minHeight = device === "desktop"
    ? clamp(440, viewport.width * 0.3645, 700)
    : clamp(470, viewport.width * 0.5833, 680);
  return { width: viewport.width, height: Math.round(Math.max(ratioHeight, minHeight)) };
}

function upper(value: string | null | undefined) {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

export function normalizeDisplayMode(value: string | null | undefined): BannerDisplayMode {
  return upper(value) === "FULL_ART" ? "FULL_ART" : "CONTENT";
}

export function normalizeImageFit(value: string | null | undefined): BannerImageFit {
  const fit = upper(value);
  return fit === "COVER" || fit === "CONTAIN" ? fit : "AUTO";
}

export function normalizeImagePosition(value: string | null | undefined): BannerImagePosition {
  const position = upper(value);
  return position === "TOP" || position === "BOTTOM" || position === "LEFT" || position === "RIGHT"
    ? position
    : "CENTER";
}

export function bannerImageUrlFor(banner: BannerPresentationInput, device: BannerDevice): string {
  const raw = device === "desktop" ? banner.imageUrl : device === "tablet" ? banner.tabletImageUrl : banner.mobileImageUrl;
  return typeof raw === "string" ? raw.trim() : "";
}

/**
 * object-position. CONTENT + CENTER mantém "center 25%", o enquadramento que a loja sempre usou, para os
 * banners existentes ficarem iguais. FULL_ART + CENTER é o centro geométrico.
 */
export function bannerObjectPosition(mode: BannerDisplayMode, position: BannerImagePosition): string {
  switch (position) {
    case "TOP":
      return "center top";
    case "BOTTOM":
      return "center bottom";
    case "LEFT":
      return "left center";
    case "RIGHT":
      return "right center";
    default:
      return mode === "CONTENT" ? "center 25%" : "center";
  }
}

export function resolveBannerImage(banner: BannerPresentationInput, device: BannerDevice): ResolvedBannerImage | null {
  const mode = normalizeDisplayMode(banner.displayMode);
  const fitSetting = normalizeImageFit(banner.imageFit);
  const position = normalizeImagePosition(banner.imagePosition);

  for (const source of FALLBACK_ORDER[device]) {
    const url = bannerImageUrlFor(banner, source);
    if (!url) continue;
    const fit = fitSetting === "COVER" ? "cover"
      : fitSetting === "CONTAIN" ? "contain"
      : mode === "FULL_ART" ? "contain" : "cover";
    return {
      url,
      source,
      isOwnImage: source === device,
      fit,
      objectPosition: bannerObjectPosition(mode, position),
      showBackdrop: fit === "contain",
    };
  }
  return null;
}

/** Igual à regra do backend (BannerService.validateLinkUrl): caminho interno "/..." ou https://. */
export function isSafeBannerLink(value: string | null | undefined): boolean {
  if (typeof value !== "string") return false;
  const link = value.trim();
  if (!link || link.length > 1000) return false;
  if (/[\s\u0000-\u001f\u007f]/.test(link)) return false;
  if (link.startsWith("/")) return !link.startsWith("//") && !link.startsWith("/\\");
  try {
    const url = new URL(link);
    return url.protocol === "https:" && url.hostname.length > 0;
  } catch {
    return false;
  }
}

/** Link da arte inteira em FULL_ART (só se for seguro). */
export function bannerArtLink(banner: BannerPresentationInput): string | null {
  if (normalizeDisplayMode(banner.displayMode) !== "FULL_ART") return null;
  return isSafeBannerLink(banner.ctaUrl) ? (banner.ctaUrl as string).trim() : null;
}

/**
 * Botões do hero em CONTENT. Com texto E link seguros, o botão personalizado substitui «Ver produtos»;
 * «Comprar do estrangeiro» mantém-se como segundo botão. FULL_ART não tem botões.
 */
export function resolveHeroActions(banner: BannerPresentationInput | null): BannerHeroAction[] {
  if (banner && normalizeDisplayMode(banner.displayMode) === "FULL_ART") return [];
  const secondary: BannerHeroAction = {
    label: "Comprar do estrangeiro",
    mobileLabel: "Encomendar do estrangeiro",
    href: null,
    isCustom: false,
  };
  const text = typeof banner?.ctaText === "string" ? banner.ctaText.trim() : "";
  if (banner && text && isSafeBannerLink(banner.ctaUrl)) {
    return [
      { label: text, mobileLabel: text, href: (banner.ctaUrl as string).trim(), isCustom: true },
      secondary,
    ];
  }
  return [{ label: "Ver produtos", mobileLabel: "Produtos", href: null, isCustom: false }, secondary];
}

/** true quando a proporção da imagem difere da recomendada para o dispositivo além da tolerância. */
export function bannerRatioMismatch(device: BannerDevice, width: number, height: number): boolean {
  if (!(width > 0) || !(height > 0)) return false;
  const recommended = BANNER_RECOMMENDED_SIZES[device];
  const expected = recommended.width / recommended.height;
  return Math.abs(width / height / expected - 1) > BANNER_RATIO_TOLERANCE;
}

/** true quando a imagem é mais pequena do que o recomendado (pode ficar desfocada em ecrãs grandes). */
export function bannerBelowRecommended(device: BannerDevice, width: number, height: number): boolean {
  const recommended = BANNER_RECOMMENDED_SIZES[device];
  return width > 0 && height > 0 && (width < recommended.width * 0.75 || height < recommended.height * 0.75);
}
