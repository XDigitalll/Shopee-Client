"use client";

// <picture> com uma imagem por dispositivo (art direction): next/image não suporta fontes diferentes por media query.

import {
  BANNER_MEDIA,
  resolveBannerImage,
  type BannerPresentationInput,
} from "@/lib/banner-presentation";
import { bannerSrcSetUrl } from "@/lib/hero-banner-loading";

/*
 * Imagem de um slide do hero. Regras de fallback/ajuste/posição: lib/banner-presentation.ts, a MESMA cópia
 * usada na pré-visualização do painel (shopee-admin/lib/admin/banner-presentation.ts).
 *
 * <picture>:
 *   (max-width: 767px)                       → imagem resolvida para Mobile
 *   (min-width: 768px) and (max-width: 1023px) → imagem resolvida para Tablet
 *   resto                                     → imagem resolvida para Desktop
 * O browser descarrega só a fonte escolhida. O ajuste e a posição não dependem do dispositivo
 * (dependem do modo e das opções do banner), por isso um único estilo serve as três fontes.
 */

function Sources({ mobile, tablet }: { mobile: string; tablet: string }) {
  return (
    <>
      <source media={BANNER_MEDIA.mobile} srcSet={bannerSrcSetUrl(mobile)} />
      <source media={BANNER_MEDIA.tablet} srcSet={bannerSrcSetUrl(tablet)} />
    </>
  );
}

export function HeroBannerMedia({
  banner,
  alt,
  fetchPriority,
  onError,
}: {
  banner: BannerPresentationInput;
  alt: string;
  fetchPriority: "high" | "low" | "auto";
  onError: () => void;
}) {
  const desktop = resolveBannerImage(banner, "desktop");
  const tablet = resolveBannerImage(banner, "tablet");
  const mobile = resolveBannerImage(banner, "mobile");
  if (!desktop || !tablet || !mobile) return <div className="hero-banner-fallback absolute inset-0" />;

  return (
    <>
      {desktop.showBackdrop ? (
        // Margens da arte inteira: a própria arte, desfocada (mesmo URL → vem da cache, sem segundo download).
        <picture className="hero-banner-picture">
          <Sources mobile={mobile.url} tablet={tablet.url} />
          <img src={desktop.url} alt="" aria-hidden="true" className="hero-banner-backdrop" draggable={false} decoding="async" />
        </picture>
      ) : null}
      <picture className="hero-banner-picture" data-fit={desktop.fit}>
        <Sources mobile={mobile.url} tablet={tablet.url} />
        <img
          src={desktop.url}
          alt={alt}
          className="hero-banner-image"
          style={{ objectFit: desktop.fit, objectPosition: desktop.objectPosition }}
          draggable={false}
          decoding="async"
          fetchPriority={fetchPriority}
          onError={onError}
        />
      </picture>
    </>
  );
}
