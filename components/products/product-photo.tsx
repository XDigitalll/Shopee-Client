"use client";

import Image, { type ImageLoaderProps, type ImageProps } from "next/image";
import { useState, type ReactNode } from "react";

const passthroughImageLoader = ({ src }: ImageLoaderProps) => src;

function MissingPhotoIcon() {
  return <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#D1D5DB" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.73Z" /><path d="m3.3 7 8.7 5 8.7-5M12 22V12" /></svg>;
}

/**
 * Fotografia de produto (WebP, JPEG ou PNG, URLs novos ou antigos), sem passar pelo optimizador do Next.
 * Sem URL, ou se o ficheiro não carregar, mostra a imagem alternativa em vez de uma imagem partida.
 */
export function ProductPhoto({ src, alt, fallback, onError, ...props }: Omit<ImageProps, "src" | "loader" | "unoptimized"> & { src?: string | null; fallback?: ReactNode }) {
  // Guarda o URL que falhou (e não um booleano): ao mudar de fotografia, a nova volta a ser tentada.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!src || failedSrc === src) {
    return <span role="img" aria-label={alt} data-photo-fallback="" className="flex h-full w-full items-center justify-center">{fallback ?? <MissingPhotoIcon />}</span>;
  }
  return <Image {...props} loader={passthroughImageLoader} unoptimized src={src} alt={alt} onError={(event) => { setFailedSrc(src); onError?.(event); }} />;
}
