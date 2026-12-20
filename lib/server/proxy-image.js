/**
 * Fase 3.9: o proxy do cliente devolve bytes de imagem num unico caminho (fotografia da balanca de um pacote).
 * Aceita so PNG, JPEG ou WebP ate 10 MB; tudo o resto e recusado (502) sem passar o conteudo ao browser.
 */
const MAX_PROXY_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_PROXY_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

/** Tipo de imagem aceite (sem parametros), ou null. */
function allowedProxyImageType(contentType) {
  const type = String(contentType || "").split(";")[0].trim().toLowerCase();
  return ALLOWED_PROXY_IMAGE_TYPES.includes(type) ? type : null;
}

/** Cabecalhos da resposta da imagem: sem cache, sem nome de ficheiro, sem caminho interno. */
function proxyImageHeaders(type) {
  return {
    "Content-Type": type,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "sandbox",
    "Cross-Origin-Resource-Policy": "same-origin",
  };
}

module.exports = { MAX_PROXY_IMAGE_BYTES, ALLOWED_PROXY_IMAGE_TYPES, allowedProxyImageType, proxyImageHeaders };
